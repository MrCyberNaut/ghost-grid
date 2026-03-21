import { NextRequest, NextResponse } from "next/server";
import { createServiceClient, checkIsAdmin } from "@/lib/supabase/server";

type Params = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  const isAdmin = await checkIsAdmin();
  if (!isAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = await req.json() as {
    action: "approve" | "flag" | "reject";
    mod_note?: string;
  };

  const sb = createServiceClient();

  // Fetch the submission
  const { data: sub, error: subErr } = await sb
    .from("submissions").select("*").eq("id", params.id).single();
  if (subErr || !sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  if (body.action === "approve") {
    // Create a real site from the submission
    const { data: site, error: siteErr } = await sb.from("sites").insert({
      name:         sub.name,
      codename:     "NEW LEAD",
      area:         sub.area,
      lat:          sub.lat ?? 19.076 + (Math.random() - .5) * .1,
      lng:          sub.lng ?? 72.8777 + (Math.random() - .5) * .12,
      danger_level: sub.danger_level,
      access_type:  sub.access_type,
      decay_score:  50,
      description:  sub.description,
      source:       "user",
      source_url:   sub.source_url,
      source_post:  `Submitted by ${sub.submitted_by}`,
      submitted_by: sub.submitted_by,
      status:       "VERIFIED",
      tags:         ["user-submitted"],
    }).select().single();

    if (siteErr) return NextResponse.json({ error: siteErr.message }, { status: 500 });

    // Mark submission as approved
    await sb.from("submissions").update({
      status: "APPROVED", mod_note: body.mod_note ?? null
    }).eq("id", params.id);

    return NextResponse.json({ data: { site } });
  }

  // Flag or Reject
  const newStatus = body.action === "flag" ? "FLAGGED" : "REJECTED";
  const { error } = await sb.from("submissions").update({
    status: newStatus, mod_note: body.mod_note ?? null
  }).eq("id", params.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: { status: newStatus } });
}
