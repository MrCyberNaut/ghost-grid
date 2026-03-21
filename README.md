# GHOST·GRID — Mumbai Abandoned Sites Intelligence Network

A full-stack Next.js 14 application for documenting and mapping abandoned sites in Mumbai. Admin-only access, public submission queue, photo uploads, visit logs, and a public share link per site.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Database | Supabase (Postgres) |
| Auth | Supabase Auth (email/password) |
| Storage | Supabase Storage (photos) |
| Map | Mapbox GL JS v3 |
| Styling | Tailwind CSS + custom HUD CSS variables |
| Deployment | Vercel |
| PWA | next-pwa (offline Mapbox tile caching) |

---

## Deploy in 15 Minutes

### Step 1 — Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** → paste the entire contents of `supabase/migrations/001_schema.sql` → **Run**
3. Go to **Authentication → Users** → **Invite user** → enter your email
4. Set a password via the confirmation email
5. Go to **Settings → API** and copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret` key → `SUPABASE_SERVICE_ROLE_KEY`
   - Project ID → `SUPABASE_PROJECT_ID`

> ⚠️ The service role key bypasses all Row Level Security. Never expose it client-side.

### Step 2 — Mapbox Token

1. Go to [account.mapbox.com](https://account.mapbox.com) → **Create a token**
2. Scope it to your Vercel domain (e.g. `https://your-app.vercel.app`) for security
3. Copy it → `NEXT_PUBLIC_MAPBOX_TOKEN`

### Step 3 — Local Development

```bash
git clone https://github.com/you/ghost-grid.git
cd ghost-grid
npm install

# Copy env template and fill in values
cp .env.example .env.local
# Edit .env.local with your actual keys

npm run dev
# → http://localhost:3000
```

Login at `/login` with the email/password you created in Supabase.

### Step 4 — Deploy to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables in Vercel Dashboard:
# Project → Settings → Environment Variables
# Add all variables from .env.example
```

Or connect your GitHub repo in the Vercel dashboard and it will auto-deploy on every push to `main`.

**Required environment variables in Vercel:**

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_PROJECT_ID
NEXT_PUBLIC_MAPBOX_TOKEN
ADMIN_EMAIL
NEXT_PUBLIC_APP_URL
```

### Step 5 — Lock Down Mapbox Token

In [account.mapbox.com](https://account.mapbox.com):
- Edit your token → add **URL restrictions**
- Add: `https://your-app.vercel.app`
- Add: `http://localhost:3000` (for dev)

This prevents anyone who finds your token in the HTML source from using it on their own site.

---

## Project Structure

```
ghost-grid/
├── app/
│   ├── (auth)/login/          # Login page (boot sequence + form)
│   ├── (app)/                 # Protected — admin only
│   │   ├── layout.tsx         # Server-side auth check
│   │   └── page.tsx           # Main map dashboard
│   ├── s/[token]/             # Public share page (no login)
│   └── api/
│       ├── sites/             # GET all, POST new
│       ├── sites/[id]/        # GET, PATCH, DELETE
│       ├── sites/[id]/photos/ # Upload to Supabase Storage
│       ├── sites/[id]/visits/ # Visit log CRUD
│       ├── sites/[id]/reports/# Field reports per site
│       ├── field-reports/     # Public POST (goes to PENDING)
│       ├── submissions/       # Public POST + admin GET
│       ├── submissions/[id]/  # PATCH (approve → creates site)
│       ├── intel/             # Intel feed GET/POST
│       └── mapbox-usage/      # increment + status
│           ├── increment/
│           └── status/
├── components/
│   ├── ui/index.tsx           # BorderBeam, SpotlightCard, GlowText, HudButton,
│   │                          # Badge, ThreatBars, DecayBar, HUDOverlays, Toast
│   ├── map/
│   │   ├── MapContainer.tsx   # Mapbox GL JS loader + markers
│   │   └── MapboxUsageBanner.tsx
│   ├── panels/
│   │   ├── TopBar.tsx
│   │   ├── Sidebar.tsx
│   │   ├── DetailPanel.tsx    # Photos tab, visits tab, field reports tab
│   │   └── Panels.tsx         # ModConsole, IntelFeed, BottomBar
│   └── modals/
│       └── SubmitModal.tsx
├── lib/
│   ├── supabase/
│   │   ├── client.ts          # Browser client
│   │   ├── server.ts          # Server client + service role client
│   │   └── types.ts           # All TypeScript types
│   └── constants.ts           # Mapbox limits, danger colors, etc.
├── middleware.ts               # Auth guard on all routes
└── supabase/migrations/
    └── 001_schema.sql         # Full DB schema + RLS policies
```

---

## Authentication Model

- **Single admin account** — only `ADMIN_EMAIL` can log in
- All routes protected by `middleware.ts` — unauthenticated → `/login`
- Auth checked again in `app/(app)/layout.tsx` (server-side double check)
- JWTs stored in httpOnly cookies via `@supabase/ssr` (XSS-safe)
- Public paths: `/login`, `/s/*` (share links), `/api/submissions`, `/api/field-reports`

---

## Mapbox Free Tier Management

Monthly free tier: **50,000 map loads**

| Usage | Level | Action |
|-------|-------|--------|
| < 80% | OK | No banner |
| 80–90% | ⚠ WARN | Yellow banner in app |
| 90–95% | ⚠ DANGER | Orange banner in app |
| 95–98% | 🚨 CRITICAL | Red pulsing banner |
| ≥ 98% | BLOCKED | Map layer disabled, static fallback shown |

The `increment_mapbox_usage()` Postgres function is called once per session start (when the map loads). Usage resets automatically each calendar month.

Check current usage: `GET /api/mapbox-usage/status`

---

## Database Schema Summary

| Table | Purpose |
|-------|---------|
| `sites` | Verified/pending/flagged sites |
| `submissions` | Public queue → mod review → site |
| `field_reports` | Comments/reports (PENDING → APPROVED) |
| `photos` | Site photos (Supabase Storage paths) |
| `visit_logs` | Admin's personal visit log per site |
| `intel_feed` | Reddit/Twitter seed data |
| `mapbox_usage` | Monthly load counter |

**Row Level Security** is enabled on all tables. The `anon` key can only:
- Read `VERIFIED` sites and `APPROVED` field reports
- Insert new `submissions` and `field_reports` (PENDING status only)

All admin operations use the `service_role` key (server-side only, never in browser).

---

## Features

### Core Map
- Mapbox GL JS dark-v11 style, centered on Mumbai
- Danger-level colour-coded radar-ping markers (green → red)
- Fly-to animation when opening a site dossier
- HUD overlays: scanlines, grid, corner brackets, glow logo

### Site Dossier (Detail Panel)
- Threat assessment grid: danger, access, decay, status
- Field notes, access intelligence, tags
- **Photos tab** — upload and view site photos
- **Field Reports tab** — public comments (moderated)
- **Visits tab** — personal visit log with timestamps
- Share button → copies `yourdomain.com/s/[token]`

### Mod Console
- Reviews all pending submissions
- Approve → automatically creates a verified site + live map marker
- Flag (hold for review) / Reject
- Optional mod note per decision

### Submit Form (Public)
- Name, area, coords, danger level, access type, source URL
- Risk acknowledgement checkbox
- Rate limited: 5 submissions / IP / hour
- Goes to mod queue → you approve before it's visible

### Intel Feed
- Seeded Reddit/Twitter posts
- Tabbed by source
- Unlinked leads can be pushed to mod queue with one click

### Public Share Links
- `/s/[token]` — no login required
- Shows: photos, threat grid, field notes, access intel, approved reports
- Each site has a unique 16-char hex token in the DB
- Only `VERIFIED` + `is_public = true` sites are accessible

### PWA
- Installable on iOS/Android
- Mapbox tiles cached via service worker (offline map browsing)
- Add to home screen for full-screen HUD experience

---

## Security Checklist

- [x] `ADMIN_EMAIL` env var — hard blocks any other email at middleware level
- [x] Row Level Security on all Supabase tables
- [x] `service_role` key never exposed client-side
- [x] Mapbox token scoped to your domain
- [x] httpOnly cookies (not localStorage) for auth
- [x] Input validation + length limits on all POST endpoints
- [x] Rate limiting on submission + field report endpoints
- [x] `X-Frame-Options: DENY` header (clickjacking protection)
- [x] `X-Content-Type-Options: nosniff` header
- [x] File upload validation: type + size limits (10MB, images only)

---

## Adding the First Real Sites

After deploy, log in and use the **MOD CONSOLE** to approve any pending submissions, or directly insert via Supabase Dashboard → Table Editor → `sites`.

Quick SQL to add a verified site:

```sql
INSERT INTO sites (
  name, codename, area, lat, lng,
  danger_level, access_type, decay_score,
  description, status, source, tags
) VALUES (
  'Elphinstone Mills', 'GHOST LOOM', 'Lower Parel',
  18.9994, 72.8312,
  3, 'RESTRICTED', 74,
  'Victorian textile mill complex. Operations ceased 1982.',
  'VERIFIED', 'admin',
  ARRAY['mill', 'colonial', 'heritage']
);
```

---

## Upgrading Mapbox (when you hit the limit)

At 50k loads/month on free tier, upgrade to **Mapbox Standard** (~$0.50/1k loads after 50k free). Set up billing at [account.mapbox.com/billing](https://account.mapbox.com/billing). The usage counter and warnings in-app will continue to work after upgrade — just increase `MAPBOX_FREE_LIMIT` in `lib/constants.ts` to match your new plan cap.

---

## License

Private. Not for public distribution.
