"use client";
import { Plus, Terminal, LogOut } from "lucide-react";
import { HudButton, StatChip } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

type FilterKey = "all" | "verified" | "pending" | "danger" | "reddit" | "twitter";

const FILTERS: { label: string; key: FilterKey; isDanger?: boolean }[] = [
  { label: "ALL",       key: "all" },
  { label: "VERIFIED",  key: "verified" },
  { label: "PENDING",   key: "pending" },
  { label: "HIGH RISK", key: "danger", isDanger: true },
  { label: "REDDIT",    key: "reddit" },
  { label: "TWITTER",   key: "twitter" },
];

interface TopBarProps {
  siteCount: number;
  queueCount: number;
  filter: FilterKey;
  onFilter: (f: FilterKey) => void;
  onReport: () => void;
  onMod: () => void;
  modActive: boolean;
  bannerActive?: boolean; // if usage banner is showing, shift down
}

export default function TopBar({ siteCount, queueCount, filter, onFilter, onReport, onMod, modActive, bannerActive }: TopBarProps) {
  const router = useRouter();
  const supabase = createClient();

  const signOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <div style={{
      position: "fixed", top: bannerActive ? 40 : 0, left: 0, right: 0, height: 56, zIndex: 100,
      background: "linear-gradient(180deg, rgba(3,13,18,.98) 0%, rgba(3,13,18,.82) 100%)",
      borderBottom: "1px solid var(--pb)", backdropFilter: "blur(14px)",
      display: "flex", alignItems: "center", padding: "0 20px", gap: 14, transition: "top .3s",
    }}>
      {/* Logo */}
      <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
        <span className="glitch" style={{ fontFamily: "var(--ft)", fontSize: 17, fontWeight: 900,
          letterSpacing: ".14em", color: "var(--cyan)", cursor: "default", userSelect: "none" }}>
          GHOST
        </span>
        <span className="pdot" style={{ display: "inline-block", width: 6, height: 6,
          borderRadius: "50%", background: "var(--cyan)", boxShadow: "0 0 8px var(--cyan)" }} />
        <span className="glitch" style={{ fontFamily: "var(--ft)", fontSize: 17, fontWeight: 900,
          letterSpacing: ".14em", color: "var(--cyan)", cursor: "default", userSelect: "none" }}>
          GRID
        </span>
        <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em", marginLeft: 4 }}>
          // MUMBAI //
        </span>
      </div>

      <div style={{ width: 1, height: 32, background: "var(--pb)", flexShrink: 0 }} />
      <StatChip label="SITES" value={siteCount} />
      <StatChip label="QUEUE" value={queueCount} color="var(--yellow)" />
      <div style={{ width: 1, height: 32, background: "var(--pb)", flexShrink: 0 }} />

      {/* Filters */}
      <div style={{ display: "flex", gap: 5, flex: 1, justifyContent: "center", overflow: "hidden" }}>
        {FILTERS.map(({ label, key, isDanger }) => {
          const active = filter === key;
          return (
            <button key={key} onClick={() => onFilter(key)} style={{
              fontFamily: "var(--fm)", fontSize: 10, letterSpacing: ".09em", padding: "4px 12px",
              border: `1px solid ${active ? (isDanger ? "var(--red)" : "var(--cyan)") : "var(--pb)"}`,
              borderRadius: 2,
              background: active ? (isDanger ? "rgba(239,68,68,.08)" : "rgba(0,223,196,.08)") : "transparent",
              color: active ? (isDanger ? "var(--red)" : "var(--cyan)") : "var(--td)",
              cursor: "pointer", transition: "all .2s", textTransform: "uppercase", whiteSpace: "nowrap",
              boxShadow: active ? `0 0 10px ${isDanger ? "rgba(239,68,68,.14)" : "rgba(0,223,196,.14)"}` : undefined,
            }}>
              {label}
            </button>
          );
        })}
      </div>

      {/* Actions */}
      <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
        <HudButton onClick={onReport}><Plus size={10} /> REPORT SITE</HudButton>
        <HudButton onClick={onMod} variant={modActive ? "purple" : "ghost"}>
          <Terminal size={10} /> MOD
          <span style={{ color: "var(--yellow)", marginLeft: 2 }}>▲{queueCount}</span>
        </HudButton>
        <HudButton onClick={signOut} variant="ghost" size="sm">
          <LogOut size={9} />
        </HudButton>
      </div>
    </div>
  );
}
