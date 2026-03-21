"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { BorderBeam, SpotlightCard, GlowText, HudButton } from "@/components/ui";

interface SubmitModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const DANGER_OPTS = [
  { v: "1", l: "1 — LOW RISK" }, { v: "2", l: "2 — MINOR RISK" },
  { v: "3", l: "3 — MODERATE" }, { v: "4", l: "4 — HIGH RISK" },
  { v: "5", l: "5 — EXTREME / DO NOT ENTER ALONE" },
];
const ACCESS_OPTS = ["OPEN","RESTRICTED","FENCED","HIGH-RISK","UNKNOWN"];

export default function SubmitModal({ open, onClose, onToast }: SubmitModalProps) {
  const [form, setForm] = useState({
    name: "", area: "", description: "", lat: "", lng: "",
    danger_level: "3", access_type: "UNKNOWN", source_url: "", submitted_by: "",
  });
  const [risk, setRisk]       = useState(false);
  const [err, setErr]         = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name.trim() || !form.area.trim()) { setErr("Site name and area are required"); return; }
    if (!risk) { setErr("Acknowledge the risk disclaimer to submit"); return; }
    setLoading(true); setErr("");
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        danger_level: parseInt(form.danger_level),
        lat: form.lat ? parseFloat(form.lat) : null,
        lng: form.lng ? parseFloat(form.lng) : null,
      }),
    });
    setLoading(false);
    if (res.ok) {
      onClose();
      onToast("✓ Submitted — queued for mod review");
      setForm({ name:"", area:"", description:"", lat:"", lng:"", danger_level:"3", access_type:"UNKNOWN", source_url:"", submitted_by:"" });
      setRisk(false);
    } else {
      const d = await res.json();
      setErr(d.error || "Submission failed");
    }
  };

  if (!open) return null;

  const inputStyle: React.CSSProperties = {
    width: "100%", background: "rgba(0,223,196,.04)", border: "1px solid var(--pb)",
    color: "var(--text)", fontFamily: "var(--fb)", fontSize: 12, padding: "9px 12px",
    outline: "none", borderRadius: 2, transition: "border-color .2s",
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 300, background: "rgba(3,13,18,.88)", backdropFilter: "blur(8px)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }} onClick={e => e.target === e.currentTarget && onClose()}>
      <SpotlightCard style={{
        width: 500, maxHeight: "88vh", overflowY: "auto",
        background: "var(--panel)", border: "1px solid var(--pb)", borderRadius: 4,
        boxShadow: "0 0 60px rgba(0,223,196,.12)", position: "relative",
      }}>
        <BorderBeam />

        {/* Header */}
        <div style={{ padding: "20px 22px 16px", borderBottom: "1px solid var(--pb)", display: "flex", justifyContent: "space-between" }}>
          <div>
            <GlowText style={{ fontSize: 12, letterSpacing: ".2em", display: "block" }}>// REPORT ABANDONED SITE //</GlowText>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", marginTop: 3, letterSpacing: ".1em" }}>
              SUBMISSION REVIEWED BY MODS BEFORE PUBLISHING
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--td)" }}>
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 13 }}>
          {[
            ["SITE NAME *", "name", "e.g. Elphinstone Mills, Lower Parel", "text"],
            ["NEIGHBOURHOOD / AREA *", "area", "e.g. Lower Parel, Mumbai", "text"],
            ["YOUR NAME / HANDLE", "submitted_by", "e.g. u/explorer_99 or Anonymous", "text"],
            ["SOURCE LINK (Reddit, Twitter, Article)", "source_url", "https://...", "url"],
          ].map(([label, key, ph, type]) => (
            <div key={key}>
              <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em", marginBottom: 5, textTransform: "uppercase" }}>{label}</div>
              <input
                type={type} value={(form as any)[key]}
                onChange={e => set(key, e.target.value)}
                placeholder={ph}
                style={inputStyle}
                onFocus={e => (e.target as HTMLElement).style.borderColor = "var(--cyan)"}
                onBlur={e => (e.target as HTMLElement).style.borderColor = "var(--pb)"}
              />
            </div>
          ))}

          <div>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em", marginBottom: 5, textTransform: "uppercase" }}>DESCRIPTION</div>
            <textarea
              value={form.description} onChange={e => set("description", e.target.value)}
              placeholder="What you observed, notable features, access conditions..."
              rows={3} style={{ ...inputStyle, resize: "vertical" }}
              onFocus={e => (e.target as HTMLElement).style.borderColor = "var(--cyan)"}
              onBlur={e => (e.target as HTMLElement).style.borderColor = "var(--pb)"}
            />
          </div>

          <div>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em", marginBottom: 5, textTransform: "uppercase" }}>COORDINATES (OPTIONAL)</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {[["lat","LAT e.g. 19.0760"],["lng","LNG e.g. 72.8777"]].map(([k,ph]) => (
                <input key={k} type="text" value={(form as any)[k]} onChange={e => set(k, e.target.value)}
                  placeholder={ph} style={inputStyle}
                  onFocus={e => (e.target as HTMLElement).style.borderColor = "var(--cyan)"}
                  onBlur={e => (e.target as HTMLElement).style.borderColor = "var(--pb)"} />
              ))}
            </div>
          </div>

          {[
            { label: "DANGER LEVEL", key: "danger_level", opts: DANGER_OPTS.map(o => ({ v: o.v, l: o.l })) },
            { label: "ACCESS TYPE", key: "access_type", opts: ACCESS_OPTS.map(o => ({ v: o, l: o })) },
          ].map(({ label, key, opts }) => (
            <div key={key}>
              <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em", marginBottom: 5, textTransform: "uppercase" }}>{label}</div>
              <select value={(form as any)[key]} onChange={e => set(key, e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}>
                {opts.map(o => <option key={o.v} value={o.v} style={{ background: "#071520" }}>{o.l}</option>)}
              </select>
            </div>
          ))}

          {/* Risk toggle */}
          <div onClick={() => setRisk(r => !r)} style={{
            display: "flex", gap: 12, alignItems: "flex-start", padding: 12,
            border: `1px solid ${risk ? "rgba(239,68,68,.36)" : "rgba(239,68,68,.18)"}`,
            background: risk ? "rgba(239,68,68,.05)" : "rgba(239,68,68,.02)", borderRadius: 2, cursor: "pointer",
            transition: "all .2s",
          }}>
            <div style={{
              width: 18, height: 18, flexShrink: 0,
              border: `2px solid ${risk ? "var(--red)" : "rgba(239,68,68,.36)"}`,
              borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center",
              background: risk ? "var(--red)" : "transparent",
              boxShadow: risk ? "0 0 7px rgba(239,68,68,.36)" : undefined,
              color: "#fff", fontSize: 11, fontWeight: "bold",
              transition: "all .2s",
            }}>
              {risk ? "✓" : ""}
            </div>
            <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: risk ? "var(--text)" : "var(--td)", lineHeight: 1.5 }}>
              I acknowledge that exploring abandoned sites carries real physical and legal risks. This platform is for documentation only. I take full responsibility for my actions.
            </div>
          </div>

          {err && (
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--red)", letterSpacing: ".08em" }}>
              ⚠ {err}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: "14px 22px", borderTop: "1px solid var(--pb)", display: "flex", gap: 9, justifyContent: "flex-end" }}>
          <HudButton onClick={onClose} variant="ghost">CANCEL</HudButton>
          <HudButton onClick={submit} disabled={loading}>
            {loading ? "SUBMITTING..." : "SUBMIT FOR REVIEW"}
          </HudButton>
        </div>
      </SpotlightCard>
    </div>
  );
}
