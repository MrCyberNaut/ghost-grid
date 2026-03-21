# GHOST·GRID — Full Architecture & Feature Documentation

> Mumbai Abandoned Sites Intelligence Network  
> Version 1.0 — Next.js 14 · Supabase · Mapbox GL JS · TypeScript

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [System Architecture](#3-system-architecture)
4. [Directory Structure](#4-directory-structure)
5. [Database Schema](#5-database-schema)
6. [Authentication & Security Model](#6-authentication--security-model)
7. [API Routes](#7-api-routes)
8. [Component Architecture](#8-component-architecture)
9. [Feature Breakdown](#9-feature-breakdown)
10. [User Flows](#10-user-flows)
11. [Mapbox Usage Management](#11-mapbox-usage-management)
12. [Design System](#12-design-system)
13. [Data Flow Diagrams](#13-data-flow-diagrams)
14. [Environment Variables](#14-environment-variables)
15. [Deployment Architecture](#15-deployment-architecture)
16. [Known Limitations & Future Scope](#16-known-limitations--future-scope)

---

## 1. Project Overview

GHOST·GRID is a private, admin-controlled intelligence platform for documenting abandoned and derelict sites across Mumbai. It combines a live Mapbox GL JS map with a full content management system — sites, photos, visit logs, field reports, and a public submission queue that you moderate before anything goes live.

**Core premise:**
- You (admin) are the only person who can log in and control everything
- Anyone can submit a site or leave a field report — nothing goes live without your approval
- Each verified site gets a unique public share link that works without login
- A Mapbox usage counter prevents surprise bills

**What makes it non-trivial:**
- Full Row Level Security on Postgres — the DB protects itself even if API keys leak
- Submission → approval flow that creates a real DB record and live map marker atomically
- Three layers of auth: middleware, server layout, and per-route service client
- Service worker caches Mapbox tiles for offline use (PWA)

---

## 2. Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Framework | **Next.js 14** (App Router) | Server Components, API Routes, middleware, image optimization all in one |
| Language | **TypeScript** | Full type safety across DB types, API responses, component props |
| Database | **Supabase (Postgres)** | Managed Postgres + Auth + Storage + RLS, generous free tier |
| Auth | **Supabase Auth** | Email/password, httpOnly cookies via `@supabase/ssr`, no JWT juggling |
| File Storage | **Supabase Storage** | S3-compatible, public CDN URLs, bucket-level policies |
| Map Engine | **Mapbox GL JS v3** | Best dark-mode maps, 3D pitch, custom markers, free 50k loads/month |
| Styling | **Tailwind CSS + CSS Variables** | Utility classes + HUD design system via `:root` vars |
| PWA | **next-pwa** | Service worker generation, Mapbox tile caching, installable |
| Deployment | **Vercel** | Zero-config Next.js deploy, env var management, edge middleware |

---

## 3. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        BROWSER                               │
│                                                              │
│   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐  │
│   │  Login Page  │    │  Map Dashboard│   │ Share Page   │  │
│   │ /login       │    │  / (admin)   │    │ /s/[token]   │  │
│   └──────┬───────┘    └──────┬───────┘    └──────┬───────┘  │
│          │                   │                    │          │
└──────────┼───────────────────┼────────────────────┼──────────┘
           │                   │                    │
           ▼                   ▼                    ▼
┌─────────────────────────────────────────────────────────────┐
│                    NEXT.JS (VERCEL EDGE)                      │
│                                                              │
│  middleware.ts ──► auth guard on all non-public routes       │
│                                                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                    API ROUTES                        │    │
│  │  /api/sites          /api/submissions               │    │
│  │  /api/sites/[id]     /api/submissions/[id]          │    │
│  │  /api/sites/[id]/photos                             │    │
│  │  /api/sites/[id]/visits                             │    │
│  │  /api/sites/[id]/reports                            │    │
│  │  /api/field-reports  /api/intel                     │    │
│  │  /api/mapbox-usage/increment                        │    │
│  │  /api/mapbox-usage/status                           │    │
│  └──────────────────────────┬──────────────────────────┘    │
└─────────────────────────────┼───────────────────────────────┘
                              │ service_role key (server only)
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                       SUPABASE                               │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │   POSTGRES   │  │     AUTH     │  │     STORAGE      │  │
│  │              │  │              │  │                  │  │
│  │  sites       │  │  email/pass  │  │  site-photos/    │  │
│  │  submissions │  │  httpOnly    │  │  [site_id]/      │  │
│  │  field_reports│  │  cookies    │  │  [timestamp].jpg │  │
│  │  photos      │  │  JWT         │  │                  │  │
│  │  visit_logs  │  └──────────────┘  └──────────────────┘  │
│  │  intel_feed  │                                           │
│  │  mapbox_usage│  RLS ON ALL TABLES                        │
│  └──────────────┘                                           │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      MAPBOX CDN                              │
│   Dark v11 tiles · Geocoding API · 50k loads/month free     │
└─────────────────────────────────────────────────────────────┘
```

### Two Supabase Clients

The architecture uses two distinct Supabase clients, never mixing them:

```
createClient()         → anon key + user's session cookie
                         Respects RLS — used in Server Components to verify auth
                         Safe to use when acting on behalf of the logged-in user

createServiceClient()  → service_role key (secret, server-only)
                         Bypasses RLS completely
                         Used exclusively in API route handlers
                         NEVER imported into any client component
```

---

## 4. Directory Structure

```
ghost-grid/
│
├── app/                              ← Next.js App Router
│   ├── layout.tsx                    ← Root layout (fonts, metadata, PWA)
│   ├── globals.css                   ← Full HUD design system CSS
│   │
│   ├── (auth)/                       ← Route group: no auth required
│   │   └── login/
│   │       └── page.tsx              ← Boot sequence animation + login form
│   │
│   ├── (app)/                        ← Route group: admin only
│   │   ├── layout.tsx                ← Server-side auth double-check
│   │   └── page.tsx                  ← Main map dashboard (client component)
│   │
│   ├── s/
│   │   └── [token]/
│   │       └── page.tsx              ← Public share page (Server Component, no auth)
│   │
│   └── api/
│       ├── sites/
│       │   ├── route.ts              ← GET (all sites) + POST (admin create)
│       │   └── [id]/
│       │       ├── route.ts          ← GET + PATCH + DELETE
│       │       ├── photos/route.ts   ← GET photos + POST upload
│       │       ├── visits/route.ts   ← GET visit log + POST new visit
│       │       └── reports/route.ts  ← GET approved reports for site
│       ├── submissions/
│       │   ├── route.ts              ← GET pending + POST (public, rate-limited)
│       │   └── [id]/route.ts         ← PATCH (approve → creates site / reject / flag)
│       ├── field-reports/
│       │   └── route.ts              ← GET all + POST (public, rate-limited)
│       ├── comments/
│       │   └── [id]/route.ts         ← PATCH (approve/reject single report)
│       ├── intel/
│       │   └── route.ts              ← GET intel feed + POST new item
│       └── mapbox-usage/
│           ├── increment/route.ts    ← POST: called once per map session
│           └── status/route.ts       ← GET: returns count, %, warning level
│
├── components/
│   ├── ui/
│   │   └── index.tsx                 ← ALL Aceternity-style primitives:
│   │                                 │  BorderBeam, SpotlightCard, GlowText
│   │                                 │  HudButton, Badge, ThreatBars
│   │                                 │  DecayBar, HUDOverlays, Toast
│   │                                 │  SecLabel, StatChip
│   ├── map/
│   │   ├── MapContainer.tsx          ← Mapbox GL JS loader + marker management
│   │   └── MapboxUsageBanner.tsx     ← Conditional usage warning banner
│   ├── panels/
│   │   ├── TopBar.tsx                ← Logo, stats, filter pills, action buttons
│   │   ├── Sidebar.tsx               ← Site registry list with search
│   │   ├── DetailPanel.tsx           ← Full site dossier (3 tabs)
│   │   └── Panels.tsx                ← ModConsole + IntelFeed + BottomBar
│   └── modals/
│       └── SubmitModal.tsx           ← Public site submission form
│
├── lib/
│   ├── constants.ts                  ← Mapbox limits, danger colors, rate limits
│   └── supabase/
│       ├── client.ts                 ← Browser client (anon key)
│       ├── server.ts                 ← Server client + service role client
│       └── types.ts                  ← TypeScript interfaces for all DB tables
│
├── middleware.ts                      ← Edge middleware: auth guard + admin check
├── supabase/migrations/
│   └── 001_schema.sql                ← Full DB schema, RLS, triggers, seed data
├── public/
│   └── manifest.json                 ← PWA manifest
├── next.config.ts                    ← next-pwa config + image domains + headers
├── tailwind.config.ts
├── tsconfig.json
├── .env.example
└── package.json
```

---

## 5. Database Schema

### Tables

#### `sites` — Core data store

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key, auto-generated |
| `site_code` | `TEXT UNIQUE` | Human-readable ID: `SITE-001`, auto-generated by trigger |
| `name` | `TEXT` | Site name e.g. "Elphinstone Mills" |
| `codename` | `TEXT` | HUD codename e.g. "GHOST LOOM" |
| `area` | `TEXT` | Neighbourhood e.g. "Lower Parel" |
| `lat` / `lng` | `DECIMAL(10,7)` | GPS coordinates |
| `danger_level` | `SMALLINT 1–5` | Threat rating: 1=LOW → 5=EXTREME |
| `access_type` | `ENUM` | OPEN / RESTRICTED / FENCED / HIGH-RISK / UNKNOWN |
| `decay_score` | `SMALLINT 0–100` | Structural deterioration percentage |
| `description` | `TEXT` | Field notes |
| `entry_intel` | `TEXT` | How to get in |
| `best_time` | `TEXT` | Optimal visit window |
| `tags` | `TEXT[]` | Array of classification tags |
| `status` | `ENUM` | VERIFIED / PENDING / FLAGGED / REJECTED |
| `source` | `ENUM` | reddit / twitter / user / admin |
| `source_url` | `TEXT` | Link to original post |
| `upvotes` | `INT` | Community confirmation count |
| `is_public` | `BOOLEAN` | Whether share link is accessible |
| `share_token` | `TEXT UNIQUE` | 16-char hex token for share URL |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | Timestamps, `updated_at` auto-set by trigger |

**Indexes:** GIN trigram index for full-text search, B-tree on `status`, `danger_level`, `source`, `share_token`

**Triggers:**
- `trg_site_code` — auto-generates `SITE-001`, `SITE-002`, etc. on insert
- `trg_sites_updated_at` — auto-updates `updated_at` on every row update

---

#### `submissions` — Public incoming queue

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `name` / `area` | `TEXT` | Required fields |
| `description` | `TEXT` | Optional |
| `lat` / `lng` | `DECIMAL` | Optional — submitter may not know exact coords |
| `danger_level` | `SMALLINT 1–5` | Submitter's assessment |
| `access_type` | `TEXT` | Submitter's assessment |
| `source_url` | `TEXT` | Reddit/Twitter link |
| `submitted_by` | `TEXT` | Handle or "Anonymous" |
| `status` | `ENUM` | PENDING / APPROVED / REJECTED / FLAGGED |
| `mod_note` | `TEXT` | Admin's note on the decision |
| `created_at` | `TIMESTAMPTZ` | Submission timestamp |

---

#### `field_reports` — Comments/reports per site

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `site_id` | `UUID FK → sites` | CASCADE delete |
| `author` | `TEXT` | Display name or "Anonymous" |
| `content` | `TEXT` | Report content (max 1000 chars enforced in API) |
| `upvotes` | `INT` | Community upvotes |
| `status` | `ENUM` | PENDING / APPROVED / REJECTED |
| `created_at` | `TIMESTAMPTZ` | — |

---

#### `photos` — Site photography

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `site_id` | `UUID FK → sites` | CASCADE delete |
| `storage_path` | `TEXT` | Path in Supabase Storage bucket e.g. `{site_id}/{timestamp}.jpg` |
| `caption` | `TEXT` | Optional |
| `size_bytes` | `INT` | File size |
| `uploaded_at` | `TIMESTAMPTZ` | — |

Public URL is computed as: `{SUPABASE_URL}/storage/v1/object/public/site-photos/{storage_path}`

---

#### `visit_logs` — Admin's personal visit log

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `site_id` | `UUID FK → sites` | CASCADE delete |
| `note` | `TEXT` | Optional field notes from the visit |
| `visited_at` | `TIMESTAMPTZ` | Defaults to NOW() — can be backdated |

---

#### `intel_feed` — Reddit/Twitter surveillance feed

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `source` | `ENUM` | reddit / twitter |
| `source_handle` | `TEXT` | e.g. "r/MumbaiExplore • u/abandoned_bom" |
| `title` | `TEXT` | Post title / tweet content |
| `meta` | `TEXT` | Upvote count, date, engagement stats |
| `linked_site_id` | `UUID FK → sites` | Nullable — links to a verified site if matched |
| `created_at` | `TIMESTAMPTZ` | — |

---

#### `mapbox_usage` — Monthly load counter

| Column | Type | Description |
|--------|------|-------------|
| `id` | `UUID` | Primary key |
| `year_month` | `TEXT UNIQUE` | e.g. "2025-03" |
| `load_count` | `INT` | Incremented each map session |
| `last_updated` | `TIMESTAMPTZ` | Last increment time |

**Postgres function:** `increment_mapbox_usage()` — uses `INSERT ... ON CONFLICT DO UPDATE` (atomic upsert) to safely increment without race conditions.

---

### Row Level Security (RLS) Summary

| Table | Anonymous (public) | Admin (service_role) |
|-------|-------------------|---------------------|
| `sites` | SELECT where `status=VERIFIED AND is_public=TRUE` | Full access |
| `submissions` | INSERT only (PENDING status) | Full access |
| `field_reports` | SELECT where `APPROVED`; INSERT as PENDING | Full access |
| `photos` | SELECT where site is VERIFIED | Full access |
| `visit_logs` | No access | Full access |
| `intel_feed` | SELECT all | Full access |
| `mapbox_usage` | No access | Full access |

> The service_role key is **only ever used server-side** in API route handlers. It never reaches the browser. The anon key is safe to expose publicly.

---

## 6. Authentication & Security Model

### Three Layers of Auth

```
Request arrives
       │
       ▼
┌─────────────────────────────┐
│  1. middleware.ts (EDGE)    │  ← Fastest — runs before any page renders
│  Checks Supabase session    │    Redirects to /login if no valid JWT
│  Checks user.email matches  │    Redirects to /login?error=unauthorized
│  ADMIN_EMAIL env var        │    if email doesn't match
└────────────┬────────────────┘
             │ (passes)
             ▼
┌─────────────────────────────┐
│  2. app/(app)/layout.tsx    │  ← Server Component double-check
│  (SERVER COMPONENT)         │    Redundant but catches edge cases
│  Re-verifies auth server-   │    where middleware was bypassed
│  side before rendering      │
└────────────┬────────────────┘
             │ (passes)
             ▼
┌─────────────────────────────┐
│  3. API Routes use          │  ← All data mutations use service_role
│  createServiceClient()      │    which bypasses RLS — safe because
│  (service_role, server-only)│    middleware already verified identity
└─────────────────────────────┘
```

### Public Routes (No Auth Required)

| Path | Why public |
|------|-----------|
| `/login` | Auth entry point |
| `/s/[token]` | Share links for verified sites |
| `/api/submissions` POST | Anyone can submit a site |
| `/api/field-reports` POST | Anyone can submit a field report |
| `/api/mapbox-usage/increment` POST | Map load counter (called by browser) |

### Security Hardening

- **httpOnly cookies** — Auth JWTs stored via `@supabase/ssr`, never in `localStorage` (XSS safe)
- **Mapbox token scoping** — Token restricted to your domain in Mapbox dashboard; even if someone sees it in browser HTML, it won't work on their site
- **Rate limiting** — Submissions: 5/IP/hour; Field reports: 10/IP/hour (in-memory, reset on cold start)
- **Input sanitization** — All POST endpoints enforce `maxLength` before DB insert
- **File upload validation** — Type whitelist (`jpeg/png/webp/heic`) + 10MB size limit enforced before Supabase Storage upload
- **Security headers** — `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`
- **RLS as last resort** — Even if middleware fails and an API route is hit directly, Supabase RLS blocks unauthorized reads/writes

---

## 7. API Routes

### Sites

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| `GET` | `/api/sites` | Admin | List all sites. Query params: `status`, `source`, `danger`, `q` (search), `page` |
| `POST` | `/api/sites` | Admin | Create site directly (bypass submission queue) |
| `GET` | `/api/sites/[id]` | Admin | Get single site with photos, reports, visits joined |
| `PATCH` | `/api/sites/[id]` | Admin | Update any site fields |
| `DELETE` | `/api/sites/[id]` | Admin | Delete site (cascades to photos, reports, visits) |
| `GET` | `/api/sites/[id]/photos` | Admin | Get photos with computed public URLs |
| `POST` | `/api/sites/[id]/photos` | Admin | Upload photo to Supabase Storage |
| `GET` | `/api/sites/[id]/visits` | Admin | Get visit log for a site |
| `POST` | `/api/sites/[id]/visits` | Admin | Log a new visit |
| `GET` | `/api/sites/[id]/reports` | Admin | Get approved field reports for site |

### Submissions

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| `GET` | `/api/submissions?status=PENDING` | Admin | Get queue of submissions by status |
| `POST` | `/api/submissions` | **Public** | Submit a new site (rate-limited: 5/IP/hr) |
| `PATCH` | `/api/submissions/[id]` | Admin | `{action: "approve"}` creates a verified site; `flag`/`reject` update status |

### Field Reports

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| `GET` | `/api/field-reports?status=PENDING` | Admin | Get all pending reports for moderation |
| `POST` | `/api/field-reports` | **Public** | Submit report (rate-limited: 10/IP/hr, goes to PENDING) |
| `PATCH` | `/api/comments/[id]` | Admin | `{action: "approve" \| "reject"}` |

### Intel Feed

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| `GET` | `/api/intel` | Admin | Get all intel feed items |
| `POST` | `/api/intel` | Admin | Add new intel feed item |

### Mapbox Usage

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| `POST` | `/api/mapbox-usage/increment` | **Public** | Called on map load, increments monthly counter |
| `GET` | `/api/mapbox-usage/status` | Admin | Returns `{count, month, limit, pct, level}` |

---

## 8. Component Architecture

### Component Tree

```
app/(app)/page.tsx  (DashboardPage — Client Component)
│
├── MapContainer            ← dynamic import, ssr:false (Mapbox GL JS)
│   └── Mapbox GL JS        ← loaded via script tag injection
│       └── Markers         ← DOM elements with radar ping animations
│
├── HUDOverlays             ← scanlines, grid, corner brackets (fixed position)
├── MapboxUsageBanner       ← conditional warning bar above TopBar
│
├── TopBar
│   ├── Logo (glitch animation)
│   ├── StatChip × 2        ← site count, queue count
│   ├── Filter pills × 6    ← ALL/VERIFIED/PENDING/HIGH RISK/REDDIT/TWITTER
│   └── HudButton × 3       ← REPORT SITE, MOD CONSOLE, logout
│
├── Sidebar (collapsible, 310px)
│   ├── Search input
│   └── SiteCard × N        ← SpotlightCard wrapper, card-in animation
│
├── DetailPanel (slide-in, 420px)
│   ├── Header (site code, codename, name, area, share button)
│   ├── Threat Assessment Grid (2×2)
│   │   ├── RatBox: Danger Level + ThreatBars
│   │   ├── RatBox: Access Type
│   │   ├── RatBox: Decay Score + DecayBar
│   │   └── RatBox: Intel Status + Badge
│   ├── Field Notes
│   ├── Access Intelligence
│   ├── Tags
│   ├── Upvote + last updated
│   └── Tabs
│       ├── FIELD REPORTS  ← approved reports + submit form
│       ├── PHOTOS         ← grid view + upload
│       └── VISITS         ← log entries + log new visit
│
├── ModConsole (slide-in from right, 410px, purple theme)
│   └── Submission cards × N
│       ├── Name, area, submitter, date, danger
│       ├── Description + source URL
│       ├── Mod note input
│       └── APPROVE / FLAG / REJECT buttons
│
├── IntelFeed (slide-up from bottom-right, 385px)
│   ├── Tabs: REDDIT / TWITTER / ALL
│   └── FeedItem × N
│       ├── Linked → click opens site dossier
│       └── Unlinked → "+ ADD TO QUEUE" button
│
├── BottomBar
│   ├── Live lat/lng (polling window.__gg_lat/lng every 80ms)
│   ├── Status indicators (GRID ONLINE, FEED ACTIVE)
│   └── INTEL FEED toggle button
│
├── SubmitModal (centered overlay)
│   ├── BorderBeam animation
│   ├── Form fields
│   └── Risk acknowledgement toggle
│
└── Toast (fixed bottom-right, auto-dismiss 3.4s)
```

### Aceternity-Style UI Primitives (`components/ui/index.tsx`)

| Component | What it does | Key technique |
|-----------|-------------|---------------|
| `BorderBeam` | Rotating gradient that traces a card's border | `conic-gradient` + `animation: beam-rotate` |
| `SpotlightCard` | Radial glow follows mouse cursor within card | `onMouseMove` → `radial-gradient` at `{x}px {y}px` |
| `GlowText` | Text with animated neon glow | `text-shadow` + optional `shimmer-text` CSS class |
| `HudButton` | Consistent HUD-styled button | Hover state via `useState`, 5 colour variants, 4 sizes |
| `Badge` | Status/source pill labels | 9 preset colour variants |
| `ThreatBars` | 5-segment danger indicator dots | Inline style with `DANGER_COLORS[level]` |
| `DecayBar` | Animated fill bar 0–100% | CSS custom property `--target-w` + `@keyframes decay-grow` |
| `HUDOverlays` | Map grid + scanline + corner brackets | Fixed position, `pointer-events: none` |
| `Toast` | Auto-dismissing notification | `fade-up` CSS animation, external timer |
| `SecLabel` | Section heading in panels | Consistent `var(--fm)` mono type styling |
| `StatChip` | Key/value stat display | Used in TopBar for site count / queue count |

### Mapbox ↔ React Bridge

Mapbox GL JS is imperative (DOM-based) while React is declarative. The bridge uses `window` globals:

```typescript
window.__gg_flyTo([lng, lat])       // fly camera to site
window.__gg_addMarker(site)         // add new marker after approval
window.__gg_removeMarker(siteId)    // remove marker
window.__gg_openSite(siteId)        // called by popup button
```

These are set up inside `useEffect` in `MapContainer.tsx` and called from `DashboardPage` when needed (e.g. after mod approval).

---

## 9. Feature Breakdown

### 9.1 Boot Sequence & Login

- Animated progress bar with 6 step labels: "INITIALIZING GHOST·GRID" → "SYSTEM ARMED"
- `setInterval` increments a percentage counter with random jitter for organic feel
- At 100%, 600ms delay then fades to login form
- Login form: email + password → `supabase.auth.signInWithPassword()`
- If `ADMIN_EMAIL` env var set and email doesn't match → middleware blocks + redirects with `?error=unauthorized`
- Error state shown in HUD-styled red banner

### 9.2 Map Layer

- Mapbox GL JS loaded dynamically (script tag injection in `useEffect`) to avoid SSR issues
- Dark-v11 base style, centered on Mumbai (19.076°N, 72.877°E), pitch 30°
- Per-danger-level colour coding for markers: 1=green, 2=lime, 3=yellow, 4=orange, 5=red
- Radar ping animation: two `@keyframes ping` rings emanate from each marker
- Danger-5 markers get additional `throb` box-shadow pulse animation
- Click marker → fly-to animation (zoom 12→15, pitch 30→50, 1300ms) + open detail panel
- Popup on marker has embedded "OPEN DOSSIER →" button that calls `window.__gg_openSite`
- `mousemove` event updates `window.__gg_lat/lng` globals, polled by BottomBar every 80ms

### 9.3 Site Registry (Sidebar)

- Lists all sites from DB, filtered by active filter pill
- Client-side search: matches `name`, `area`, `codename`
- `SiteCard` shows: site code, codename, name, area, status badge, source badge, threat bars, upvote count
- Active site highlighted with left cyan border
- `card-in` CSS animation staggers entry with `animation-delay: n * 0.04s`
- Sidebar collapses to 0px width with toggle button, translates off-screen via CSS transform

### 9.4 Site Dossier (Detail Panel)

The most complex component. Slides in from the right (420px), contains:

**Header:** site code · codename · name · area · share button (copies `/s/[token]` to clipboard)

**Threat Assessment Grid (2×2):**
- Danger Level: number, label, ThreatBars row
- Access Type: colour-coded by access difficulty  
- Decay Score: percentage + animated DecayBar fill
- Intel Status: badge (VERIFIED / PENDING / FLAGGED)

**Field Notes:** raw description text

**Access Intelligence:** entry point, best time, GPS coordinates

**Tags:** clickable tag pills with hover glow effect

**Upvote button:** toggles locally (full API upvote persistence is a v2 feature)

**Three-tab system** (lazy-loads data per tab on first open):
- `FIELD REPORTS` — approved community reports + submit form (goes to PENDING)
- `PHOTOS` — grid of uploaded images + file picker + upload button
- `VISITS` — chronological log of admin visits + log new visit form

### 9.5 Moderation Console

Full CRUD workflow for the submission queue:

1. Queue fetched on dashboard load via `GET /api/submissions?status=PENDING`
2. Each card shows: name, area, submitter, date, danger level, description, source URL
3. Optional mod note field per submission
4. Three actions:
   - **APPROVE** → `PATCH /api/submissions/[id]` with `{action: "approve"}` → creates verified site in DB → returns new `Site` object → frontend calls `window.__gg_addMarker(site)` to instantly add map marker → removes from queue UI
   - **FLAG** → marks as FLAGGED, stays in DB, removed from active queue
   - **REJECT** → marks as REJECTED, removed from queue
5. Empty state when queue is clear

### 9.6 Intel Feed

Surveillance-themed display of Reddit/Twitter posts:

- Seeded with 6 real-world posts at schema creation time
- Tabbed: REDDIT / TWITTER / ALL
- Posts linked to a known site: clicking opens that site's dossier
- Unlinked posts (new leads): "→ ADD TO QUEUE" creates a submission from the feed item
- "● LIVE SCAN" blink indicator (CSS animation, not actually live polling in v1)
- Slides up from bottom-right corner, independent of detail panel

### 9.7 Public Submission Form

Open to anyone. Fields:
- Site name + area (required)
- Handle/name (optional, defaults to "Anonymous")
- Description
- GPS coordinates (optional)
- Danger level select (1–5)
- Access type select
- Source URL
- Risk acknowledgement checkbox (must check to submit)

Validation: client-side (required fields + risk toggle) + server-side (length limits, type coercion). Rate limited to 5 per IP per hour. Submitted site goes to `submissions` table with `status=PENDING` — nothing is visible on the map until you approve it.

### 9.8 Field Reports (Public)

Anyone can submit a field report on any verified site. Form is at the bottom of the FIELD REPORTS tab in the detail panel. Report goes to `field_reports` with `status=PENDING`. You approve/reject via `PATCH /api/comments/[id]`. Only `APPROVED` reports are visible to the public.

### 9.9 Photo Uploads

- Upload via detail panel → PHOTOS tab → file picker
- Client-side: `File` → `FormData` → `POST /api/sites/[id]/photos`
- Server-side validation: type whitelist, 10MB max
- Stored in Supabase Storage at path `{site_id}/{timestamp}.{ext}`
- Public CDN URL computed and stored at display time
- Displayed in a responsive 2-column grid with optional captions

### 9.10 Visit Logs

Personal field journal for each site. Each entry has a timestamp and optional note. Ordered newest-first. Only accessible when logged in as admin — RLS policy has no public SELECT rule for `visit_logs`.

### 9.11 Public Share Links

Each site in the DB has a `share_token` column: a random 16-character hex string generated by `encode(gen_random_bytes(8), 'hex')` at insert time.

The share page at `/s/[token]`:
- Server Component (no client JS needed except map)
- No authentication required
- Queries DB for `status=VERIFIED AND is_public=TRUE AND share_token={token}`
- Returns 404 for pending/flagged/rejected sites
- Shows: header, photos grid, threat grid, field notes, access intel, approved reports
- Has `generateMetadata()` for proper OpenGraph meta tags when sharing on social
- Clean, readable layout — same CSS variables, no map layer

### 9.12 Mapbox Usage Management

Every map session triggers `POST /api/mapbox-usage/increment`, which calls the Postgres function `increment_mapbox_usage()`. This atomically upserts a row for the current `YYYY-MM` and increments the counter.

On dashboard load, `GET /api/mapbox-usage/status` returns:

```json
{
  "count": 38421,
  "month": "2025-03",
  "limit": 50000,
  "pct": 76.8,
  "level": "warn"
}
```

Warning levels and their triggers:

| `pct` | `level` | UI Response |
|-------|---------|-------------|
| < 80 | `ok` | No banner shown |
| 80–90 | `warn` | Yellow banner: "approaching free tier limit" |
| 90–95 | `danger` | Orange banner: "HIGH — consider upgrading" |
| 95–98 | `critical` | Red pulsing banner: "CRITICAL" |
| ≥ 98 | — | `NEXT_PUBLIC_MAPBOX_TOKEN` not passed to map, static fallback shown |

### 9.13 PWA (Progressive Web App)

- `next-pwa` generates a service worker at build time
- **Mapbox tiles** cached with `CacheFirst` strategy (30-day TTL, 200 tile limit)
- **Google Fonts** cached with `StaleWhileRevalidate`
- `manifest.json` sets display mode to `standalone` (no browser chrome when installed)
- Theme colour matches HUD cyan (`#00dfc4`)
- Install prompt appears on supported browsers (iOS Safari: "Add to Home Screen", Android Chrome: install banner)
- Disabled in `development` mode to avoid stale cache confusion

---

## 10. User Flows

### Flow 1 — Admin Login

```
Visit app URL
    │
    ├─ middleware checks session cookie
    │   └─ No session → redirect to /login
    │
    ▼
/login page loads
    │
    ├─ Boot sequence animation plays (~2.5s)
    │
    ├─ Login form appears
    │
    ├─ Enter email + password → Submit
    │   └─ supabase.auth.signInWithPassword()
    │       ├─ Error → show error in HUD red banner
    │       └─ Success → middleware checks email === ADMIN_EMAIL
    │           ├─ No match → sign out + redirect /?error=unauthorized
    │           └─ Match → redirect to /
    │
    ▼
Dashboard loads
```

### Flow 2 — Viewing a Site

```
Dashboard loads
    │
    ├─ Initial data fetch (parallel):
    │   ├─ GET /api/sites → populates sidebar + map markers
    │   ├─ GET /api/submissions?status=PENDING → populates mod queue count
    │   ├─ GET /api/intel → populates feed
    │   └─ GET /api/mapbox-usage/status → check for usage banner
    │
    ├─ Click map marker  OR  click site card in sidebar
    │
    ├─ Map flies to site (zoom 15, pitch 50°, 1300ms)
    │
    ├─ Detail panel slides in from right
    │
    ├─ Lazy-fetch (on first open of each tab):
    │   ├─ FIELD REPORTS → GET /api/sites/[id]/reports
    │   ├─ PHOTOS → GET /api/sites/[id]/photos
    │   └─ VISITS → GET /api/sites/[id]/visits
    │
    └─ Click SHARE → copies /s/[token] to clipboard
```

### Flow 3 — Approving a Submission

```
Click MOD CONSOLE button in TopBar
    │
    ├─ Detail panel closes (if open)
    ├─ Mod Console slides in from right (purple theme)
    │
    ├─ Review submission card
    │   ├─ Optional: type a mod note
    │   └─ Click APPROVE
    │
    ├─ PATCH /api/submissions/[id] {action: "approve"}
    │   └─ Server:
    │       ├─ Fetch submission from DB
    │       ├─ INSERT into sites (status=VERIFIED)
    │       ├─ UPDATE submission status=APPROVED
    │       └─ Return new Site object
    │
    ├─ Frontend receives new Site object
    │   ├─ setSites(prev => [...prev, newSite])  → appears in sidebar
    │   ├─ window.__gg_addMarker(newSite)        → appears on map immediately
    │   └─ setQueue(prev => prev.filter(...))    → removed from mod queue
    │
    └─ Toast: "✓ [Site Name] approved and published to grid"
```

### Flow 4 — Public Site Submission

```
Visitor clicks "+ REPORT SITE"
    │
    ├─ Submit modal opens (with BorderBeam animation)
    │
    ├─ Fill in: name*, area*, description, coords, danger, access, source URL
    │
    ├─ Check risk acknowledgement toggle
    │
    ├─ Click SUBMIT FOR REVIEW
    │
    ├─ Client validation:
    │   ├─ name + area required → show error if missing
    │   └─ risk toggle must be checked → show error if not
    │
    ├─ POST /api/submissions
    │   ├─ Server rate-limit check (5/IP/hr)
    │   │   └─ Exceeded → 429 response → show error
    │   └─ Insert into submissions (status=PENDING)
    │
    ├─ Modal closes
    └─ Toast: "✓ Submitted — queued for mod review"

    [Nothing visible on map until admin approves]
```

### Flow 5 — Public Share Link

```
Admin copies share link from Detail Panel
    │
    └─ URL format: https://your-app.vercel.app/s/[16-char-hex]
    
Recipient visits URL (no login required)
    │
    ├─ middleware: /s/* is in PUBLIC_PATHS → skip auth check
    │
    ├─ Server Component renders at request time:
    │   └─ Query: SELECT * FROM sites WHERE share_token=[token]
    │              AND status='VERIFIED' AND is_public=TRUE
    │       ├─ Not found / not verified → next/navigation notFound() → 404
    │       └─ Found → render full read-only dossier
    │
    └─ Page shows: photos, threat grid, field notes, access intel, approved reports
       (No map, no login prompt, clean layout)
```

### Flow 6 — Uploading a Site Photo

```
Open Detail Panel for any site
    │
    ├─ Click PHOTOS tab
    │   └─ GET /api/sites/[id]/photos → shows existing photos
    │
    ├─ Click SELECT PHOTO
    │   └─ <input type="file"> click → file picker opens
    │
    ├─ Select file → photoFile state set → "UPLOAD" button appears
    │
    ├─ Click UPLOAD
    │   └─ POST /api/sites/[id]/photos (FormData)
    │       Server:
    │       ├─ Validate: type in whitelist, size ≤ 10MB
    │       ├─ Generate path: {site_id}/{Date.now()}.{ext}
    │       ├─ supabase.storage.from("site-photos").upload(path, buffer)
    │       ├─ INSERT into photos table
    │       └─ Return photo object with computed public URL
    │
    ├─ setPhotos(prev => [newPhoto, ...prev]) → appears in grid
    └─ Toast: "Photo uploaded ✓"
```

---

## 11. Mapbox Usage Management

### Free Tier Limits (as of 2025)

| Product | Free Monthly Allowance |
|---------|----------------------|
| Map Loads (Web) | 50,000 |
| Geocoding | 50,000 requests |
| Tile Requests | Bundled into map loads |
| Static Images | 50,000 requests |

### How the Counter Works

```
Map session starts
    │
    ├─ Mapbox GL JS calls map.on("load", ...)
    │
    └─ fetch("/api/mapbox-usage/increment", { method: "POST" })
        │
        └─ Server calls: SELECT increment_mapbox_usage()
            │
            └─ Postgres function:
                INSERT INTO mapbox_usage (year_month, load_count)
                VALUES (YYYY-MM, 1)
                ON CONFLICT (year_month)
                DO UPDATE SET load_count = load_count + 1
                RETURNING load_count
```

The `ON CONFLICT DO UPDATE` pattern ensures no race conditions even under concurrent requests.

### Warning Cascade

```
80% (40,000 loads) → Yellow banner: "⚠ MAPBOX USAGE: 40,000 / 50,000 — approaching limit"
90% (45,000 loads) → Orange banner: "⚠ HIGH — consider upgrading before limit is hit"
95% (47,500 loads) → Red pulsing banner: "🚨 MAPBOX USAGE CRITICAL"
98% (49,000 loads) → Map disabled, static fallback message shown
```

Threshold constants are in `lib/constants.ts` — change them if you upgrade your plan.

---

## 12. Design System

### CSS Variables (`:root`)

```css
--bg:     #030d12        /* Deep navy black — page background */
--panel:  rgba(3,18,26,0.94)  /* Frosted dark glass — all panels */
--pb:     rgba(0,220,190,0.16) /* Cyan-tinted border colour */
--cyan:   #00dfc4        /* Primary accent — glow, active states, logo */
--cyan-d: rgba(0,223,196,0.12) /* Cyan fill for hover backgrounds */
--cyan-g: rgba(0,223,196,0.4)  /* Cyan for glow/shadow effects */
--purple: #7c3aed        /* Mod console accent */
--orange: #f97316        /* Intel feed accent, danger-4 */
--red:    #ef4444        /* Danger-5, errors, flagged */
--green:  #22c55e        /* Danger-1, verified, visits */
--yellow: #eab308        /* Danger-3, warnings, queue count */
--text:   #9dd4cc        /* Body text */
--td:     rgba(120,180,170,0.45) /* Dimmed/secondary text */
--tb:     #e0fff9        /* Bright titles */

--ft: 'Orbitron', monospace      /* HUD headers, logo, stat values */
--fm: 'Share Tech Mono', monospace /* Labels, IDs, metadata, badges */
--fb: 'Chakra Petch', sans-serif  /* Body text, descriptions */
```

### Animation Catalogue

| Name | Duration | Used For |
|------|----------|---------|
| `logo-glitch` | 6s infinite | Logo in TopBar and login page |
| `pdot` | 1.8s infinite | Pulsing dot in logo separator |
| `scan` | 6s linear infinite | Horizontal scan line overlay |
| `ping` | 2.2s infinite (×2, offset 0.75s) | Map marker radar rings |
| `throb` | 1s infinite | Danger-5 markers, critical usage banner |
| `card-in` | 0.28s | Sidebar site cards on render |
| `fade-up` | 0.35s | Login form, toast, modals |
| `blink` | 1.4s step-end | "● LIVE SCAN" indicator in Intel Feed |
| `beam-rotate` | 4s linear infinite | BorderBeam card decoration |
| `shimmer` | 3s linear infinite | GlowText shimmer variant |
| `decay-grow` | 1.4s ease-out | DecayBar animated fill |

### Danger Level Colour Scale

| Level | Label | Colour | Hex |
|-------|-------|--------|-----|
| 1 | LOW | Green | `#22c55e` |
| 2 | MINOR | Lime | `#84cc16` |
| 3 | MODERATE | Yellow | `#eab308` |
| 4 | HIGH | Orange | `#f97316` |
| 5 | EXTREME | Red | `#ef4444` |

---

## 13. Data Flow Diagrams

### Submission → Approval → Map Marker

```
Public User                  API Layer              Database           Frontend Map
─────────────────────────────────────────────────────────────────────────────────
POST /api/submissions   ──►  Rate limit check
{name, area, ...}            Input validation
                             INSERT submissions ──► submissions table
                             Return submission ◄──
◄── 201 Created

[Admin opens Mod Console]
                                                                  setQueue([...])

[Admin clicks APPROVE]
PATCH /api/submissions/[id]  Fetch submission  ──► SELECT
{action: "approve"}          INSERT into sites ──► sites table
                             UPDATE submission ──► status=APPROVED
                             Return new Site   ◄──
◄── 200 {data: {site: {...}}}                       setSites([...+newSite])
                                                    window.__gg_addMarker(site) → ● new marker
                                                    setQueue([...filtered])
                                                    showToast("✓ Approved")
```

### Public Share Page Data Flow

```
Browser (no auth)          Edge Middleware         Server Component         Supabase
─────────────────────────────────────────────────────────────────────────────────────
GET /s/a1b2c3d4e5f6g7h8 ──► /s/* is public
                             Skip auth check ──►   getSite("a1b2c3d4e5f6g7h8")
                                                   SELECT * FROM sites    ──► DB
                                                   WHERE share_token=...
                                                   AND status='VERIFIED'
                                                   AND is_public=TRUE      ◄── row
                                                   ├── null → notFound()
                                                   └── data → render HTML
◄── Full HTML page (SSR)                           (no client JS, just CSS)
```

---

## 14. Environment Variables

| Variable | Required | Exposed to Browser | Description |
|----------|----------|-------------------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | ✅ Yes (safe) | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | ✅ Yes (safe, RLS-protected) | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | ❌ Server only | Bypasses RLS — keep secret |
| `SUPABASE_PROJECT_ID` | Optional | ❌ No | Used for `npm run db:types` |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | ✅ | ✅ Yes (scope to domain) | Mapbox public token |
| `ADMIN_EMAIL` | ✅ | ❌ No | The one email allowed to log in |
| `NEXT_PUBLIC_APP_URL` | Optional | ✅ Yes | Used for share link generation |

---

## 15. Deployment Architecture

### Production Stack on Vercel

```
                    Vercel Edge Network
                    ┌──────────────────────────────────────┐
DNS → your-app.vercel.app │                                │
                    │   middleware.ts runs at EDGE          │
                    │   (global, <1ms latency)              │
                    │                                       │
                    │   Static assets served from CDN       │
                    │   (globals.css, fonts, manifest)      │
                    │                                       │
                    │   Server Components / API Routes      │
                    │   run as Vercel Serverless Functions  │
                    └──────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
              Supabase         Mapbox CDN       Supabase
              (Frankfurt       (Global tile     Storage CDN
              or your         delivery)        (photos)
              region)
```

### Build Process

```bash
npm run build
# 1. TypeScript compilation
# 2. Tailwind CSS purge + minification
# 3. next-pwa generates service worker (sw.js, workbox-*.js)
# 4. Static pages pre-rendered: /login, /s/[token] (ISR)
# 5. Dynamic pages: / (dashboard) — client-side only, no SSR
```

### Vercel Configuration Checklist

- [ ] Connect GitHub repo to Vercel project
- [ ] Set all 6 environment variables in Vercel Dashboard → Settings → Environment Variables
- [ ] Set them for: Production, Preview, Development
- [ ] Verify `NEXT_PUBLIC_APP_URL` matches your actual Vercel domain
- [ ] Add Vercel deployment URL to Mapbox token URL restrictions
- [ ] Confirm Supabase Storage bucket `site-photos` exists and is public

---

## 16. Known Limitations & Future Scope

### Current Limitations (v1)

| Limitation | Impact | Fix |
|-----------|--------|-----|
| Rate limiter is in-memory | Resets on every Vercel cold start — doesn't persist across function instances | Replace with Upstash Redis rate limiter |
| Upvotes are client-side only | Upvotes aren't persisted to DB | Add `POST /api/sites/[id]/upvote` endpoint |
| No real-time updates | New submissions don't appear in queue without refresh | Add Supabase Realtime subscription for `submissions` table |
| Intel feed is static seed data | Not actually scanning Reddit/Twitter | Add a scheduled edge function (Vercel Cron) that fetches from Reddit API |
| No photo deletion | Can't remove photos from the detail panel | Add DELETE handler in photos API |
| GPS coords in submissions are optional | Approved sites without coords get random coords near Mumbai | Add a coord picker map in the submit form |

### Potential v2 Features

- **Supabase Realtime** — Live submission queue updates without polling
- **Coordinate picker** — Click-to-place map in the submit form
- **Site edit modal** — Edit any field of a verified site from within the dashboard
- **Batch operations** — Select multiple submissions, bulk approve/reject
- **Visit statistics** — Dashboard showing total visits, most-visited sites, visit heatmap
- **Export** — Export all site data as CSV or GeoJSON
- **Danger zone geofences** — Polygon overlays on the map for high-risk areas
- **Reddit/Twitter integration** — Vercel Cron job fetching from Reddit JSON API for live intel
- **Full-text site search** — Wire up the GIN trigram index via `?q=` param in sidebar
- **Dark/light share page theme** — Toggle for the public share page
- **Telegram bot** — New submission notifications sent to a Telegram channel
