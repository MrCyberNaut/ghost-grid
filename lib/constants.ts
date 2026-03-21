// ─── Mapbox ───────────────────────────────────
export const MAPBOX_FREE_LIMIT = 50_000; // monthly map loads on free tier
export const MAPBOX_WARN_PCT   = 0.80;   // yellow warning at 80%
export const MAPBOX_DANGER_PCT = 0.90;   // orange warning at 90%
export const MAPBOX_CRITICAL_PCT = 0.95; // red warning at 95%
export const MAPBOX_BLOCK_PCT  = 0.98;   // hard block at 98% (show static)

// ─── Danger ───────────────────────────────────
export const DANGER_COLORS: Record<number, string> = {
  1: "#22c55e", 2: "#84cc16", 3: "#eab308", 4: "#f97316", 5: "#ef4444",
};
export const DANGER_LABELS: Record<number, string> = {
  1: "LOW", 2: "MINOR", 3: "MODERATE", 4: "HIGH", 5: "EXTREME",
};
export const ACCESS_COLORS: Record<string, string> = {
  OPEN: "#22c55e", RESTRICTED: "#eab308", FENCED: "#f97316",
  "HIGH-RISK": "#ef4444", UNKNOWN: "#00dfc4",
};

// ─── Rate limiting ─────────────────────────────
export const RATE_LIMIT_SUBMISSIONS = 5;  // per IP per hour
export const RATE_LIMIT_REPORTS     = 10; // per IP per hour

// ─── Pagination ────────────────────────────────
export const SITES_PER_PAGE = 50;
