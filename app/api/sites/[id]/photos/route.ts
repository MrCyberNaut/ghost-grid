import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

type Params = { params: { id: string } };

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED  = ["image/jpeg","image/png","image/webp","image/heic"];

export async function GET(_req: NextRequest, { params }: Params) {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("photos")
    .select("*")
    .eq("site_id", params.id)
    .order("uploaded_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Attach public URLs
  const withUrls = (data || []).map(p => ({
    ...p,
    url: sb.storage.from("site-photos").getPublicUrl(p.storage_path).data.publicUrl,
  }));
  return NextResponse.json({ data: withUrls });
}

export async function POST(req: NextRequest, { params }: Params) {
  const form  = await req.formData();
  const file  = form.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (!ALLOWED.includes(file.type)) return NextResponse.json({ error: "Invalid file type" }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 400 });

  const caption = (form.get("caption") as string) || null;
  const ext     = file.name.split(".").pop() || "jpg";
  const path    = `${params.id}/${Date.now()}.${ext}`;

  const sb       = createServiceClient();
  const buffer   = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await sb.storage
    .from("site-photos")
    .upload(path, buffer, { contentType: file.type, upsert: false });
  if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 500 });

  const { data, error } = await sb.from("photos").insert({
    site_id:      params.id,
    storage_path: path,
    caption,
    size_bytes: file.size,
  }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const url = sb.storage.from("site-photos").getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ data: { ...data, url } }, { status: 201 });
}
