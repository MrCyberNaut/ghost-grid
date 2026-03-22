-- ═══════════════════════════════════════════════════════════
-- GHOST·GRID DATABASE SCHEMA v1
-- Run in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for text search

-- ─────────────────────────────────────────────
-- SITES
-- ─────────────────────────────────────────────
CREATE TABLE sites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_code       TEXT UNIQUE NOT NULL,           -- e.g. "SITE-001"
  name            TEXT NOT NULL,
  codename        TEXT NOT NULL,                  -- e.g. "GHOST LOOM"
  area            TEXT NOT NULL,
  lat             DECIMAL(10, 7) NOT NULL,
  lng             DECIMAL(10, 7) NOT NULL,
  danger_level    SMALLINT NOT NULL DEFAULT 3 CHECK (danger_level BETWEEN 1 AND 5),
  access_type     TEXT NOT NULL DEFAULT 'UNKNOWN'
                    CHECK (access_type IN ('OPEN','RESTRICTED','FENCED','HIGH-RISK','UNKNOWN')),
  decay_score     SMALLINT NOT NULL DEFAULT 50 CHECK (decay_score BETWEEN 0 AND 100),
  description     TEXT,
  entry_intel     TEXT,
  best_time       TEXT,
  tags            TEXT[] DEFAULT '{}',
  status          TEXT NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('VERIFIED','PENDING','FLAGGED','REJECTED')),
  source          TEXT DEFAULT 'user'
                    CHECK (source IN ('reddit','twitter','user','admin')),
  source_url      TEXT,
  source_post     TEXT,
  upvotes         INT NOT NULL DEFAULT 0,
  submitted_by    TEXT,                           -- display name or anon
  is_public       BOOLEAN DEFAULT TRUE,
  share_token     TEXT UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex'),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Text search index
CREATE INDEX idx_sites_search ON sites USING gin(
  (name || ' ' || area || ' ' || COALESCE(description,'')) gin_trgm_ops
);
CREATE INDEX idx_sites_status  ON sites(status);
CREATE INDEX idx_sites_danger  ON sites(danger_level);
CREATE INDEX idx_sites_source  ON sites(source);
CREATE INDEX idx_sites_token   ON sites(share_token);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;
CREATE TRIGGER trg_sites_updated_at BEFORE UPDATE ON sites
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-generate site_code
CREATE OR REPLACE FUNCTION generate_site_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE next_num INT;
BEGIN
  IF NEW.site_code IS NULL OR NEW.site_code = '' THEN
    SELECT COUNT(*) + 1 INTO next_num FROM sites;
    NEW.site_code := 'SITE-' || LPAD(next_num::TEXT, 3, '0');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_site_code BEFORE INSERT ON sites
  FOR EACH ROW EXECUTE FUNCTION generate_site_code();

-- ─────────────────────────────────────────────
-- SUBMISSIONS (public queue → pending review)
-- ─────────────────────────────────────────────
CREATE TABLE submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  area            TEXT NOT NULL,
  description     TEXT,
  lat             DECIMAL(10, 7),
  lng             DECIMAL(10, 7),
  danger_level    SMALLINT DEFAULT 3 CHECK (danger_level BETWEEN 1 AND 5),
  access_type     TEXT DEFAULT 'UNKNOWN',
  source_url      TEXT,
  submitted_by    TEXT DEFAULT 'Anonymous',
  status          TEXT DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING','APPROVED','REJECTED','FLAGGED')),
  mod_note        TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_submissions_status ON submissions(status);

-- ─────────────────────────────────────────────
-- FIELD REPORTS (comments)
-- ─────────────────────────────────────────────
CREATE TABLE field_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  author          TEXT NOT NULL DEFAULT 'Anonymous',
  content         TEXT NOT NULL,
  upvotes         INT DEFAULT 0,
  status          TEXT DEFAULT 'PENDING'
                    CHECK (status IN ('APPROVED','PENDING','REJECTED')),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_field_reports_site    ON field_reports(site_id);
CREATE INDEX idx_field_reports_status  ON field_reports(status);

-- ─────────────────────────────────────────────
-- PHOTOS
-- ─────────────────────────────────────────────
CREATE TABLE photos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  storage_path    TEXT NOT NULL,                  -- Supabase Storage path
  caption         TEXT,
  width           INT,
  height          INT,
  size_bytes      INT,
  uploaded_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_photos_site ON photos(site_id);

-- ─────────────────────────────────────────────
-- VISIT LOGS (admin tracks own visits)
-- ─────────────────────────────────────────────
CREATE TABLE visit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  note            TEXT,
  visited_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_visits_site ON visit_logs(site_id);
CREATE INDEX idx_visits_time ON visit_logs(visited_at DESC);

-- ─────────────────────────────────────────────
-- INTEL FEED (Reddit / Twitter seeds)
-- ─────────────────────────────────────────────
CREATE TABLE intel_feed (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source          TEXT NOT NULL CHECK (source IN ('reddit','twitter')),
  source_handle   TEXT NOT NULL,
  title           TEXT NOT NULL,
  meta            TEXT,
  linked_site_id  UUID REFERENCES sites(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- MAPBOX USAGE TRACKING
-- ─────────────────────────────────────────────
CREATE TABLE mapbox_usage (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_month   TEXT NOT NULL UNIQUE,              -- '2025-01'
  load_count   INT NOT NULL DEFAULT 0,
  last_updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION increment_mapbox_usage()
RETURNS JSON LANGUAGE plpgsql AS $$
DECLARE
  ym TEXT := TO_CHAR(NOW(), 'YYYY-MM');
  new_count INT;
BEGIN
  INSERT INTO mapbox_usage (year_month, load_count)
  VALUES (ym, 1)
  ON CONFLICT (year_month)
  DO UPDATE SET load_count = mapbox_usage.load_count + 1, last_updated = NOW()
  RETURNING load_count INTO new_count;
  RETURN json_build_object('count', new_count, 'month', ym);
END;
$$;

-- ─────────────────────────────────────────────
-- SEED: Sites (Pre-seeded locations)
-- ─────────────────────────────────────────────
INSERT INTO sites (name, codename, area, lat, lng, danger_level, access_type, decay_score, description, entry_intel, best_time, tags, status, source, upvotes) VALUES
('Elphinstone Mills - Sealed Wing', 'GHOST LOOM', 'Parel', 19.0063, 72.8354, 3, 'FENCED', 85, 'An entire wing of the original 1880s textile mill that was bricked up. Original looms still inside.', 'South-east perimeter wall has a crumbled section behind banyan roots.', '02:00', '{"historical","industrial"}', 'VERIFIED', 'admin', 542),
('Mahim Fort Sub-Chambers', 'DROWNED KEEP', 'Mahim', 19.0396, 72.8378, 5, 'HIGH-RISK', 92, 'Lower catacombs of the 16th-century fort that flood completely during high tide. Extremely dangerous.', 'Enter only during exact low tide window through the sea-facing arch.', '05:30', '{"coastal","dangerous"}', 'VERIFIED', 'admin', 893),
('HDIL Ghost Colony', 'CONCRETE DESERT', 'Kurla West', 19.0655, 72.8809, 2, 'OPEN', 30, 'Massive abandoned housing project. Over 3000 empty apartments spanning acres. Very eerie silence.', 'Walk right in through the main gates. No security presence recently.', '16:00', '{"modern-ruins","massive"}', 'VERIFIED', 'reddit', 1204),
('Sassoon Dock Ice Plant', 'FROSTBITE', 'Colaba', 18.9150, 72.8258, 4, 'RESTRICTED', 75, 'Abandoned 1920s cold storage facility. Massive rusted ammonia compressors.', 'Active docks surround it. Access from the water-facing side.', '03:00', '{"industrial","restricted"}', 'VERIFIED', 'twitter', 450);

-- ─────────────────────────────────────────────
-- SEED: Intel Feed
-- ─────────────────────────────────────────────
INSERT INTO intel_feed (source, source_handle, title, meta) VALUES
('reddit','r/MumbaiExplore • u/abandoned_bom','Found an entirely sealed wing inside Elphinstone Mills — untouched since 1983. Machinery, looms, everything.','847 upvotes • 234 comments • 3 months ago'),
('reddit','r/urbanexploration • u/kiln_crawler','Dharavi pottery ruins at dawn. The broken kilns look like ancient Roman bathhouses from inside.','1.2k upvotes • 89 comments • 2 weeks ago'),
('reddit','r/mumbai • u/scamwatch_mum','The HDIL ghost colony in Kurla — 3000+ empty apartments. The silence is absolutely deafening.','8.9k upvotes • 1.2k comments • 3 months ago'),
('twitter','@urbex_mumbai','Sea-facing chambers at Mahim Fort flood at high tide. Went in at 6AM. Lower levels are completely surreal.','445 likes • 89 retweets'),
('twitter','@colaba_ghost','Sassoon Dock cold storage — smells like 1920. Original ice machinery still in place. Should be a museum.','678 likes • 123 retweets'),
('twitter','@lens_life_bom','[NEW FIND] Leads on a sealed WW2-era underground bunker below Cuffe Parade. Anyone have confirmed intel?','2.3k likes • 567 retweets');

-- ─────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- ─────────────────────────────────────────────
ALTER TABLE sites         ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE visit_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE intel_feed    ENABLE ROW LEVEL SECURITY;
ALTER TABLE mapbox_usage  ENABLE ROW LEVEL SECURITY;

-- PUBLIC: can read VERIFIED sites (for share links)
CREATE POLICY "public read verified sites"
  ON sites FOR SELECT
  USING (status = 'VERIFIED' AND is_public = TRUE);

-- PUBLIC: can read approved field reports
CREATE POLICY "public read approved reports"
  ON field_reports FOR SELECT
  USING (status = 'APPROVED');

-- PUBLIC: can read photos of verified sites
CREATE POLICY "public read photos"
  ON photos FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM sites WHERE sites.id = photos.site_id AND sites.status = 'VERIFIED')
  );

-- PUBLIC: can insert submissions (anyone can submit)
CREATE POLICY "public insert submissions"
  ON submissions FOR INSERT
  WITH CHECK (TRUE);

-- PUBLIC: can insert field reports (anyone can comment, goes to PENDING)
CREATE POLICY "public insert field reports"
  ON field_reports FOR INSERT
  WITH CHECK (status = 'PENDING');

-- PUBLIC: can read intel feed
CREATE POLICY "public read intel"
  ON intel_feed FOR SELECT USING (TRUE);

-- SERVICE ROLE: full access to everything (used by API routes with service key)
-- These are automatically bypassed by service_role key in Supabase

-- ─────────────────────────────────────────────
-- STORAGE BUCKETS (run in Supabase Dashboard → Storage)
-- ─────────────────────────────────────────────
-- Create bucket: 'site-photos'  (public: true, 50MB max per file)
-- Allowed mime types: image/jpeg, image/png, image/webp, image/heic
-- SQL version:
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'site-photos', 'site-photos', TRUE, 52428800,
  ARRAY['image/jpeg','image/png','image/webp','image/heic']
) ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "public read site photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-photos');

CREATE POLICY "service role upload photos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'site-photos');
