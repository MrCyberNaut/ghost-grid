"use client";
import { useEffect, useRef, useCallback } from "react";
import type { Site } from "@/lib/supabase/types";
import { DANGER_COLORS } from "@/lib/constants";

interface MapContainerProps {
  token: string;
  sites: Site[];
  onSiteClick: (id: string) => void;
  onMapMove?: (lat: string, lng: string) => void;
}

import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

declare global {
  interface Window {
    __gg_flyTo: (coords: [number, number]) => void;
    __gg_addMarker: (site: Site) => void;
    __gg_openSite: (id: string) => void;
    __gg_removeMarker: (id: string) => void;
  }
}

export default function MapContainer({ token, sites, onSiteClick, onMapMove }: MapContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<any>(null);
  const markersRef   = useRef<Record<string, any>>({});

  const addMarker = useCallback((map: any, site: Site) => {
    if (markersRef.current[site.id]) return;
    const color = DANGER_COLORS[site.danger_level] || "#00dfc4";
    const el = document.createElement("div");
    el.style.cssText = "width:32px;height:32px;position:relative;cursor:pointer";
    el.innerHTML = `
      <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
        width:10px;height:10px;border-radius:50%;background:${color};border:2px solid ${color};
        box-shadow:0 0 10px ${color};z-index:2;
        ${site.danger_level === 5 ? "animation:throb 1s ease-in-out infinite" : ""}"></div>
      <div style="position:absolute;top:50%;left:50%;width:10px;height:10px;border-radius:50%;
        border:1px solid ${color};opacity:0;animation:ping 2.2s ease-out infinite"></div>
      <div style="position:absolute;top:50%;left:50%;width:10px;height:10px;border-radius:50%;
        border:1px solid ${color};opacity:0;animation:ping 2.2s ease-out .75s infinite"></div>`;

    const popup = new maplibregl.Popup({ offset: 22, closeButton: false }).setHTML(
      `<div style="font-family:'Share Tech Mono',monospace;font-size:8px;color:rgba(120,180,170,.6);letter-spacing:.2em;margin-bottom:3px">
         ${site.site_code} // ${site.codename}
       </div>
       <div style="font-family:'Chakra Petch',sans-serif;font-size:14px;font-weight:600;color:#e0fff9;margin-bottom:2px">
         ${site.name}
       </div>
       <div style="font-family:'Share Tech Mono',monospace;font-size:10px;color:rgba(120,180,170,.6);margin-bottom:9px">
         📍 ${site.area}
       </div>
       <button onclick="window.__gg_openSite('${site.id}')"
         style="width:100%;font-family:'Share Tech Mono',monospace;font-size:9px;letter-spacing:.12em;
         padding:5px 10px;border:1px solid #00dfc4;background:transparent;color:#00dfc4;
         cursor:pointer;text-transform:uppercase;border-radius:2px">
         OPEN DOSSIER →
       </button>`
    );

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([site.lng, site.lat])
      .setPopup(popup)
      .addTo(map);

    el.addEventListener("click", () => {
      onSiteClick(site.id);
      map.flyTo({ center: [site.lng, site.lat], zoom: 15, pitch: 50, duration: 1300 });
    });

    markersRef.current[site.id] = marker;
  }, [onSiteClick]);

  useEffect(() => {
    if (!token || !containerRef.current) return;
    let mounted = true;

    const init = () => {
      const map = new maplibregl.Map({
        container: containerRef.current!,
        style: `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${token}`,
        center: [72.845, 18.990],
        zoom: 12, pitch: 0,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({}), "bottom-right");

      map.on("load", () => {
        if (!mounted) return;
        sites.forEach(s => addMarker(map, s));
        fetch("/api/mapbox-usage/increment", { method: "POST" }).catch(() => {});
      });

      map.on("mousemove", (e: any) => {
        onMapMove?.(e.lngLat.lat.toFixed(4), e.lngLat.lng.toFixed(4));
      });
    };

    init();

    // Bridge functions for popup buttons and page.tsx
    window.__gg_openSite    = (id) => onSiteClick(id);
    window.__gg_flyTo       = ([lng, lat]) => mapRef.current?.flyTo({ center: [lng, lat], zoom: 15, pitch: 50, duration: 1300 });
    window.__gg_addMarker   = (site) => mapRef.current && addMarker(mapRef.current, site);
    window.__gg_removeMarker = (id) => {
      markersRef.current[id]?.remove();
      delete markersRef.current[id];
    };

    return () => { mounted = false; };
  }, [token]);

  // When new sites arrive (e.g. after approval), add their markers
  useEffect(() => {
    if (!mapRef.current) return;
    sites.forEach(s => addMarker(mapRef.current, s));
  }, [sites, addMarker]);

  return <div ref={containerRef} style={{ position: "fixed", inset: 0 }} />;
}
