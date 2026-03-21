import { NextResponse } from "next/server";
import { createServiceClient, checkIsAdmin } from "@/lib/supabase/server";

export async function GET() {
  const isAdmin = await checkIsAdmin();
  if (!isAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const sb = createServiceClient();
  const { data, error } = await sb
    .from("intel_feed")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(req: Request) {
  const isAdmin = await checkIsAdmin();
  if (!isAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = await req.json();
  const sb = createServiceClient();
  const { data, error } = await sb.from("intel_feed").insert({
    source:         body.source,
    source_handle:  body.source_handle,
    title:          body.title,
    meta:           body.meta,
    linked_site_id: body.linked_site_id || null,
  }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
