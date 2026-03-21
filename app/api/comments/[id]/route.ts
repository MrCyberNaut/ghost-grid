import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

type Params = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { action } = await req.json() as { action: "approve" | "reject" };
  const status = action === "approve" ? "APPROVED" : "REJECTED";
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("field_reports")
    .update({ status })
    .eq("id", params.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}
