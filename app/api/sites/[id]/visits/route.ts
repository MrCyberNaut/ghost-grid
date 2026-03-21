import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("visit_logs")
    .select("*")
    .eq("site_id", params.id)
    .order("visited_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest, { params }: Params) {
  const { note } = await req.json();
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("visit_logs")
    .insert({ site_id: params.id, note: note || null })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
