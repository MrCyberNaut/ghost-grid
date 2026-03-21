import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("sites")
    .select("*, photos(*), field_reports(*), visit_logs(*)")
    .eq("id", params.id)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  return NextResponse.json({ data });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const body = await req.json();
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("sites")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", params.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const sb = createServiceClient();
  const { error } = await sb.from("sites").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
