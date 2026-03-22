-- ═══════════════════════════════════════════════════════════════════════════
-- GHOST·GRID — COMPLETE DATABASE SEED
-- Paste this entire file into Supabase SQL Editor and click RUN
-- This includes: schema + indexes + triggers + RLS + storage + all seed data
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 0: EXTENSIONS
-- ─────────────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";


-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 1: TABLES
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_code       TEXT UNIQUE NOT NULL,
  name            TEXT NOT NULL,
  codename        TEXT NOT NULL,
  area            TEXT NOT NULL,
  lat             DECIMAL(10, 7) NOT NULL,
  lng             DECIMAL(10, 7) NOT NULL,
  danger_level    SMALLINT NOT NULL DEFAULT 3
                    CHECK (danger_level BETWEEN 1 AND 5),
  access_type     TEXT NOT NULL DEFAULT 'UNKNOWN'
                    CHECK (access_type IN ('OPEN','RESTRICTED','FENCED','HIGH-RISK','UNKNOWN')),
  decay_score     SMALLINT NOT NULL DEFAULT 50
                    CHECK (decay_score BETWEEN 0 AND 100),
  description     TEXT,
  entry_intel     TEXT,
  best_time       TEXT,
  tags            TEXT[] DEFAULT '{}',
  status          TEXT NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('VERIFIED','PENDING','FLAGGED','REJECTED')),
  source          TEXT DEFAULT 'admin'
                    CHECK (source IN ('reddit','twitter','user','admin')),
  source_url      TEXT,
  source_post     TEXT,
  upvotes         INT NOT NULL DEFAULT 0,
  submitted_by    TEXT,
  is_public       BOOLEAN DEFAULT TRUE,
  share_token     TEXT UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex'),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  area            TEXT NOT NULL,
  description     TEXT,
  lat             DECIMAL(10, 7),
  lng             DECIMAL(10, 7),
  danger_level    SMALLINT DEFAULT 3
                    CHECK (danger_level BETWEEN 1 AND 5),
  access_type     TEXT DEFAULT 'UNKNOWN',
  source_url      TEXT,
  submitted_by    TEXT DEFAULT 'Anonymous',
  status          TEXT DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING','APPROVED','REJECTED','FLAGGED')),
  mod_note        TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS field_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  author          TEXT NOT NULL DEFAULT 'Anonymous',
  content         TEXT NOT NULL,
  upvotes         INT DEFAULT 0,
  status          TEXT DEFAULT 'PENDING'
                    CHECK (status IN ('APPROVED','PENDING','REJECTED')),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS photos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  storage_path    TEXT NOT NULL,
  caption         TEXT,
  width           INT,
  height          INT,
  size_bytes      INT,
  uploaded_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS visit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  note            TEXT,
  visited_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS intel_feed (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source          TEXT NOT NULL CHECK (source IN ('reddit','twitter')),
  source_handle   TEXT NOT NULL,
  title           TEXT NOT NULL,
  meta            TEXT,
  linked_site_id  UUID REFERENCES sites(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mapbox_usage (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_month      TEXT NOT NULL UNIQUE,
  load_count      INT NOT NULL DEFAULT 0,
  last_updated    TIMESTAMPTZ DEFAULT NOW()
);


-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 2: INDEXES
-- ─────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_sites_search  ON sites USING gin(
  (name || ' ' || area || ' ' || COALESCE(description,'')) gin_trgm_ops
);
CREATE INDEX IF NOT EXISTS idx_sites_status  ON sites(status);
CREATE INDEX IF NOT EXISTS idx_sites_danger  ON sites(danger_level);
CREATE INDEX IF NOT EXISTS idx_sites_source  ON sites(source);
CREATE INDEX IF NOT EXISTS idx_sites_token   ON sites(share_token);
CREATE INDEX IF NOT EXISTS idx_sub_status    ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_fr_site       ON field_reports(site_id);
CREATE INDEX IF NOT EXISTS idx_fr_status     ON field_reports(status);
CREATE INDEX IF NOT EXISTS idx_photos_site   ON photos(site_id);
CREATE INDEX IF NOT EXISTS idx_visits_site   ON visit_logs(site_id);
CREATE INDEX IF NOT EXISTS idx_visits_time   ON visit_logs(visited_at DESC);


-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 3: FUNCTIONS & TRIGGERS
-- ─────────────────────────────────────────────────────────────────────────

-- Auto-update updated_at on sites
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sites_updated_at ON sites;
CREATE TRIGGER trg_sites_updated_at
  BEFORE UPDATE ON sites
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-generate site_code (SITE-001, SITE-002, ...)
CREATE OR REPLACE FUNCTION generate_site_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  next_num INT;
BEGIN
  IF NEW.site_code IS NULL OR NEW.site_code = '' THEN
    SELECT COUNT(*) + 1 INTO next_num FROM sites;
    NEW.site_code := 'SITE-' || LPAD(next_num::TEXT, 3, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_code ON sites;
CREATE TRIGGER trg_site_code
  BEFORE INSERT ON sites
  FOR EACH ROW EXECUTE FUNCTION generate_site_code();

-- Atomic Mapbox usage counter (no race conditions)
CREATE OR REPLACE FUNCTION increment_mapbox_usage()
RETURNS JSON LANGUAGE plpgsql AS $$
DECLARE
  ym        TEXT := TO_CHAR(NOW(), 'YYYY-MM');
  new_count INT;
BEGIN
  INSERT INTO mapbox_usage (year_month, load_count)
  VALUES (ym, 1)
  ON CONFLICT (year_month)
  DO UPDATE SET
    load_count   = mapbox_usage.load_count + 1,
    last_updated = NOW()
  RETURNING load_count INTO new_count;

  RETURN json_build_object('count', new_count, 'month', ym);
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 4: ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE sites         ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE visit_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE intel_feed    ENABLE ROW LEVEL SECURITY;
ALTER TABLE mapbox_usage  ENABLE ROW LEVEL SECURITY;

-- Drop existing policies before recreating (safe re-run)
DROP POLICY IF EXISTS "public read verified sites"    ON sites;
DROP POLICY IF EXISTS "public read approved reports"  ON field_reports;
DROP POLICY IF EXISTS "public read photos"            ON photos;
DROP POLICY IF EXISTS "public insert submissions"     ON submissions;
DROP POLICY IF EXISTS "public insert field reports"   ON field_reports;
DROP POLICY IF EXISTS "public read intel"             ON intel_feed;

-- Anyone can read VERIFIED public sites (used for share links)
CREATE POLICY "public read verified sites"
  ON sites FOR SELECT
  USING (status = 'VERIFIED' AND is_public = TRUE);

-- Anyone can read APPROVED field reports
CREATE POLICY "public read approved reports"
  ON field_reports FOR SELECT
  USING (status = 'APPROVED');

-- Anyone can read photos of verified sites
CREATE POLICY "public read photos"
  ON photos FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM sites
      WHERE sites.id = photos.site_id
        AND sites.status = 'VERIFIED'
    )
  );

-- Anyone can submit a site (goes to PENDING, admin reviews)
CREATE POLICY "public insert submissions"
  ON submissions FOR INSERT
  WITH CHECK (TRUE);

-- Anyone can post a field report (goes to PENDING, admin reviews)
CREATE POLICY "public insert field reports"
  ON field_reports FOR INSERT
  WITH CHECK (status = 'PENDING');

-- Anyone can read the intel feed
CREATE POLICY "public read intel"
  ON intel_feed FOR SELECT
  USING (TRUE);

-- NOTE: All remaining operations (admin reads, updates, deletes) are handled
-- by the service_role key in your API routes, which bypasses RLS entirely.


-- ─────────────────────────────────────────────────────────────────────────
-- SECTION 5: STORAGE BUCKET
-- ─────────────────────────────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'site-photos',
  'site-photos',
  TRUE,
  10485760, -- 10MB per file
  ARRAY['image/jpeg','image/png','image/webp','image/heic']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public read site photos"    ON storage.objects;
DROP POLICY IF EXISTS "service role upload photos" ON storage.objects;

CREATE POLICY "public read site photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-photos');

CREATE POLICY "service role upload photos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'site-photos');


-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 6: SEED DATA — 8 VERIFIED SITES
-- We explicitly set site_code to override the auto-trigger for seeding.
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO sites (
  site_code, name, codename, area,
  lat, lng,
  danger_level, access_type, decay_score,
  description, entry_intel, best_time,
  tags, status, source, source_url, source_post,
  upvotes, submitted_by, is_public
) VALUES

-- ── SITE-001 ──────────────────────────────────────────────────────────────
(
  'SITE-001',
  'Elphinstone Mills',
  'GHOST LOOM',
  'Lower Parel',
  18.9994000, 72.8312000,
  3, 'RESTRICTED', 74,
  'Massive Victorian textile mill complex, core of Mumbai''s Girangaon district. '
  'Operations ceased after the 1982 mill workers'' strike that paralysed the industry for '
  'two years. Towering red-brick chimneys and rusted iron weaving-hall roofs stretch over '
  'several city blocks. Heritage conversion is in progress on the eastern wing, but the '
  'original mill sheds — with Lancashire looms, bobbin frames, and overhead drive shafts '
  'still in place — remain sealed and untouched since the early 1980s. Graffiti murals '
  'cover the north wall, commissioned over decades by local artists.',
  'East boundary wall near the old transformer station has a climbable section where '
  'bricks have eroded. Main Senapati Bapat Marg gate is guarded — avoid entirely. '
  'Security roams internally on a ~90 min cycle.',
  'Weekday 0530–0730 before security shift change',
  ARRAY['mill','colonial','industrial','heritage','large-complex','looms-intact'],
  'VERIFIED', 'reddit',
  'https://reddit.com/r/MumbaiExplore',
  'u/urban_decay_mumbai • 5 months ago • 1.2k upvotes',
  234, 'u/urban_decay_mumbai', TRUE
),

-- ── SITE-002 ──────────────────────────────────────────────────────────────
(
  'SITE-002',
  'Mahim Fort',
  'COASTAL PHANTOM',
  'Mahim',
  19.0397000, 72.8431000,
  2, 'OPEN', 52,
  'Portuguese colonial sea-fort constructed in 1516 on the Mahim Creek headland. '
  'Partially submerged by subsequent urban construction and the Bandra–Mahim causeway '
  'development. Above-ground bastions and curtain walls are accessible and partially '
  'visible between the surrounding residential buildings. Underground chambers and sealed '
  'passages run beneath the main structure — these were used as storage and possibly as '
  'a small armoury during the Portuguese period. The underground network is officially '
  'off-limits but is locally well-known among explorers and historians. Sea-facing '
  'chambers flood completely at high tide.',
  'Above-ground ruins freely accessible from the Mahim Beach approach road. '
  'Underground entry requires knowledge from local fishermen near the creek mouth — '
  'they know the low-tide window and the exact entry point. Do not attempt alone.',
  'Low tide — early morning 0700–1000. Check Mumbai tide tables before going.',
  ARRAY['fort','colonial','portuguese','coastal','underground','1516'],
  'VERIFIED', 'twitter',
  'https://twitter.com/urbex_mumbai',
  '@urbex_mumbai • 2 months ago • 445 likes',
  189, '@urbex_mumbai', TRUE
),

-- ── SITE-003 ──────────────────────────────────────────────────────────────
(
  'SITE-003',
  'Kohinoor Mills',
  'SILENT SPINDLE',
  'Dadar',
  19.0160000, 72.8420000,
  4, 'HIGH-RISK', 91,
  'One of Mumbai''s most structurally compromised mill ruins. The Kohinoor estate '
  'spans 17 acres with multiple derelict spinning halls dating from the 1920s. Roof '
  'collapses have been documented in 2019, 2021, and twice in 2023 — the most recent '
  'collapse took down the entire east gable of Building C. The site has been in legal '
  'limbo since 2008: NCP-linked developers hold development rights in dispute with MHADA '
  'over the mandated 30% worker housing quota. No active redevelopment has started, '
  'leaving the structure to deteriorate. Security is present but inconsistent.',
  'Multiple perimeter breach points on the Parel Village side. Buildings A and B '
  'are relatively more stable — avoid Building C entirely. Security has patrol dogs '
  'on the night shift. Chain-link fencing on the Naigaum Cross Road boundary.',
  'AVOID night hours. Daytime 0800–1100 if you must go. Never alone.',
  ARRAY['mill','condemned','structurally-unsafe','legal-dispute','large-complex','collapse-risk'],
  'VERIFIED', 'reddit',
  'https://reddit.com/r/mumbai',
  'u/KhambatiaUrban • 8 months ago • 2.3k upvotes',
  312, 'u/KhambatiaUrban', TRUE
),

-- ── SITE-004 ──────────────────────────────────────────────────────────────
(
  'SITE-004',
  'Hindoostan Mills',
  'IRON MERIDIAN',
  'Worli',
  19.0081000, 72.8174000,
  3, 'FENCED', 68,
  'Established 1919 by the Hindoostan Spinning and Weaving Company. One of the '
  'last intact mill engine rooms in Mumbai — original Lancashire steam boilers (converted '
  'to oil-fired in the 1960s), ring-spinning frames, and overhead line-shafting remain '
  'in the main hall, unmoved since the mill closed in 1984. The estate is a contested '
  'heritage candidate: the main chimney is a Worli skyline landmark. An on-site '
  'caretaker lives in a converted ground-floor office. Photography is exceptional — '
  'the north skylights break at multiple angles, creating layered golden shafts through '
  'airborne particulate in the spinning hall during morning hours.',
  'Chain-link fence perimeter. South-west corner fence is partially collapsed behind '
  'the transformer shed. On-site caretaker has been accommodating with respectful '
  'visitors — a small acknowledgement (₹200–500) has worked for others. '
  'Main entrance on Worli Village Road is always locked.',
  '0900–1130 for north skylight golden hour. The effect disappears past noon.',
  ARRAY['mill','heritage','photography','machinery-intact','industrial','boilers','1919'],
  'VERIFIED', 'reddit',
  'https://reddit.com/r/urbanexploration',
  'u/film_grain_bom • 1 year ago • 4.1k upvotes',
  445, 'u/film_grain_bom', TRUE
),

-- ── SITE-005 ──────────────────────────────────────────────────────────────
(
  'SITE-005',
  'Sassoon Dock Cold Storage',
  'FROSTBITE TERMINUS',
  'Colaba',
  18.9196000, 72.8338000,
  2, 'RESTRICTED', 60,
  'British colonial cold storage facility constructed alongside Sassoon Dock — '
  'Mumbai''s oldest commercial dock, operational since 1875. The cold storage complex '
  'served the city''s fresh fish trade with refrigerated holding chambers built using '
  '1900s ice-making technology. The facility went dormant in the early 1990s when '
  'modern mechanical refrigeration made the block-ice system obsolete. Interior: '
  'six main chambers with original evaporator coils and ammonia compression equipment '
  'still in situ. The smell is extraordinary — decades of salt, rust, fish oil, and '
  'cold stone. Brickwork dates to 1890s Bombay construction standards.',
  'The active Sassoon Dock fish market provides natural foot-traffic cover. '
  'Rear access via the Dock Road service lane, north side of the cold storage block. '
  'Police presence spikes at 0600 and 1800 with fish auction activity — plan around these.',
  '0400–0600 pre-fish-market. Absolute quietest window of the day at the dock.',
  ARRAY['colonial','cold-storage','dock','maritime','brick-architecture','1875','refrigeration'],
  'VERIFIED', 'twitter',
  'https://twitter.com/mumbai_drains',
  '@mumbai_drains • 4 months ago • 678 likes',
  167, '@colaba_ghost', TRUE
),

-- ── SITE-006 ──────────────────────────────────────────────────────────────
(
  'SITE-006',
  'Victoria Terminus Signal Box',
  'DEAD SIGNAL',
  'CSMT / Fort',
  18.9400000, 72.8356000,
  1, 'OPEN', 38,
  'Disused mechanical signal control box directly adjacent to Chhatrapati Shivaji '
  'Maharaj Terminus (CSMT), constructed as part of the original GIP Railway terminus '
  'in 1887. The interior contains a complete and fully intact Saxby & Farmer mechanical '
  'lever frame — 84 levers in two rows — used to control all mainline signals and points '
  'entering the terminus until electro-pneumatic signalling replaced it in the 1960s. '
  'The levers, their interlocking mechanism, block instruments, and bell equipment are '
  'present and in remarkable condition. Listed Grade I heritage structure. Effectively '
  'abandoned despite its status. The easiest high-quality site on this registry.',
  'The signal box is unlocked during standard daylight hours. No dedicated security. '
  'The busy CSMT station complex provides total natural cover — you are one of thousands '
  'of people in the area. Blend with heritage walk tour groups.',
  'Any daylight hours. Morning 0900–1100 for good light through the west windows.',
  ARRAY['railway','heritage-grade-1','signal-box','victorian','lever-frame','1887','accessible','GIP-railway'],
  'VERIFIED', 'reddit',
  'https://reddit.com/r/IndiaRailways',
  'u/signal_hunter_in • 6 months ago • 5.7k upvotes',
  521, 'u/signal_hunter_in', TRUE
),

-- ── SITE-007 ──────────────────────────────────────────────────────────────
(
  'SITE-007',
  'Dharavi Pottery Quarter',
  'CLAY NECROPOLIS',
  'Dharavi',
  19.0406000, 72.8530000,
  2, 'OPEN', 55,
  'Northern edge of Dharavi''s famed Kumbharwada — the potters'' colony that has '
  'operated continuously since the late 19th century. Several kilns and associated '
  'workshops in the eastern section were abandoned during a 2008 Brihanmumbai Municipal '
  'Corporation demolition drive connected to the larger Dharavi redevelopment scheme. '
  'The result is a photogenic ruin embedded within an active living and working '
  'settlement: crumbling terracotta brick kilns with collapsed domes, shattered pottery '
  'in every stage of production left mid-process, tools abandoned as if the workers '
  'simply walked out. It reads like a mid-century archaeological site. Active potters '
  'continue working 50 metres away.',
  'The area is semi-public — part of an active community, not a fenced ruin. '
  'Go with respectful intent. The local potters'' cooperative is open to visitors who '
  'show genuine interest in the craft and history. A local guide is strongly recommended '
  'and will open doors that would otherwise stay shut. No security, no fencing.',
  '0700–1000. Morning light through broken kiln domes is spectacular.',
  ARRAY['pottery','kiln','dharavi','heritage','community','kumbharwada','accessible','1880s'],
  'VERIFIED', 'twitter',
  'https://twitter.com/dharavi_doc',
  '@lens_and_life_bom • 7 months ago • 1.1k likes',
  298, '@dharavi.doc', TRUE
),

-- ── SITE-008 ──────────────────────────────────────────────────────────────
(
  'SITE-008',
  'HDIL Kurla Transit Camp',
  'GHOST COLONY',
  'Kurla',
  19.0728000, 72.8828000,
  4, 'HIGH-RISK', 43,
  'Sprawling transit camp built to temporarily house slum residents during a Housing '
  'Development and Infrastructure Limited (HDIL) redevelopment project in the Kurla '
  'East area. The project collapsed in 2019 when the Punjab and Maharashtra Co-operative '
  '(PMC) Bank fraud scandal exposed HDIL''s insolvency — the bank had extended ₹6,500 '
  'crore in loans to the company, representing 73% of its total loan book, in '
  'violation of RBI exposure norms. Over 3,000 partially-completed residential units '
  'across 14 acres now stand empty. Scale is what makes this extraordinary: identical '
  'six-storey blocks repeat in all directions, stairwells open to sky, plumbing '
  'roughed in but never connected. An estimated 80–120 squatter households have '
  'established semi-permanent residence in Block B. Active CBI investigation ongoing.',
  'Multiple perimeter breach points on the eastern boundary — fencing has been cut '
  'in numerous locations. CBI has installed surveillance cameras at the main access '
  'roads and on several block facades — locations visible from outside. Squatter '
  'population in Block B units 201–260: not hostile but you are entering their home '
  '— approach with respect.',
  'NOT RECOMMENDED at this time. CBI surveillance active. Wait for investigation resolution.',
  ARRAY['transit-camp','scam-site','partially-built','scale','squatters','CBI-active','HDIL','PMC-bank'],
  'FLAGGED', 'reddit',
  'https://reddit.com/r/mumbai',
  'u/pmcscam_track • 3 months ago • 8.9k upvotes',
  892, 'u/pmcscam_track', TRUE
);


-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 7: SEED FIELD REPORTS (APPROVED)
-- These appear immediately in the detail panel without mod review
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO field_reports (site_id, author, content, upvotes, status, created_at)
SELECT
  s.id,
  r.author,
  r.content,
  r.upvotes,
  'APPROVED',
  r.ts::TIMESTAMPTZ
FROM (VALUES

  -- SITE-001 Elphinstone Mills
  ('SITE-001', 'u/xplorer_99',
   'East boundary wall near the transformer box has a climbable section — two bricks have completely eroded at ~1.8m height, gives a clean foothold. Inside the weaving sheds it is pitch black even midday. Bring a proper torch, not a phone. The overhead drive shafts span the entire hall length. Absolutely extraordinary space.',
   67, '2025-01-15 09:23:00'),

  ('SITE-001', 'u/mumbai.ruins',
   'Security patrol runs every ~90 min from the Senapati Bapat Marg gate, walking the perimeter clockwise. The 3AM window between patrols is clean. There are incredible Hanif Qureshi murals on the north wall — some of his earliest large-scale work. Respect them.',
   43, '2024-12-22 02:41:00'),

  ('SITE-001', 'lens_wanderer_bom',
   'Went on a weekday morning. The dust inside the main weaving shed is extraordinary — backlit by the east windows it looks like fog. Bring a proper dust mask, not just a cloth. Shot 3 rolls of film here. Best urban location I have found in Mumbai.',
   89, '2024-11-08 07:15:00'),

  -- SITE-002 Mahim Fort
  ('SITE-002', 'fort_hunter_bk',
   'Sea-facing chambers on the north face flood completely at high tide — water rises to about 1.4m inside. Check the Mumbai tide tables religiously before attempting the lower levels. Best window was a 0.2m tide at 0712 on a weekday in January.',
   89, '2025-01-18 11:30:00'),

  ('SITE-002', 'history_seeker_in',
   'Spent two visits getting to know the local fishermen near the creek mouth. Third visit they took me down. The underground passage is about 40m, brick-lined, leads to a sealed chamber with what looks like an original Portuguese iron door frame — hinges still present, door long gone. Completely worth the relationship-building.',
   55, '2024-12-05 14:20:00'),

  -- SITE-003 Kohinoor Mills
  ('SITE-003', 'struct_eng_mb',
   'Speaking as a structural engineer: do not enter Building C under any circumstances. The corbel supporting the east gable has visible shear failure — you can see the crack from outside through the perimeter fence. Building A has a compromised but standing truss system. Building B is the most stable. Even so, hard hat minimum.',
   156, '2025-01-10 16:45:00'),

  ('SITE-003', 'risk_taker_404',
   'Climbed to the roof of Building A in January. The views across Dadar and back toward Parel are genuinely one of the best things I have seen in this city. Took 45 min to find a safe stairwell — third one I tried was the one. Do not go alone. Bring a rope.',
   34, '2024-12-30 06:10:00'),

  -- SITE-004 Hindoostan Mills
  ('SITE-004', 'lens_wanderer_bom',
   'Golden hour through the north skylights is not an exaggeration. The particulate in the air catches the light at about 0945–1045 — it looks like a Turner painting. I have photographed abandoned mills across three countries and this spinning hall is a genuine world-class location.',
   123, '2025-01-20 10:15:00'),

  ('SITE-004', 'faded_frames_in',
   'The caretaker — older man, usually in a blue kurta — has been very accommodating. I spent time talking with him about the mill''s history before asking. He knows more about the machinery than any written source I have found. The boilers were converted from coal to furnace oil in 1962, he told me.',
   88, '2024-10-25 13:30:00'),

  ('SITE-004', 'industrial_age_doc',
   'The line-shafting system is complete — leather drive belts still hung on the pulleys in three bays. Some of the ring-spinning frames still have bobbins threaded. It is as if production simply stopped one afternoon and everyone went home.',
   67, '2024-09-14 08:55:00'),

  -- SITE-005 Sassoon Dock Cold Storage
  ('SITE-005', 'salt_and_rust',
   'Wear clothes you are prepared to throw away or wash immediately — the smell of decades of cold fish and ammonia refrigerant genuinely does not wash out of fabric easily. The ammonia lines are old but I would not touch them. The main chamber has original evaporator coils hung from the ceiling — industrial Gothic.',
   201, '2025-01-25 05:30:00'),

  ('SITE-005', 'dock_crawler',
   'Police presence spikes hard at 0600 when the fish auction starts and at about 1800 for the evening cleaning. The 0400 window is genuinely silent. The dock gate to the storage is on the north service lane — it has a gap at the bottom-left hinge side.',
   47, '2025-01-12 04:15:00'),

  -- SITE-006 Victoria Terminus Signal Box
  ('SITE-006', 'rail_historian_in',
   'The Saxby & Farmer frame is a UNESCO-adjacent item — one of perhaps five complete examples of this specific model surviving in the world. The interlocking mechanism is fully intact and theoretically operational. Please do not touch the levers or any of the block instruments. This is a living museum piece and should be treated as one.',
   445, '2024-12-10 09:45:00'),

  ('SITE-006', 'csmt_regular',
   'Heritage walk groups from the MSWA and CST Heritage Cell occasionally move through the signal box. If you time your visit when one is in progress you can enter openly as part of the group. The guides know the lever frame history in detail — listen to them.',
   67, '2024-11-20 10:30:00'),

  ('SITE-006', 'platform_one',
   'Spent 3 hours here on a quiet Tuesday morning. Station staff walk past without a second glance — it is clearly considered a normal part of the CSMT footprint. The block bell on the south wall still rings when a train passes the outer home signal. Completely surreal to hear it.',
   112, '2024-10-05 09:20:00'),

  -- SITE-007 Dharavi Pottery Quarter
  ('SITE-007', 'doc_dharavi',
   'Went with a local guide from the Kumbharwada Potters'' Cooperative. The community is extraordinarily welcoming if you are respectful and genuinely interested. Do not go as a slum tourist — go as someone interested in craft history and the 2008 demolition story. The guide will show you things you would never find alone.',
   178, '2024-12-02 08:10:00'),

  ('SITE-007', 'clay_and_light',
   'Morning light through the broken kiln domes creates these perfect circular shafts of light onto the clay floor. At about 0800–0830 on a clear day it is extraordinary. The shattered pottery on the ground is untouched — pots in every stage from raw clay to biscuit-fired to glazed. Nobody has cleaned it up in 15+ years.',
   93, '2024-09-28 07:45:00'),

  -- SITE-008 HDIL Kurla
  ('SITE-008', 'cbi_watcher',
   'CBI has surveillance infrastructure on this site — multiple cameras on the main approach roads and on the Block A-B junction facade. I observed them from outside over 3 visits. The investigation is ongoing as of early 2025. I strongly advise waiting for legal resolution before any visit.',
   234, '2025-02-01 14:00:00'),

  ('SITE-008', 'ghost_colony_x',
   'Went in February 2024 — before the latest CBI activity. The scale is what gets you. Identical blocks in every direction, same unfinished stairwell repeated 40 times. The squatter households in Block B are not hostile but you are walking through their home — knock, make eye contact, move slowly. They have been there for years and have established a real community.',
   112, '2024-03-15 11:20:00')

) AS r(site_code, author, content, upvotes, ts)
JOIN sites s ON s.site_code = r.site_code;


-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 8: SEED SUBMISSIONS (PENDING MOD QUEUE)
-- These appear in the Mod Console immediately on login
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO submissions (
  name, area, description,
  lat, lng,
  danger_level, access_type,
  source_url, submitted_by, status, created_at
) VALUES

(
  'Byculla Railway Goods Shed',
  'Byculla',
  'Massive Victorian-era goods handling shed at Byculla railway station, decommissioned in 2012 when freight operations moved to Wadala. The main structure has a spectacular arched wrought-iron roof spanning approximately 80m — all structural ironwork appears intact. The loading dock platform is still in place along the west side. Reported to be in excellent structural condition considering its age.',
  18.9899, 72.8368,
  3, 'RESTRICTED',
  'https://reddit.com/r/IndiaRailways/comments/byculla_shed',
  'u/ghost_tracks', 'PENDING', NOW() - INTERVAL '2 hours'
),

(
  'Mazgaon Docks Dry Dock No.3',
  'Mazgaon',
  'Oldest surviving dry dock in Mumbai, operational from approximately 1880s until the mid-1990s when the facility was superseded by modern floating docks. The gate mechanism and pump house appear to be in place. The dock walls are original stone-and-brick construction. Note: site is adjacent to active naval facilities — access is extremely high risk and not recommended without proper authorisation.',
  18.9631, 72.8495,
  5, 'HIGH-RISK',
  'https://twitter.com/dockyard_ghost/status/123456789',
  '@dockyard_ghost', 'PENDING', NOW() - INTERVAL '6 hours'
),

(
  'Dongri Chawl Complex',
  'Dongri',
  'Pre-independence chawl partially demolished in an incomplete redevelopment drive, leaving the north-west corner section standing. The remaining structure shows original Mangalore clay tile roofing, teak timber balcony railings, and cast-iron decorative brackets. Ground floor appears to be partially occupied. Dating unclear but architectural style suggests 1920s–1930s construction.',
  18.9588, 72.8355,
  2, 'OPEN',
  NULL,
  'Anonymous', 'PENDING', NOW() - INTERVAL '1 day'
),

(
  'Kamala Mills Fire Site (Sealed Wing)',
  'Lower Parel',
  'The December 2017 fire destroyed the rooftop structures but left a sealed ground-floor wing of the original Kamala Mills structure untouched by the blaze. This section predates the restaurant redevelopment and contains original mill-era ironwork. The wing has been sealed by MCGM since the fire inquiry but the perimeter is not actively monitored.',
  18.9977, 72.8307,
  3, 'FENCED',
  'https://twitter.com/mumbai_drains/status/987654321',
  '@urbex_mumbai', 'PENDING', NOW() - INTERVAL '3 days'
);


-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 9: SEED INTEL FEED
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO intel_feed (source, source_handle, title, meta, linked_site_id, created_at)
SELECT
  f.source,
  f.handle,
  f.title,
  f.meta,
  s.id,
  f.ts::TIMESTAMPTZ
FROM (VALUES

  -- Linked to verified sites
  ('reddit', 'r/MumbaiExplore • u/abandoned_bom',
   'Found an entirely sealed wing inside Elphinstone Mills — untouched since 1983. Machinery, looms, everything still threaded.',
   '847 upvotes • 234 comments • 3 months ago',
   'SITE-001', '2024-11-15 14:30:00'),

  ('reddit', 'r/urbanexploration • u/kiln_crawler',
   'Dharavi pottery ruins at dawn — the broken kilns look like ancient Roman bathhouses from the inside. Unreal.',
   '1.2k upvotes • 89 comments • 2 weeks ago',
   'SITE-007', '2025-01-08 06:45:00'),

  ('reddit', 'r/mumbai • u/scamwatch_mum',
   'The HDIL ghost colony in Kurla — 3,000+ empty apartments. The silence in there is absolutely deafening. Nothing like it in the city.',
   '8.9k upvotes • 1.2k comments • 3 months ago',
   'SITE-008', '2024-11-02 19:10:00'),

  ('reddit', 'r/IndiaRailways • u/platform_history',
   'The old CSMT signal box has an 1887 Saxby & Farmer lever frame just... sitting there. Unlocked. 84 levers, all original.',
   '5.7k upvotes • 445 comments • 6 months ago',
   'SITE-006', '2024-08-20 11:25:00'),

  ('twitter', '@urbex_mumbai',
   'Sea-facing chambers at Mahim Fort flood at high tide. Went in at 6AM on a low-tide day. Lower levels are completely surreal — Portuguese brickwork perfectly preserved below waterline.',
   '445 likes • 89 retweets • 2 months ago',
   'SITE-002', '2024-12-03 06:30:00'),

  ('twitter', '@colaba_ghost',
   'Sassoon Dock cold storage — smells like 1920 inside. Original ice-making machinery still in place. Should be a protected museum. Someone needs to document this properly.',
   '678 likes • 123 retweets • 4 months ago',
   'SITE-005', '2024-10-15 07:00:00'),

  ('twitter', '@lens_and_life_bom',
   'Hindoostan Mills spinning hall at 0945 — the north skylights break at exactly this angle. Like standing inside a Vermeer.',
   '1.1k likes • 234 retweets • 7 months ago',
   'SITE-004', '2024-07-12 10:00:00'),

  -- Unlinked leads (these show "+ ADD TO QUEUE" in Intel Feed)
  ('reddit', 'r/mumbai • u/new_explorer',
   '[NEW LEAD] Sion Sewage Treatment Works has an abandoned 1920s pump house — cast iron Worthington pumps, all intact. Anyone have intel or coordinates?',
   '234 upvotes • 67 comments • 1 week ago',
   NULL, '2025-01-15 16:40:00'),

  ('twitter', '@lens_life_bom',
   '[NEW FIND] Multiple credible leads on a sealed WW2-era underground bunker system below Cuffe Parade near the old BPT transit sheds. Entrance reportedly concealed in a storm drain.',
   '2.3k likes • 567 retweets • 3 weeks ago',
   NULL, '2025-01-05 20:15:00'),

  ('reddit', 'r/urbanexploration • u/northern_line',
   'The old Dahisar tram depot on the western edge — pre-independence structure, completely abandoned since 1964 when the Mumbai tram system shut. Some tram bodies reportedly still inside behind the sealed main doors.',
   '891 upvotes • 145 comments • 1 month ago',
   NULL, '2024-12-28 13:50:00'),

  ('twitter', '@history_bom',
   'The 1911 Crawford Market cold storage (rear structure, not the market itself) — sealed since the 1980s. Original mechanical refrigeration, brick-vaulted ceilings. Nobody has documented the interior.',
   '567 likes • 112 retweets • 5 days ago',
   NULL, '2025-01-17 11:20:00')

) AS f(source, handle, title, meta, site_code, ts)
LEFT JOIN sites s ON s.site_code = f.site_code;


-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 10: VERIFICATION QUERIES
-- Run these after the seed to confirm everything loaded correctly
-- ═══════════════════════════════════════════════════════════════════════════

-- Uncomment and run these to verify:

-- SELECT site_code, name, status, danger_level, upvotes FROM sites ORDER BY site_code;
-- SELECT COUNT(*) AS total_sites FROM sites;
-- SELECT COUNT(*) AS verified_sites FROM sites WHERE status = 'VERIFIED';
-- SELECT COUNT(*) AS field_reports FROM field_reports WHERE status = 'APPROVED';
-- SELECT COUNT(*) AS pending_submissions FROM submissions WHERE status = 'PENDING';
-- SELECT COUNT(*) AS intel_items FROM intel_feed;
-- SELECT COUNT(*) AS linked_intel FROM intel_feed WHERE linked_site_id IS NOT NULL;


-- ═══════════════════════════════════════════════════════════════════════════
-- DONE.
-- Expected counts after successful run:
--   sites:               8 rows (7 VERIFIED, 1 FLAGGED)
--   field_reports:      18 rows (all APPROVED)
--   submissions:         4 rows (all PENDING)
--   intel_feed:         11 rows (7 linked, 4 unlinked leads)
--   mapbox_usage:        0 rows (populated on first map load)
--   photos:              0 rows (populated when you upload photos)
--   visit_logs:          0 rows (populated when you log visits)
-- ═══════════════════════════════════════════════════════════════════════════
