"use client";
import { useEffect, useRef, useCallback } from "react";
import maplibregl from "maplibre-gl"; // Safe to import since MapContainer is next/dynamic ssr:false
import "maplibre-gl/dist/maplibre-gl.css";
import type { Site } from "@/lib/supabase/types";
import { DANGER_COLORS } from "@/lib/constants";

// FIX: Inline critical CSS to ensure marker positioning rules are present before JS runs.
// This solves the race condition where markers "drift" or "float" because the 
// MapLibre CSS rule for .maplibregl-marker is missing during the first transform.
const injectCSS = () => {
  if (typeof document === 'undefined' || document.getElementById('maplibre-critical')) return;
  const style = document.createElement('style');
  style.id = 'maplibre-critical';
  style.innerHTML = `
    .maplibregl-marker { position: absolute; top: 0; left: 0; will-change: transform; pointer-events: none; }
    .maplibregl-marker > * { pointer-events: auto; }
    .maplibregl-popup { position: absolute; pointer-events: none; top: 0; left: 0; }
    .maplibregl-popup-content { pointer-events: auto; background:transparent !important; padding:0 !important; box-shadow:none !important; border-radius:0 !important; }
    .maplibregl-popup-tip { display:none !important; }
    .maplibregl-canvas-container.maplibregl-interactive, .maplibregl-ctrl-group button { cursor: crosshair; }
  `;
  document.head.appendChild(style);
};

interface MapContainerProps {
  token: string;
  sites: Site[];
  onSiteClick: (id: string) => void;
  onMapMove?: (lat: string, lng: string) => void;
}

declare global {
  interface Window {
    __gg_flyTo: (coords: [number, number]) => void;
    __gg_addMarker: (site: Site) => void;
    __gg_openSite: (id: string) => void;
    __gg_removeMarker: (id: string) => void;
  }
}

export default function MapContainer({ token, sites, onSiteClick, onMapMove }: MapContainerProps) {
  const containerRef   = useRef<HTMLDivElement>(null);
  const mapRef         = useRef<any>(null);
  const markersRef     = useRef<Record<string, any>>({});

  const addMarker = useCallback((map: any, site: Site) => {
    if (markersRef.current[site.id]) return;
    const color = DANGER_COLORS[site.danger_level] || "#00dfc4";
    const el = document.createElement("div");

    // Container (48px) ensures rings don't overflow the DOM element bounding box
    el.style.cssText = "width:48px;height:48px;position:absolute;cursor:pointer;pointer-events:none";
    el.innerHTML = `
      <div style="
        position:absolute;top:50%;left:50%;
        transform:translate(-50%,-50%);
        width:12px;height:12px;border-radius:50%;
        background:${color};border:2px solid ${color};
        box-shadow:0 0 12px ${color};z-index:2;
        pointer-events:all;
        ${site.danger_level === 5 ? "animation:throb 1s ease-in-out infinite" : ""}
      "></div>
      <div style="
        position:absolute;top:50%;left:50%;
        transform:translate(-50%,-50%);
        width:12px;height:12px;border-radius:50%;
        border:1px solid ${color};
        animation:ping 2.2s ease-out infinite;
        pointer-events:none;
      "></div>
      <div style="
        position:absolute;top:50%;left:50%;
        transform:translate(-50%,-50%);
        width:12px;height:12px;border-radius:50%;
        border:1px solid ${color};
        animation:ping 2.2s ease-out 0.75s infinite;
        pointer-events:none;
      "></div>`;

    const popup = new maplibregl.Popup({ offset: 24, closeButton: false }).setHTML(
      `<div style="background:#0d1f1e;border:1px solid #00dfc4;border-radius:4px;padding:12px 14px;min-width:180px">
         <div style="font-family:'Share Tech Mono',monospace;font-size:8px;color:#5ecfbf;letter-spacing:.2em;margin-bottom:3px">
           ${site.site_code} // ${site.codename}
         </div>
         <div style="font-family:'Chakra Petch',sans-serif;font-size:14px;font-weight:600;color:#e0fff9;margin-bottom:2px">
           ${site.name}
         </div>
         <div style="font-family:'Share Tech Mono',monospace;font-size:10px;color:#8ecfc9;margin-bottom:9px">
           📍 ${site.area}
         </div>
         <button onclick="window.__gg_openSite('${site.id}')"
           style="width:100%;font-family:'Share Tech Mono',monospace;font-size:9px;letter-spacing:.12em;
           padding:5px 10px;border:1px solid #00dfc4;background:transparent;color:#00dfc4;
           cursor:pointer;text-transform:uppercase;border-radius:2px">
           OPEN DOSSIER →
         </button>
       </div>`
    );

    const marker = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat([site.lng, site.lat])
      .setPopup(popup)
      .addTo(map);

    // Only the center dot fires the click, preserving coordinate accuracy
    el.querySelector("div")!.addEventListener("click", () => {
      onSiteClick(site.id);
      map.flyTo({ center: [site.lng, site.lat], zoom: 15, pitch: 45, duration: 1200 });
    });

    markersRef.current[site.id] = marker;
  }, [onSiteClick]);

  useEffect(() => {
    if (!token || !containerRef.current) return;
    let mounted = true;

    const initMap = () => {
      injectCSS();
      
      const map = new maplibregl.Map({
        container: containerRef.current!,
        style: `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${token}`,
        center: [72.845, 18.990],
        zoom: 11,
        pitch: 0,
      });
      mapRef.current = map;

      // Padding ensures center fits within UI panels (Sidebar: 320px, TopBar: 60px)
      map.setPadding({ top: 60, bottom: 90, left: 320, right: 0 });
      map.addControl(new maplibregl.NavigationControl({}), "bottom-right");

      map.on("load", () => {
        if (!mounted) return;

        if (sites.length > 0) {
          const coords = sites.map(s => [s.lng, s.lat] as [number, number]);
          const bounds = coords.reduce(
            (b, c) => b.extend(c),
            new maplibregl.LngLatBounds(coords[0], coords[0])
          );
          map.fitBounds(bounds, {
            padding: { top: 70, bottom: 70, left: 70, right: 70 },
            maxZoom: 13,
            pitch: 0,
            bearing: 0,
            duration: 0,
          });
        }

        sites.forEach(s => addMarker(map, s));
        fetch("/api/mapbox-usage/increment", { method: "POST" }).catch(() => {});
      });

      map.on("mousemove", (e: any) => {
        onMapMove?.(e.lngLat.lat.toFixed(4), e.lngLat.lng.toFixed(4));
      });

      // Bridge functions for popups and page.tsx
      window.__gg_openSite    = (id) => onSiteClick(id);
      window.__gg_flyTo       = ([lng, lat]) => mapRef.current?.flyTo({ center: [lng, lat], zoom: 15, pitch: 45, duration: 1200 });
      window.__gg_addMarker   = (site) => mapRef.current && addMarker(mapRef.current, site);
      window.__gg_removeMarker = (id) => {
        markersRef.current[id]?.remove();
        delete markersRef.current[id];
      };
    };

    initMap();

    return () => { 
      mounted = false; 
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [token]);

  // Handle dynamic site additions (e.g. from submissions)
  useEffect(() => {
    if (!mapRef.current) return;
    sites.forEach(s => addMarker(mapRef.current, s));
  }, [sites, addMarker]);

  return <div ref={containerRef} style={{ position: "fixed", inset: 0 }} />;
}


