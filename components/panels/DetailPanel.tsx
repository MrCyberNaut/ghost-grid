"use client";
import { useState, useEffect, useRef } from "react";
import { X, Send, ArrowUp, Camera, MapPin, Clock, Share2, CheckSquare } from "lucide-react";
import {
  SpotlightCard, Badge, ThreatBars, DecayBar, HudButton, SecLabel, statusBadgeVariant,
} from "@/components/ui";
import type { Site, FieldReport, Photo, VisitLog } from "@/lib/supabase/types";
import { DANGER_COLORS, DANGER_LABELS, ACCESS_COLORS } from "@/lib/constants";
import Image from "next/image";

interface DetailPanelProps {
  site: Site | null;
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

function RatBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <SpotlightCard style={{
      background: "rgba(0,223,196,.03)", border: "1px solid var(--pb)", padding: "9px 12px", borderRadius: 2,
    }}>
      <div style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)", letterSpacing: ".18em", textTransform: "uppercase", marginBottom: 4 }}>
        {label}
      </div>
      {children}
    </SpotlightCard>
  );
}

export default function DetailPanel({ site, open, onClose, onToast }: DetailPanelProps) {
  const [voted, setVoted]       = useState(false);
  const [localUps, setLocalUps] = useState<Record<string, boolean>>({});
  const [cmtText, setCmtText]   = useState("");
  const [reports, setReports]   = useState<FieldReport[]>([]);
  const [photos, setPhotos]     = useState<Photo[]>([]);
  const [visits, setVisits]     = useState<VisitLog[]>([]);
  const [visitNote, setVisitNote] = useState("");
  const [tab, setTab]           = useState<"reports" | "photos" | "visits">("reports");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!site) return;
    setVoted(false); setLocalUps({}); setCmtText(""); setVisitNote(""); setTab("reports");
    // Fetch reports, photos, visits
    fetch(`/api/sites/${site.id}/reports`).then(r => r.json()).then(d => setReports(d.data || [])).catch(() => {});
    fetch(`/api/sites/${site.id}/photos`).then(r => r.json()).then(d => setPhotos(d.data || [])).catch(() => {});
    fetch(`/api/sites/${site.id}/visits`).then(r => r.json()).then(d => setVisits(d.data || [])).catch(() => {});
  }, [site?.id]);

  if (!site) return null;

  const dColor = DANGER_COLORS[site.danger_level] || "#eab308";
  const aColor = ACCESS_COLORS[site.access_type] || "var(--cyan)";

  const submitReport = async () => {
    if (!cmtText.trim()) return;
    const r = await fetch("/api/field-reports", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site_id: site.id, content: cmtText }),
    });
    if (r.ok) {
      const { data } = await r.json();
      setReports(p => [data, ...p]);
      setCmtText("");
      onToast("Field report submitted — awaiting mod approval");
    }
  };

  const logVisit = async () => {
    const r = await fetch(`/api/sites/${site.id}/visits`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: visitNote }),
    });
    if (r.ok) {
      const { data } = await r.json();
      setVisits(p => [data, ...p]);
      setVisitNote("");
      onToast("Visit logged ✓");
    }
  };

  const uploadPhoto = async () => {
    if (!photoFile) return;
    const form = new FormData();
    form.append("file", photoFile);
    form.append("site_id", site.id);
    const r = await fetch(`/api/sites/${site.id}/photos`, { method: "POST", body: form });
    if (r.ok) {
      const { data } = await r.json();
      setPhotos(p => [data, ...p]);
      setPhotoFile(null);
      onToast("Photo uploaded ✓");
    } else {
      onToast("Upload failed — check file size / type");
    }
  };

  const copyShareLink = () => {
    const url = `${window.location.origin}/s/${site.share_token}`;
    navigator.clipboard.writeText(url);
    onToast("Share link copied ✓");
  };

  const TABS = [
    { key: "reports" as const, label: "FIELD REPORTS", count: reports.length },
    { key: "photos"  as const, label: "PHOTOS",         count: photos.length },
    { key: "visits"  as const, label: "VISITS",         count: visits.length },
  ];

  return (
    <div style={{
      position: "fixed", top: 56, right: 0, bottom: 40, width: 420, zIndex: 50,
      background: "var(--panel)", borderLeft: "1px solid var(--pb)", backdropFilter: "blur(16px)",
      transform: open ? "none" : "translateX(100%)",
      transition: "transform .4s cubic-bezier(.22,1,.36,1)",
      display: "flex", flexDirection: "column", overflow: "hidden",
    }}>
      {/* Header */}
      <div style={{ padding: "16px 18px 14px", borderBottom: "1px solid var(--pb)", position: "relative", flexShrink: 0 }}>
        <button onClick={onClose}
          style={{ position: "absolute", top: 14, right: 14, width: 28, height: 28, border: "1px solid var(--pb)",
            background: "transparent", color: "var(--td)", cursor: "pointer", display: "flex",
            alignItems: "center", justifyContent: "center", borderRadius: 2, transition: "all .2s" }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--red)"; (e.currentTarget as HTMLElement).style.color = "var(--red)"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--pb)"; (e.currentTarget as HTMLElement).style.color = "var(--td)"; }}>
          <X size={12} />
        </button>
        <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".25em", marginBottom: 4 }}>
          {site.site_code}
        </div>
        <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--cyan)", letterSpacing: ".22em",
          textShadow: "0 0 10px rgba(0,223,196,.4)", marginBottom: 3 }}>
          // {site.codename} //
        </div>
        <div style={{ fontFamily: "var(--fb)", fontSize: 20, fontWeight: 600, color: "var(--tb)", marginBottom: 2 }}>
          {site.name}
        </div>
        <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", display: "flex", gap: 10, alignItems: "center" }}>
          <span>📍 {site.area}, Mumbai</span>
          <button onClick={copyShareLink}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--td)",
              display: "flex", alignItems: "center", gap: 3, fontFamily: "var(--fm)", fontSize: 9,
              letterSpacing: ".1em", textTransform: "uppercase", transition: "color .2s" }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = "var(--cyan)"}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = "var(--td)"}>
            <Share2 size={9} /> SHARE
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ overflowY: "auto", flex: 1 }}>

        {/* Threat Grid */}
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pb)" }}>
          <SecLabel>THREAT ASSESSMENT</SecLabel>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <RatBox label="DANGER LEVEL">
              <div style={{ fontFamily: "var(--ft)", fontSize: 16, fontWeight: 700, color: dColor, textShadow: `0 0 10px ${dColor}55` }}>
                {site.danger_level}/5 — {DANGER_LABELS[site.danger_level]}
              </div>
              <div style={{ marginTop: 5 }}><ThreatBars level={site.danger_level} size={16} /></div>
            </RatBox>
            <RatBox label="ACCESS TYPE">
              <div style={{ fontFamily: "var(--ft)", fontSize: 13, fontWeight: 600, color: aColor,
                textShadow: `0 0 8px ${aColor}44`, marginTop: 4, lineHeight: 1.3 }}>
                {site.access_type}
              </div>
            </RatBox>
            <RatBox label="DECAY SCORE">
              <div style={{ fontFamily: "var(--ft)", fontSize: 18, fontWeight: 700, color: "var(--yellow)", textShadow: "0 0 10px rgba(234,179,8,.4)" }}>
                {site.decay_score}%
              </div>
              <DecayBar value={site.decay_score} />
            </RatBox>
            <RatBox label="INTEL STATUS">
              <div style={{ marginTop: 6 }}>
                <Badge variant={statusBadgeVariant(site.status)}>{site.status}</Badge>
              </div>
            </RatBox>
          </div>
        </div>

        {/* Field Notes */}
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pb)" }}>
          <SecLabel>FIELD NOTES</SecLabel>
          <p style={{ fontFamily: "var(--fb)", fontSize: 12, lineHeight: 1.72, color: "var(--text)" }}>
            {site.description || "No description available."}
          </p>
        </div>

        {/* Access Intel */}
        {(site.entry_intel || site.best_time) && (
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pb)" }}>
            <SecLabel>ACCESS INTELLIGENCE</SecLabel>
            {[
              ["ENTRY →", site.entry_intel],
              ["BEST TIME →", site.best_time],
              ["COORDS →", `${site.lat.toFixed(4)}°N, ${site.lng.toFixed(4)}°E`],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k as string} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 7 }}>
                <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", minWidth: 82,
                  letterSpacing: ".1em", textTransform: "uppercase" }}>{k}</span>
                <span style={{ fontFamily: k === "COORDS →" ? "var(--fm)" : "var(--fb)",
                  fontSize: k === "COORDS →" ? 10 : 12, color: "var(--text)", lineHeight: 1.4 }}>{v}</span>
              </div>
            ))}
          </div>
        )}

        {/* Tags */}
        {site.tags?.length > 0 && (
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pb)" }}>
            <SecLabel>CLASSIFICATION</SecLabel>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {site.tags.map(t => (
                <span key={t} style={{
                  fontFamily: "var(--fm)", fontSize: 9, padding: "3px 9px",
                  border: "1px solid rgba(0,223,196,.18)", color: "var(--td)", borderRadius: 1,
                  textTransform: "uppercase", letterSpacing: ".1em", cursor: "pointer", transition: "all .18s",
                }}
                  onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = "var(--cyan)"; (e.target as HTMLElement).style.color = "var(--cyan)"; (e.target as HTMLElement).style.background = "var(--cyan-d)"; }}
                  onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = "rgba(0,223,196,.18)"; (e.target as HTMLElement).style.color = "var(--td)"; (e.target as HTMLElement).style.background = "transparent"; }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Upvote + last report */}
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pb)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button onClick={() => setVoted(v => !v)} style={{
            display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--fm)", fontSize: 11,
            border: `1px solid ${voted ? "var(--cyan)" : "var(--pb)"}`, padding: "6px 13px",
            background: voted ? "rgba(0,223,196,.08)" : "transparent", color: voted ? "var(--cyan)" : "var(--td)",
            cursor: "pointer", borderRadius: 2, transition: "all .2s",
          }}>
            <ArrowUp size={11} /> {site.upvotes + (voted ? 1 : 0)} CONFIRMS
          </button>
          <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)" }}>
            UPDATED: <span style={{ color: "var(--text)" }}>
              {new Date(site.updated_at).toLocaleDateString("en-IN")}
            </span>
          </span>
        </div>

        {/* Tabs: Reports / Photos / Visits */}
        <div style={{ borderBottom: "1px solid var(--pb)", display: "flex" }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              flex: 1, padding: "9px 4px", fontFamily: "var(--fm)", fontSize: 8, letterSpacing: ".12em",
              textTransform: "uppercase", background: "transparent", border: "none",
              borderBottom: tab === t.key ? "2px solid var(--cyan)" : "2px solid transparent",
              color: tab === t.key ? "var(--cyan)" : "var(--td)", cursor: "pointer", transition: "all .18s",
            }}>
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {/* Tab: Field Reports */}
        {tab === "reports" && (
          <div style={{ padding: "14px 18px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: 12 }}>
              {reports.length === 0 && (
                <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", textAlign: "center", padding: 12 }}>
                  NO FIELD REPORTS YET
                </div>
              )}
              {reports.filter(r => r.status === "APPROVED").map(c => (
                <div key={c.id} style={{ background: "rgba(0,223,196,.025)", border: "1px solid rgba(0,223,196,.07)", padding: "9px 11px", borderRadius: 2 }}>
                  <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", marginBottom: 3 }}>
                    {c.author} <span style={{ color: "var(--td)" }}>• {new Date(c.created_at).toLocaleDateString()}</span>
                  </div>
                  <div style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)", lineHeight: 1.5 }}>{c.content}</div>
                  <button onClick={() => setLocalUps(p => ({ ...p, [c.id]: !p[c.id] }))}
                    style={{ fontFamily: "var(--fm)", fontSize: 9, color: localUps[c.id] ? "var(--cyan)" : "var(--td)",
                      background: "none", border: "none", cursor: "pointer", marginTop: 5,
                      display: "flex", alignItems: "center", gap: 3, padding: 0 }}>
                    ▲ {c.upvotes + (localUps[c.id] ? 1 : 0)}
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 7 }}>
              <input value={cmtText} onChange={e => setCmtText(e.target.value)}
                onKeyDown={e => e.key === "Enter" && submitReport()}
                placeholder="Add field report..."
                className="ghost-input" />
              <HudButton onClick={submitReport} size="sm"><Send size={9} /></HudButton>
            </div>
          </div>
        )}

        {/* Tab: Photos */}
        {tab === "photos" && (
          <div style={{ padding: "14px 18px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              {photos.map(p => (
                <div key={p.id} style={{ position: "relative", aspectRatio: "4/3", background: "rgba(0,0,0,.3)", borderRadius: 2, overflow: "hidden", border: "1px solid var(--pb)" }}>
                  {p.url && (
                    <Image src={p.url} alt={p.caption || "Site photo"} fill style={{ objectFit: "cover" }} sizes="160px" />
                  )}
                  {p.caption && (
                    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "4px 6px",
                      background: "rgba(3,13,18,.8)", fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)" }}>
                      {p.caption}
                    </div>
                  )}
                </div>
              ))}
              {photos.length === 0 && (
                <div style={{ gridColumn: "1/-1", fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", textAlign: "center", padding: 12 }}>
                  NO PHOTOS UPLOADED
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }}
                onChange={e => setPhotoFile(e.target.files?.[0] || null)} />
              <HudButton onClick={() => fileRef.current?.click()} variant="ghost">
                <Camera size={9} /> {photoFile ? photoFile.name.slice(0, 20) + "…" : "SELECT PHOTO"}
              </HudButton>
              {photoFile && <HudButton onClick={uploadPhoto}><Camera size={9} /> UPLOAD</HudButton>}
            </div>
          </div>
        )}

        {/* Tab: Visit Logs */}
        {tab === "visits" && (
          <div style={{ padding: "14px 18px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {visits.length === 0 && (
                <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", textAlign: "center", padding: 12 }}>
                  NO VISITS LOGGED YET
                </div>
              )}
              {visits.map(v => (
                <div key={v.id} style={{ background: "rgba(34,197,94,.025)", border: "1px solid rgba(34,197,94,.1)", padding: "8px 11px", borderRadius: 2 }}>
                  <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--green)", display: "flex", alignItems: "center", gap: 4, marginBottom: 3 }}>
                    <CheckSquare size={9} /> {new Date(v.visited_at).toLocaleString("en-IN")}
                  </div>
                  {v.note && <div style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)" }}>{v.note}</div>}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 7 }}>
              <input value={visitNote} onChange={e => setVisitNote(e.target.value)}
                onKeyDown={e => e.key === "Enter" && logVisit()}
                placeholder="Visit note (optional)..."
                className="ghost-input" />
              <HudButton onClick={logVisit} variant="green" size="sm"><Clock size={9} /></HudButton>
            </div>
          </div>
        )}

        {/* Source */}
        <div style={{ padding: "14px 18px", borderTop: "1px solid var(--pb)" }}>
          <SecLabel>INTEL SOURCE</SecLabel>
          <Badge variant={site.source === "reddit" ? "reddit" : site.source === "twitter" ? "twitter" : "default"}>
            {site.source.toUpperCase()}
          </Badge>
          {site.source_url && <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--text)", marginTop: 6 }}>{site.source_url}</div>}
          {site.source_post && <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)" }}>{site.source_post}</div>}
        </div>
      </div>
    </div>
  );
}
