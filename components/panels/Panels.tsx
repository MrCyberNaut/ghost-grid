"use client";
import { useState } from "react";
import { CheckCircle, XCircle, Flag, X, Radio } from "lucide-react";
import { SpotlightCard, GlowText, HudButton, Badge } from "@/components/ui";
import type { Submission, IntelFeedItem } from "@/lib/supabase/types";

// ─────────────────────────────────────────────
// MOD CONSOLE
// ─────────────────────────────────────────────
interface ModConsoleProps {
  open: boolean;
  queue: Submission[];
  onAct: (id: string, action: "approve" | "flag" | "reject", modNote?: string) => Promise<void>;
}

export function ModConsole({ open, queue, onAct }: ModConsoleProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});

  const act = async (id: string, action: "approve" | "flag" | "reject") => {
    setLoading(p => ({ ...p, [id]: true }));
    await onAct(id, action, notes[id]);
    setLoading(p => ({ ...p, [id]: false }));
  };

  return (
    <div style={{
      position: "fixed", top: 56, right: 0, bottom: 40, width: 410, zIndex: 200,
      background: "var(--panel)", borderLeft: "1px solid rgba(124,58,237,.28)", backdropFilter: "blur(16px)",
      transform: open ? "none" : "translateX(110%)",
      transition: "transform .4s cubic-bezier(.22,1,.36,1)",
      display: "flex", flexDirection: "column", overflow: "hidden",
    }}>
      <div style={{ padding: "18px 18px 14px", borderBottom: "1px solid rgba(124,58,237,.28)",
        background: "rgba(124,58,237,.07)", flexShrink: 0 }}>
        <GlowText color="#a78bfa" style={{ display: "block", fontSize: 12, letterSpacing: ".22em", fontFamily: "var(--ft)" }}>
          // MODERATION CONSOLE //
        </GlowText>
        <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", marginTop: 3 }}>
          {queue.length} submission{queue.length !== 1 ? "s" : ""} awaiting review
        </div>
      </div>

      <div style={{ overflowY: "auto", flex: 1 }}>
        {queue.length === 0 && (
          <div style={{ padding: 30, textAlign: "center" }}>
            <CheckCircle size={28} style={{ opacity: .4, display: "block", margin: "0 auto 10px", color: "var(--green)" }} />
            <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)" }}>
              QUEUE CLEAR — ALL SUBMISSIONS PROCESSED
            </div>
          </div>
        )}
        {queue.map(it => (
          <SpotlightCard key={it.id} style={{ padding: "13px 16px", borderBottom: "1px solid rgba(124,58,237,.08)" }}>
            <div style={{ fontFamily: "var(--fb)", fontSize: 13, color: "var(--tb)", marginBottom: 3 }}>{it.name}</div>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", marginBottom: 7 }}>
              {it.area} • {it.submitted_by} • D:{it.danger_level}/5 •{" "}
              {new Date(it.created_at).toLocaleDateString("en-IN")}
            </div>
            {it.description && (
              <div style={{ fontFamily: "var(--fb)", fontSize: 11, color: "var(--td)", marginBottom: 9, lineHeight: 1.4 }}>
                {it.description}
              </div>
            )}
            {it.source_url && (
              <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", marginBottom: 7 }}>
                ↗ {it.source_url}
              </div>
            )}
            <input
              value={notes[it.id] || ""} onChange={e => setNotes(p => ({ ...p, [it.id]: e.target.value }))}
              placeholder="Mod note (optional)..."
              className="ghost-input" style={{ marginBottom: 9, fontSize: 10 }}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <HudButton variant="green" size="xs" disabled={loading[it.id]} onClick={() => act(it.id, "approve")}>
                <CheckCircle size={9} /> APPROVE
              </HudButton>
              <HudButton variant="yellow" size="xs" disabled={loading[it.id]} onClick={() => act(it.id, "flag")}>
                <Flag size={9} /> FLAG
              </HudButton>
              <HudButton variant="red" size="xs" disabled={loading[it.id]} onClick={() => act(it.id, "reject")}>
                <XCircle size={9} /> REJECT
              </HudButton>
            </div>
          </SpotlightCard>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// INTEL FEED
// ─────────────────────────────────────────────
interface IntelFeedProps {
  open: boolean;
  onClose: () => void;
  items: IntelFeedItem[];
  onSiteOpen: (id: string) => void;
  onAddToQueue: (item: IntelFeedItem) => void;
}

export function IntelFeed({ open, onClose, items, onSiteOpen, onAddToQueue }: IntelFeedProps) {
  const [tab, setTab] = useState<"reddit" | "twitter" | "all">("reddit");
  const filtered = tab === "all" ? items : items.filter(i => i.source === tab);

  return (
    <div style={{
      position: "fixed", bottom: 40, right: 0, width: 385, maxHeight: 470, zIndex: 50,
      background: "var(--panel)", borderTop: "1px solid var(--pb)", borderLeft: "1px solid var(--pb)",
      backdropFilter: "blur(16px)",
      transform: open ? "none" : "translateY(110%)",
      transition: "transform .35s cubic-bezier(.22,1,.36,1)",
      display: "flex", flexDirection: "column",
    }}>
      {/* Header */}
      <div style={{ padding: "11px 14px", borderBottom: "1px solid var(--pb)",
        display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".25em", textTransform: "uppercase" }}>
          INTEL INTERCEPT FEED
        </span>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span className="blink" style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--orange)" }}>● LIVE SCAN</span>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--td)", display: "flex" }}>
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--pb)", flexShrink: 0 }}>
        {(["reddit","twitter","all"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            flex: 1, padding: "7px 4px", fontFamily: "var(--fm)", fontSize: 9, letterSpacing: ".12em",
            textTransform: "uppercase", background: t === tab ? "rgba(249,115,22,.06)" : "transparent",
            border: "none", borderBottom: t === tab ? "2px solid var(--orange)" : "2px solid transparent",
            color: t === tab ? "var(--orange)" : "var(--td)", cursor: "pointer", transition: "all .18s",
          }}>
            {t === "all" ? "ALL" : t.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Items */}
      <div style={{ overflowY: "auto", flex: 1 }}>
        {filtered.map(it => (
          <div key={it.id}
            onClick={() => it.linked_site_id && onSiteOpen(it.linked_site_id)}
            style={{
              padding: "11px 13px", borderBottom: "1px solid rgba(249,115,22,.07)",
              cursor: it.linked_site_id ? "pointer" : "default",
              background: "rgba(249,115,22,.015)", transition: "background .18s",
            }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "rgba(249,115,22,.06)"}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "rgba(249,115,22,.015)"}>
            <div style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--orange)", letterSpacing: ".16em", marginBottom: 3 }}>
              {it.source_handle}
            </div>
            <div style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)", lineHeight: 1.4, marginBottom: 5 }}>
              {it.title}
            </div>
            <div style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)",
              display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{it.meta}</span>
              {it.linked_site_id && <Badge variant="cyan">{it.linked_site_id.slice(0, 8)}</Badge>}
            </div>
            {!it.linked_site_id && (
              <button
                onClick={e => { e.stopPropagation(); onAddToQueue(it); }}
                style={{
                  marginTop: 7, fontFamily: "var(--fm)", fontSize: 8, letterSpacing: ".1em",
                  padding: "3px 9px", border: "1px solid rgba(0,223,196,.3)", background: "transparent",
                  color: "var(--cyan)", cursor: "pointer", textTransform: "uppercase", borderRadius: 2, transition: "all .18s",
                }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "var(--cyan-d)"}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "transparent"}>
                + ADD TO QUEUE
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// BOTTOM BAR
// ─────────────────────────────────────────────
interface BottomBarProps {
  coords: { lat: string; lng: string };
  feedOpen: boolean;
  onFeedToggle: () => void;
}

export function BottomBar({ coords, feedOpen, onFeedToggle }: BottomBarProps) {
  return (
    <div style={{
      position: "fixed", bottom: 0, left: 0, right: 0, height: 40, zIndex: 100,
      background: "linear-gradient(0deg, rgba(3,13,18,.98) 0%, rgba(3,13,18,.82) 100%)",
      borderTop: "1px solid var(--pb)", backdropFilter: "blur(14px)",
      display: "flex", alignItems: "center", padding: "0 20px", gap: 18,
    }}>
      <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)" }}>
        LAT <span style={{ color: "var(--cyan)" }}>{coords.lat}°N</span>
        &nbsp;&nbsp;
        LNG <span style={{ color: "var(--cyan)" }}>{coords.lng}°E</span>
      </div>
      <div style={{ width: 1, height: 20, background: "var(--pb)" }} />
      {[["GRID ONLINE", "var(--green)"], ["FEED ACTIVE", "var(--yellow)"]].map(([lbl, col]) => (
        <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <span className="pdot" style={{
            width: 5, height: 5, borderRadius: "50%", background: col,
            boxShadow: `0 0 5px ${col}`, display: "inline-block",
          }} />
          <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".1em" }}>{lbl}</span>
        </div>
      ))}
      <div style={{ marginLeft: "auto" }}>
        <HudButton onClick={onFeedToggle} variant={feedOpen ? "cyan" : "ghost"} size="sm">
          <Radio size={9} /> {feedOpen ? "▼" : "▲"} INTEL FEED
        </HudButton>
      </div>
    </div>
  );
}
