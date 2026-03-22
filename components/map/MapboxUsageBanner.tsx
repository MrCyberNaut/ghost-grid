"use client";
import { useEffect, useState } from "react";
import type { UsageStatus } from "@/lib/supabase/types";

export default function MapboxUsageBanner() {
  const [usage, setUsage] = useState<UsageStatus | null>(null);

  useEffect(() => {
    fetch("/api/mapbox-usage/status")
      .then(r => r.json())
      .then(setUsage)
      .catch(() => {});
  }, []);

  if (!usage || usage.level === "ok") return null;

  const msgs = {
    warn:     `⚠ MAPBOX USAGE: ${usage.count.toLocaleString()} / ${usage.limit.toLocaleString()} loads this month (${usage.pct.toFixed(0)}%) — approaching free tier limit`,
    danger:   `⚠ MAPBOX USAGE: ${usage.count.toLocaleString()} / ${usage.limit.toLocaleString()} (${usage.pct.toFixed(0)}%) — HIGH — consider upgrading before limit is hit`,
    critical: `🚨 MAPBOX USAGE CRITICAL: ${usage.count.toLocaleString()} / ${usage.limit.toLocaleString()} (${usage.pct.toFixed(0)}%) — MAP WILL AUTO-DISABLE AT 98%`,
  };

  return (
    <div className={`usage-banner ${usage.level}`}>
      {msgs[usage.level as keyof typeof msgs]}
    </div>
  );
}
