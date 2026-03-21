import { NextRequest, NextResponse } from "next/server";
import { createServiceClient, checkIsAdmin } from "@/lib/supabase/server";
import { RATE_LIMIT_SUBMISSIONS } from "@/lib/constants";

const ipWindows = new Map<string, { count: number; reset: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const w = ipWindows.get(ip);
  if (!w || now > w.reset) {
    ipWindows.set(ip, { count: 1, reset: now + 60 * 60 * 1000 });
    return true;
  }
  if (w.count >= RATE_LIMIT_SUBMISSIONS) return false;
  w.count++;
  return true;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "PENDING";
  
  if (status !== "VERIFIED") {
    // Only admins can see non-verified (PENDING, REJECTED, etc)
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const sb = createServiceClient();
  const { data, error } = await sb
    .from("submissions")
    .select("*")
    .eq("status", status)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "unknown";
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: "Too many submissions — please wait before trying again" }, { status: 429 });
  }

  const body = await req.json();
  if (!body.name?.trim() || !body.area?.trim()) {
    return NextResponse.json({ error: "Name and area are required" }, { status: 400 });
  }

  const sb = createServiceClient();
  const { data, error } = await sb.from("submissions").insert({
    name:          body.name.slice(0, 200),
    area:          body.area.slice(0, 200),
    description:   body.description?.slice(0, 2000),
    lat:           body.lat || null,
    lng:           body.lng || null,
    danger_level:  body.danger_level || 3,
    access_type:   body.access_type || "UNKNOWN",
    source_url:    body.source_url?.slice(0, 500),
    submitted_by:  body.submitted_by?.slice(0, 100) || "Anonymous",
    status:        "PENDING",
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
