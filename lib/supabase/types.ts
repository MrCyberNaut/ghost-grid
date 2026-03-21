export type DangerLevel = 1 | 2 | 3 | 4 | 5;
export type SiteStatus = "VERIFIED" | "PENDING" | "FLAGGED" | "REJECTED";
export type AccessType = "OPEN" | "RESTRICTED" | "FENCED" | "HIGH-RISK" | "UNKNOWN";
export type IntelSource = "reddit" | "twitter" | "user" | "admin";
export type SubmissionStatus = "PENDING" | "APPROVED" | "REJECTED" | "FLAGGED";
export type ReportStatus = "APPROVED" | "PENDING" | "REJECTED";

export interface Site {
  id: string;
  site_code: string;
  name: string;
  codename: string;
  area: string;
  lat: number;
  lng: number;
  danger_level: DangerLevel;
  access_type: AccessType;
  decay_score: number;
  description: string | null;
  entry_intel: string | null;
  best_time: string | null;
  tags: string[];
  status: SiteStatus;
  source: IntelSource;
  source_url: string | null;
  source_post: string | null;
  upvotes: number;
  submitted_by: string | null;
  is_public: boolean;
  share_token: string;
  created_at: string;
  updated_at: string;
  // Joined
  photos?: Photo[];
  field_reports?: FieldReport[];
  visit_logs?: VisitLog[];
}

export interface Submission {
  id: string;
  name: string;
  area: string;
  description: string | null;
  lat: number | null;
  lng: number | null;
  danger_level: DangerLevel;
  access_type: AccessType;
  source_url: string | null;
  submitted_by: string;
  status: SubmissionStatus;
  mod_note: string | null;
  created_at: string;
}

export interface FieldReport {
  id: string;
  site_id: string;
  author: string;
  content: string;
  upvotes: number;
  status: ReportStatus;
  created_at: string;
}

export interface Photo {
  id: string;
  site_id: string;
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  size_bytes: number | null;
  uploaded_at: string;
  // Computed
  url?: string;
}

export interface VisitLog {
  id: string;
  site_id: string;
  note: string | null;
  visited_at: string;
}

export interface IntelFeedItem {
  id: string;
  source: "reddit" | "twitter";
  source_handle: string;
  title: string;
  meta: string | null;
  linked_site_id: string | null;
  created_at: string;
}

export interface MapboxUsage {
  year_month: string;
  load_count: number;
  last_updated: string;
}

export interface UsageStatus {
  count: number;
  month: string;
  limit: number;
  pct: number;
  level: "ok" | "warn" | "danger" | "critical";
}
