"use client";
import { useRef, useState, useCallback, useEffect } from "react";
import { DANGER_COLORS, DANGER_LABELS, ACCESS_COLORS } from "@/lib/constants";
import type { DangerLevel, SiteStatus } from "@/lib/supabase/types";

// ─────────────────────────────────────────────
// BORDER BEAM
// Rotating conic-gradient beam that traces the border of a container
// ─────────────────────────────────────────────
export function BorderBeam({
  color1 = "#00dfc4", color2 = "#7c3aed", duration = 4, className = ""
}: { color1?: string; color2?: string; duration?: number; className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none rounded-[inherit] ${className}`}>
      <div style={{
        position: "absolute", inset: -2,
        background: `conic-gradient(from 0deg, transparent 60%, ${color1} 80%, ${color2} 90%, transparent 100%)`,
        animation: `beam-rotate ${duration}s linear infinite`, opacity: 0.55,
      }} />
      <div style={{ position: "absolute", inset: 1, background: "var(--bg)", borderRadius: "inherit" }} />
    </div>
  );
}

// ─────────────────────────────────────────────
// SPOTLIGHT CARD
// Radial spotlight that follows mouse within the card
// ─────────────────────────────────────────────
export function SpotlightCard({
  children, className = "", style = {}, onClick
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, opacity: 0 });

  const onMove = useCallback((e: React.MouseEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, opacity: 0.13 });
  }, []);
  const onLeave = useCallback(() => setPos(p => ({ ...p, opacity: 0 })), []);

  return (
    <div ref={ref} className={className} style={{ position: "relative", overflow: "hidden", ...style }}
      onMouseMove={onMove} onMouseLeave={onLeave} onClick={onClick}>
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0,
        background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(0,223,196,${pos.opacity}), transparent 70%)`,
        transition: "opacity 0.25s",
      }} />
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
    </div>
  );
}

// ─────────────────────────────────────────────
// GLOW TEXT
// ─────────────────────────────────────────────
export function GlowText({
  children, color = "var(--cyan)", className = "", shimmer = false,
  tag: Tag = "span", style = {}
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
  shimmer?: boolean;
  tag?: "span" | "div" | "h1" | "h2";
  style?: React.CSSProperties;
}) {
  return (
    <Tag className={`${shimmer ? "shimmer-text" : ""} ${className}`}
      style={{
        fontFamily: "var(--ft)", color: shimmer ? undefined : color,
        textShadow: shimmer ? undefined : `0 0 20px ${color}55, 0 0 40px ${color}22`,
        ...style
      }}>
      {children}
    </Tag>
  );
}

// ─────────────────────────────────────────────
// HUD BUTTON
// ─────────────────────────────────────────────
type BtnVariant = "cyan" | "purple" | "red" | "green" | "yellow" | "ghost";
type BtnSize    = "xs" | "sm" | "md" | "lg";

const BTN_STYLES: Record<BtnVariant, { border: string; color: string; hov: string; glow: string }> = {
  cyan:   { border: "rgba(0,223,196,.4)",   color: "#00dfc4",  hov: "rgba(0,223,196,.1)",   glow: "rgba(0,223,196,.25)" },
  purple: { border: "rgba(124,58,237,.4)",  color: "#a78bfa",  hov: "rgba(124,58,237,.1)",  glow: "rgba(124,58,237,.25)" },
  red:    { border: "rgba(239,68,68,.4)",   color: "#ef4444",  hov: "rgba(239,68,68,.1)",   glow: "rgba(239,68,68,.25)" },
  green:  { border: "rgba(34,197,94,.4)",   color: "#22c55e",  hov: "rgba(34,197,94,.1)",   glow: "rgba(34,197,94,.25)" },
  yellow: { border: "rgba(234,179,8,.4)",   color: "#eab308",  hov: "rgba(234,179,8,.1)",   glow: "rgba(234,179,8,.25)" },
  ghost:  { border: "rgba(0,220,190,.16)",  color: "var(--td)", hov: "rgba(0,223,196,.05)", glow: "transparent" },
};
const BTN_SIZES: Record<BtnSize, { padding: string; fontSize: number }> = {
  xs: { padding: "3px 8px",   fontSize: 8 },
  sm: { padding: "5px 10px",  fontSize: 9 },
  md: { padding: "7px 14px",  fontSize: 10 },
  lg: { padding: "9px 18px",  fontSize: 11 },
};

export function HudButton({
  children, onClick, variant = "cyan", size = "md", disabled = false,
  className = "", type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: BtnVariant;
  size?: BtnSize;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const [hov, setHov] = useState(false);
  const s = BTN_STYLES[variant];
  const z = BTN_SIZES[size];
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      className={className}
      style={{
        fontFamily: "var(--fm)", fontSize: z.fontSize, letterSpacing: ".14em",
        textTransform: "uppercase", padding: z.padding, border: `1px solid ${s.border}`,
        borderRadius: 2, color: disabled ? "var(--td)" : s.color,
        background: hov && !disabled ? s.hov : "transparent",
        cursor: disabled ? "not-allowed" : "pointer",
        boxShadow: hov && !disabled ? `0 0 12px ${s.glow}` : undefined,
        transition: "all .2s", display: "inline-flex", alignItems: "center", gap: 5,
        opacity: disabled ? 0.5 : 1,
      }}>
      {children}
    </button>
  );
}

// ─────────────────────────────────────────────
// BADGE
// ─────────────────────────────────────────────
type BadgeVariant = "verified" | "pending" | "flagged" | "rejected" | "reddit" | "twitter" | "purple" | "cyan" | "default";

const BADGE_STYLES: Record<BadgeVariant, { bg: string; color: string; border: string }> = {
  verified: { bg: "rgba(34,197,94,.1)",    color: "#22c55e", border: "rgba(34,197,94,.28)" },
  pending:  { bg: "rgba(234,179,8,.1)",    color: "#eab308", border: "rgba(234,179,8,.28)" },
  flagged:  { bg: "rgba(239,68,68,.1)",    color: "#ef4444", border: "rgba(239,68,68,.28)" },
  rejected: { bg: "rgba(120,120,120,.1)",  color: "#888",    border: "rgba(120,120,120,.28)" },
  reddit:   { bg: "rgba(249,115,22,.1)",   color: "#f97316", border: "rgba(249,115,22,.28)" },
  twitter:  { bg: "rgba(0,223,196,.08)",   color: "#00dfc4", border: "rgba(0,223,196,.2)" },
  purple:   { bg: "rgba(124,58,237,.1)",   color: "#a78bfa", border: "rgba(124,58,237,.28)" },
  cyan:     { bg: "rgba(0,223,196,.08)",   color: "#00dfc4", border: "rgba(0,223,196,.22)" },
  default:  { bg: "rgba(0,223,196,.05)",   color: "var(--td)", border: "var(--pb)" },
};

export function Badge({ children, variant = "default" }: { children: React.ReactNode; variant?: BadgeVariant }) {
  const s = BADGE_STYLES[variant];
  return (
    <span style={{
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      fontFamily: "var(--fm)", fontSize: 8, letterSpacing: ".12em",
      padding: "2px 8px", borderRadius: 2, textTransform: "uppercase", display: "inline-block",
    }}>
      {children}
    </span>
  );
}

export function statusBadgeVariant(status: SiteStatus): BadgeVariant {
  return ({ VERIFIED: "verified", PENDING: "pending", FLAGGED: "flagged", REJECTED: "rejected" }[status] as BadgeVariant) || "default";
}

// ─────────────────────────────────────────────
// THREAT BARS
// ─────────────────────────────────────────────
export function ThreatBars({ level, size = 14 }: { level: DangerLevel; size?: number }) {
  const col = DANGER_COLORS[level];
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {([1,2,3,4,5] as DangerLevel[]).map(n => (
        <span key={n} style={{
          width: size, height: 5, borderRadius: 1,
          background: n <= level ? col : "rgba(255,255,255,.07)",
          boxShadow: n <= level && level === 5 ? `0 0 5px ${col}` : undefined,
          transition: "background .3s",
        }} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// DECAY BAR (animated fill)
// ─────────────────────────────────────────────
export function DecayBar({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--target-w", value + "%");
    el.style.animation = "none";
    requestAnimationFrame(() => {
      el.style.animation = "decay-grow 1.4s cubic-bezier(.4,0,.2,1) forwards";
    });
  }, [value]);
  return (
    <div style={{ height: 3, background: "rgba(255,255,255,.07)", borderRadius: 2, overflow: "hidden", marginTop: 6 }}>
      <div ref={ref} style={{
        height: "100%", borderRadius: 2, width: 0,
        background: `linear-gradient(90deg, #22c55e, #eab308 ${value * 0.7}%, #ef4444)`,
      }} />
    </div>
  );
}

// ─────────────────────────────────────────────
// HUD OVERLAYS (corners, grid, scanline)
// ─────────────────────────────────────────────
export function HUDOverlays() {
  return (
    <>
      <div className="map-grid" />
      <div className="scanline" style={{
        position: "fixed", left: 0, right: 0, height: 2, zIndex: 2, pointerEvents: "none",
        background: "linear-gradient(90deg, transparent, rgba(0,223,196,.28), transparent)",
      }} />
      <div className="hc tl" /><div className="hc tr" />
      <div className="hc bl" /><div className="hc br" />
    </>
  );
}

// ─────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────
export function Toast({ message, variant = "cyan" }: { message: string | null; variant?: "cyan" | "red" | "yellow" }) {
  const col = { cyan: "var(--cyan)", red: "var(--red)", yellow: "var(--yellow)" }[variant];
  if (!message) return null;
  return (
    <div className="fade-up" style={{
      position: "fixed", bottom: 58, right: 18, zIndex: 500,
      fontFamily: "var(--fm)", fontSize: 11, padding: "10px 18px",
      background: "var(--panel)", border: `1px solid ${col}`, color: col,
      boxShadow: `0 0 20px ${col}25`, borderRadius: 2, pointerEvents: "none", letterSpacing: ".06em",
    }}>
      {message}
    </div>
  );
}

// ─────────────────────────────────────────────
// SECTION LABEL (reusable panel section heading)
// ─────────────────────────────────────────────
export function SecLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)",
      letterSpacing: ".3em", textTransform: "uppercase", marginBottom: 9,
    }}>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────
// STAT CHIP
// ─────────────────────────────────────────────
export function StatChip({ label, value, color = "var(--cyan)" }: { label: string; value: string | number; color?: string }) {
  return (
    <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", display: "flex", gap: 5, alignItems: "center" }}>
      {label} <strong style={{ color, fontSize: 13 }}>{value}</strong>
    </div>
  );
}
