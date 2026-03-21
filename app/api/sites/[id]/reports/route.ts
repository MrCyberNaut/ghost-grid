import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("field_reports")
    .select("*")
    .eq("site_id", params.id)
    .in("status", ["APPROVED"])
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}
