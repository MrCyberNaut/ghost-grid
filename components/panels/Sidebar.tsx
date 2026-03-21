"use client";
import { useState, useMemo } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { SpotlightCard, Badge, ThreatBars, statusBadgeVariant } from "@/components/ui";
import type { Site } from "@/lib/supabase/types";

type FilterKey = "all" | "verified" | "pending" | "danger" | "reddit" | "twitter";

interface SidebarProps {
  sites: Site[];
  activeSiteId: string | null;
  filter: FilterKey;
  onOpen: (id: string) => void;
  collapsed: boolean;
  onToggle: () => void;
}

function SiteCard({ site, active, onClick, delay = 0 }: {
  site: Site; active: boolean; onClick: () => void; delay?: number;
}) {
  return (
    <SpotlightCard onClick={onClick}
      className="card-in"
      style={{
        padding: "12px 16px", borderBottom: "1px solid rgba(0,223,196,.05)",
        cursor: "pointer", background: active ? "rgba(0,223,196,.04)" : "transparent",
        transition: "background .18s", animationDelay: `${delay}s`, position: "relative",
      }}>
      {active && (
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3,
          background: "var(--cyan)", boxShadow: "0 0 8px var(--cyan)" }} />
      )}
      <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".2em", marginBottom: 2 }}>
        {site.site_code} // {site.codename}
      </div>
      <div style={{ fontFamily: "var(--fb)", fontSize: 13, fontWeight: 600, color: "var(--tb)", marginBottom: 2 }}>
        {site.name}
      </div>
      <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", marginBottom: 8 }}>
        📍 {site.area}
      </div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 7 }}>
        <Badge variant={statusBadgeVariant(site.status)}>{site.status}</Badge>
        <Badge variant={site.source === "reddit" ? "reddit" : site.source === "twitter" ? "twitter" : "default"}>
          {site.source.toUpperCase()}
        </Badge>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <span style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)", letterSpacing: ".08em", textTransform: "uppercase" }}>THREAT</span>
          <ThreatBars level={site.danger_level} />
        </div>
        <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)" }}>
          ▲ <span style={{ color: "var(--cyan)" }}>{site.upvotes}</span>
        </span>
      </div>
    </SpotlightCard>
  );
}

export default function Sidebar({ sites, activeSiteId, filter, onOpen, collapsed, onToggle }: SidebarProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    let items = sites.filter(s => {
      if (filter === "verified") return s.status === "VERIFIED";
      if (filter === "pending")  return s.status === "PENDING";
      if (filter === "danger")   return s.danger_level >= 4;
      if (filter === "reddit")   return s.source === "reddit";
      if (filter === "twitter")  return s.source === "twitter";
      return true;
    });
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.codename.toLowerCase().includes(q)
      );
    }
    return items;
  }, [sites, filter, search]);

  return (
    <>
      <div style={{
        position: "fixed", top: 56, left: 0, bottom: 40, width: 310, zIndex: 50,
        background: "var(--panel)", borderRight: "1px solid var(--pb)", backdropFilter: "blur(16px)",
        display: "flex", flexDirection: "column",
        transform: collapsed ? "translateX(-310px)" : "none",
        transition: "transform .4s cubic-bezier(.22,1,.36,1)",
      }}>
        {/* Header */}
        <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--pb)",
          display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em", textTransform: "uppercase" }}>
            SITE REGISTRY
          </span>
          <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)" }}>
            {filtered.length} SITES
          </span>
        </div>

        {/* Search */}
        <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--pb)", position: "relative" }}>
          <Search size={11} style={{ position: "absolute", left: 23, top: "50%", transform: "translateY(-50%)", color: "var(--td)" }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="SEARCH SITES..."
            className="ghost-input"
            style={{ paddingLeft: 28 }}
          />
        </div>

        {/* List */}
        <div style={{ overflowY: "auto", flex: 1 }}>
          {filtered.map((s, i) => (
            <SiteCard key={s.id} site={s} active={activeSiteId === s.id}
              onClick={() => onOpen(s.id)} delay={i * 0.04} />
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)" }}>
              NO SITES MATCH FILTER
            </div>
          )}
        </div>
      </div>

      {/* Collapse toggle */}
      <div onClick={onToggle} style={{
        position: "fixed", top: "50%",
        left: collapsed ? 0 : 310,
        transform: "translateY(-50%)",
        zIndex: 51, width: 18, height: 54,
        background: "var(--panel)", border: "1px solid var(--pb)",
        borderLeft: collapsed ? undefined : "none",
        cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
        transition: "left .4s cubic-bezier(.22,1,.36,1)", backdropFilter: "blur(16px)",
      }}>
        {collapsed
          ? <ChevronRight size={10} color="var(--td)" />
          : <ChevronLeft size={10} color="var(--td)" />
        }
      </div>
    </>
  );
}
