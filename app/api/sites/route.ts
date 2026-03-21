import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { SITES_PER_PAGE } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status  = searchParams.get("status");
  const source  = searchParams.get("source");
  const danger  = searchParams.get("danger");
  const q       = searchParams.get("q");
  const page    = parseInt(searchParams.get("page") || "1");
  const offset  = (page - 1) * SITES_PER_PAGE;

  const sb = createServiceClient();
  let query = sb.from("sites").select("*", { count: "exact" });

  if (status) query = query.eq("status", status);
  if (source) query = query.eq("source", source);
  if (danger) query = query.gte("danger_level", parseInt(danger));
  if (q)      query = query.ilike("name", `%${q}%`);

  query = query.order("created_at", { ascending: false }).range(offset, offset + SITES_PER_PAGE - 1);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data, count, page, perPage: SITES_PER_PAGE });
}

export async function POST(req: NextRequest) {
  // Admin only — create site directly (no submission queue)
  const body = await req.json();
  const sb = createServiceClient();

  const { data, error } = await sb.from("sites").insert({
    name:         body.name,
    codename:     body.codename || "UNKNOWN",
    area:         body.area,
    lat:          body.lat,
    lng:          body.lng,
    danger_level: body.danger_level || 3,
    access_type:  body.access_type || "UNKNOWN",
    decay_score:  body.decay_score || 50,
    description:  body.description,
    entry_intel:  body.entry_intel,
    best_time:    body.best_time,
    tags:         body.tags || [],
    status:       body.status || "PENDING",
    source:       body.source || "admin",
    source_url:   body.source_url,
    source_post:  body.source_post,
    submitted_by: body.submitted_by,
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
