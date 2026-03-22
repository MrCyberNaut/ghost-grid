"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import TopBar from "@/components/panels/TopBar";
import Sidebar from "@/components/panels/Sidebar";
import DetailPanel from "@/components/panels/DetailPanel";
import { ModConsole, IntelFeed, BottomBar } from "@/components/panels/Panels";
import SubmitModal from "@/components/modals/SubmitModal";
import { HUDOverlays, Toast } from "@/components/ui";
import MapboxUsageBanner from "@/components/map/MapboxUsageBanner";
import type { Site, Submission, IntelFeedItem } from "@/lib/supabase/types";

// Mapbox can only run client-side — no SSR
const MapContainer = dynamic(() => import("@/components/map/MapContainer"), { ssr: false });

type FilterKey = "all" | "verified" | "pending" | "danger" | "reddit" | "twitter";

export default function DashboardPage() {
  const [sites, setSites]           = useState<Site[]>([]);
  const [queue, setQueue]           = useState<Submission[]>([]);
  const [feed, setFeed]             = useState<IntelFeedItem[]>([]);
  const [mapToken, setMapToken]     = useState<string | null>(null);
  const [usageBlocked, setUsageBlocked] = useState(false);

  const [activeSiteId, setActiveSiteId] = useState<string | null>(null);
  const [filter, setFilter]         = useState<FilterKey>("all");
  const [sbCollapsed, setSbCollapsed] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [feedOpen, setFeedOpen]     = useState(false);
  const [modOpen, setModOpen]       = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [coords, setCoords]         = useState({ lat: "18.9900", lng: "72.8450" });
  const [toast, setToast]           = useState<string | null>(null);
  const [bannerActive, setBannerActive] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3400);
  }, []);

  // Initial data load
  useEffect(() => {
    const load = async () => {
      const [sitesRes, queueRes, feedRes, usageRes] = await Promise.all([
        fetch("/api/sites"),
        fetch("/api/submissions?status=PENDING"),
        fetch("/api/intel"),
        fetch("/api/mapbox-usage/status"),
      ]);
      if (sitesRes.ok)  setSites((await sitesRes.json()).data || []);
      if (queueRes.ok)  setQueue((await queueRes.json()).data || []);
      if (feedRes.ok)   setFeed((await feedRes.json()).data || []);
      if (usageRes.ok) {
        const u = await usageRes.json();
        if (u.level === "critical") setBannerActive(true);
        if (u.pct >= 0.98) setUsageBlocked(true);
      }
    };
    load();

    // Check if usage banner should show
    fetch("/api/mapbox-usage/status")
      .then(r => r.json())
      .then(u => { if (u.level !== "ok") setBannerActive(true); })
      .catch(() => {});

    // Set MapTiler token — free tier, no billing risk, 100k loads/month
    const token = process.env.NEXT_PUBLIC_MAPTILER_KEY;
    if (token && !usageBlocked) setMapToken(token);
  }, []);

  const openSite = useCallback((id: string) => {
    setActiveSiteId(id);
    setDetailOpen(true);
    if (modOpen) setModOpen(false);
    const site = sites.find(s => s.id === id);
    if (site) window.__gg_flyTo?.([site.lng, site.lat]);
  }, [sites, modOpen]);

  const closeDetail = useCallback(() => {
    setDetailOpen(false);
    setActiveSiteId(null);
  }, []);

  const handleModAct = useCallback(async (
    id: string, action: "approve" | "flag" | "reject", modNote?: string
  ) => {
    const res = await fetch(`/api/submissions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, mod_note: modNote }),
    });
    if (!res.ok) { showToast("⚠ Mod action failed"); return; }
    const { data } = await res.json();

    setQueue(q => q.filter(s => s.id !== id));

    if (action === "approve" && data?.site) {
      setSites(s => [...s, data.site]);
      window.__gg_addMarker?.(data.site);
      showToast(`✓ ${data.site.name} approved and published to grid`);
    } else if (action === "flag") {
      showToast(`⚑ Submission flagged for further review`);
    } else {
      showToast(`✕ Submission rejected`);
    }
  }, [showToast]);

  const handleAddToQueue = useCallback(async (item: IntelFeedItem) => {
    // Add a synthetic submission from intel feed
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: item.title.slice(0, 60),
        area: "Unknown — from Intel Feed",
        description: item.title,
        submitted_by: item.source_handle,
        danger_level: 2,
        access_type: "UNKNOWN",
        source_url: "",
      }),
    });
    if (res.ok) {
      const { data } = await res.json();
      setQueue(q => [...q, data]);
      showToast("✓ Added to mod queue");
    }
  }, [showToast]);

  const activeSite = sites.find(s => s.id === activeSiteId) ?? null;

  return (
    <div style={{ width: "100vw", height: "100vh", background: "var(--bg)", overflow: "hidden" }}>
      {/* Map */}
      {mapToken && !usageBlocked ? (
        <MapContainer
          token={mapToken}
          sites={sites.filter(s => s.status === "VERIFIED")}
          onSiteClick={openSite}
          onMapMove={(lat, lng) => setCoords({ lat, lng })}
        />
      ) : (
        <div style={{
          position: "fixed", inset: 0, background: "var(--bg)",
          display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 8,
        }}>
          <div style={{ fontFamily: "var(--fm)", fontSize: 11, color: "var(--td)", letterSpacing: ".3em" }}>
            {usageBlocked ? "MAP LAYER DISABLED — MONTHLY LIMIT REACHED" : "MAP LAYER OFFLINE — SET NEXT_PUBLIC_MAPTILER_KEY"}
          </div>
          {usageBlocked && (
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--red)", letterSpacing: ".1em" }}>
              USAGE LIMIT HIT — UPGRADE PLAN OR WAIT FOR NEXT BILLING CYCLE
            </div>
          )}
        </div>
      )}

      <HUDOverlays />
      {bannerActive && <MapboxUsageBanner />}

      <TopBar
        siteCount={sites.filter(s => s.status === "VERIFIED").length}
        queueCount={queue.length}
        filter={filter}
        onFilter={setFilter}
        onReport={() => setSubmitOpen(true)}
        onMod={() => { setModOpen(m => !m); if (detailOpen) closeDetail(); }}
        modActive={modOpen}
        bannerActive={bannerActive}
      />

      <Sidebar
        sites={sites}
        activeSiteId={activeSiteId}
        filter={filter}
        onOpen={openSite}
        collapsed={sbCollapsed}
        onToggle={() => setSbCollapsed(c => !c)}
      />

      <DetailPanel
        site={activeSite}
        open={detailOpen}
        onClose={closeDetail}
        onToast={showToast}
      />

      <ModConsole
        open={modOpen}
        queue={queue}
        onAct={handleModAct}
      />

      <IntelFeed
        open={feedOpen}
        onClose={() => setFeedOpen(false)}
        items={feed}
        onSiteOpen={openSite}
        onAddToQueue={handleAddToQueue}
      />

      <BottomBar
        coords={coords}
        feedOpen={feedOpen}
        onFeedToggle={() => setFeedOpen(f => !f)}
      />

      <SubmitModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onToast={showToast}
      />

      <Toast message={toast} />
    </div>
  );
}
