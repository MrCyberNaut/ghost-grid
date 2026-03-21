"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import TopBar from "@/components/panels/TopBar";
import Sidebar from "@/components/panels/Sidebar";
import DetailPanel from "@/components/panels/DetailPanel";
import { ModConsole, IntelFeed, BottomBar } from "@/components/panels/Panels";
import SubmitModal from "@/components/modals/SubmitModal";
import { HUDOverlays, Toast } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Site, Submission, IntelFeedItem } from "@/lib/supabase/types";

// MapLibre can only run client-side — no SSR
const MapContainer = dynamic(() => import("@/components/map/MapContainer"), { ssr: false });

type FilterKey = "all" | "verified" | "pending" | "danger" | "reddit" | "twitter";

export default function DashboardPage() {
  const [sites, setSites]           = useState<Site[]>([]);
  const [queue, setQueue]           = useState<Submission[]>([]);
  const [feed, setFeed]             = useState<IntelFeedItem[]>([]);
  const [mapToken, setMapToken]     = useState<string | null>(null);
  const [isAdmin, setIsAdmin]       = useState(false);

  const [activeSiteId, setActiveSiteId] = useState<string | null>(null);
  const [filter, setFilter]         = useState<FilterKey>("all");
  const [sbCollapsed, setSbCollapsed] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [feedOpen, setFeedOpen]     = useState(false);
  const [modOpen, setModOpen]       = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [coords, setCoords]         = useState({ lat: "19.0760", lng: "72.8777" });
  const [toast, setToast]           = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3400);
  }, []);

  // Initial data load
  useEffect(() => {
    const load = async () => {
      const sb = createClient();
      const { data: { user } } = await sb.auth.getUser();
      const userIsAdmin = user?.email === process.env.NEXT_PUBLIC_ADMIN_EMAIL;
      setIsAdmin(!!userIsAdmin);

      const promises: Promise<any>[] = [fetch("/api/sites")];
      if (userIsAdmin) {
        promises.push(fetch("/api/submissions?status=PENDING"));
        promises.push(fetch("/api/intel"));
      }
      
      const res = await Promise.all(promises);
      if (res[0].ok) setSites((await res[0].json()).data || []);
      
      if (userIsAdmin) {
        if (res[1]?.ok) setQueue((await res[1].json()).data || []);
        if (res[2]?.ok) setFeed((await res[2].json()).data || []);
      }
    };
    load();

    // Set MapTiler token from env
    const token = process.env.NEXT_PUBLIC_MAPTILER_KEY;
    if (token) setMapToken(token);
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
      {mapToken ? (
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
            MAP LAYER OFFLINE — SET NEXT_PUBLIC_MAPTILER_KEY
          </div>
        </div>
      )}

      <HUDOverlays />

      <TopBar
        siteCount={sites.filter(s => s.status === "VERIFIED").length}
        queueCount={isAdmin ? queue.length : 0}
        filter={filter}
        onFilter={setFilter}
        onReport={() => setSubmitOpen(true)}
        onMod={isAdmin ? () => { setModOpen(m => !m); if (detailOpen) closeDetail(); } : () => {}}
        modActive={modOpen}
        bannerActive={false}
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

      {isAdmin && (
        <ModConsole
          open={modOpen}
          queue={queue}
          onAct={handleModAct}
        />
      )}

      {isAdmin && (
        <IntelFeed
          open={feedOpen}
          onClose={() => setFeedOpen(false)}
          items={feed}
          onSiteOpen={openSite}
          onAddToQueue={handleAddToQueue}
        />
      )}

      <BottomBar
        coords={coords}
        feedOpen={feedOpen}
        onFeedToggle={isAdmin ? () => setFeedOpen(f => !f) : () => {}}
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
