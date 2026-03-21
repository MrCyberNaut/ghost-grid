import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { RATE_LIMIT_REPORTS } from "@/lib/constants";

// In-memory rate limiter (per IP, resets on cold start — use Upstash for production)
const ipWindows = new Map<string, { count: number; reset: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const window = ipWindows.get(ip);
  if (!window || now > window.reset) {
    ipWindows.set(ip, { count: 1, reset: now + 60 * 60 * 1000 });
    return true;
  }
  if (window.count >= RATE_LIMIT_REPORTS) return false;
  window.count++;
  return true;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "PENDING";
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("field_reports")
    .select("*, sites(name, site_code)")
    .eq("status", status)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "unknown";
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: "Too many reports — try again later" }, { status: 429 });
  }

  const body = await req.json();
  if (!body.site_id || !body.content?.trim()) {
    return NextResponse.json({ error: "site_id and content are required" }, { status: 400 });
  }

  const sb = createServiceClient();
  const { data, error } = await sb
    .from("field_reports")
    .insert({
      site_id: body.site_id,
      author:  body.author?.slice(0, 80) || "Anonymous",
      content: body.content.slice(0, 1000),
      status:  "PENDING",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
