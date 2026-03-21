import { notFound } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/server";
import { DANGER_COLORS, DANGER_LABELS, ACCESS_COLORS } from "@/lib/constants";
import type { Site, Photo, FieldReport } from "@/lib/supabase/types";
import type { Metadata } from "next";

interface Props { params: { token: string } }

async function getSite(token: string) {
  const sb = createServiceClient();
  const { data } = await sb
    .from("sites")
    .select("*, photos(*), field_reports(*)")
    .eq("share_token", token)
    .eq("status", "VERIFIED")
    .eq("is_public", true)
    .single();
  return data as (Site & { photos: Photo[]; field_reports: FieldReport[] }) | null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await getSite(params.token);
  if (!site) return { title: "Site Not Found — GHOST·GRID" };
  return {
    title: `${site.name} // ${site.codename} — GHOST·GRID`,
    description: site.description || `Abandoned site in ${site.area}, Mumbai.`,
  };
}

export default async function SharePage({ params }: Props) {
  const site = await getSite(params.token);
  if (!site) notFound();

  const dColor = DANGER_COLORS[site.danger_level] ?? "#eab308";
  const aColor = ACCESS_COLORS[site.access_type] ?? "var(--cyan)";
  const approvedReports = site.field_reports?.filter(r => r.status === "APPROVED") ?? [];

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--fb)", padding: "40px 20px" }}>
      {/* Scanlines via body::after */}
      <div style={{ maxWidth: 680, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 32, paddingBottom: 20, borderBottom: "1px solid var(--pb)" }}>
          <div className="glitch" style={{ fontFamily: "var(--ft)", fontSize: 14, fontWeight: 900,
            letterSpacing: ".15em", color: "var(--cyan)", marginBottom: 8 }}>
            GHOST·GRID // MUMBAI
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 10, color: "var(--td)", letterSpacing: ".25em", marginBottom: 16 }}>
            {site.site_code} — PUBLIC DOSSIER
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 11, letterSpacing: ".22em", color: "var(--cyan)",
            textShadow: "0 0 10px rgba(0,223,196,.4)", marginBottom: 6 }}>
            // {site.codename} //
          </div>
          <h1 style={{ fontFamily: "var(--fb)", fontSize: 28, fontWeight: 600, color: "var(--tb)", marginBottom: 6 }}>
            {site.name}
          </h1>
          <div style={{ fontFamily: "var(--fm)", fontSize: 11, color: "var(--td)" }}>📍 {site.area}, Mumbai</div>
        </div>

        {/* Photos */}
        {site.photos?.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em",
              textTransform: "uppercase", marginBottom: 10 }}>FIELD PHOTOGRAPHY</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 8 }}>
              {site.photos.map(p => (
                <div key={p.id} style={{ aspectRatio: "4/3", background: "rgba(0,0,0,.4)",
                  border: "1px solid var(--pb)", borderRadius: 2, overflow: "hidden" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url || `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-photos/${p.storage_path}`}
                    alt={p.caption || "Site photo"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Threat Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 24 }}>
          {[
            { label: "DANGER LEVEL", val: `${site.danger_level}/5 — ${DANGER_LABELS[site.danger_level]}`, color: dColor },
            { label: "ACCESS TYPE",  val: site.access_type, color: aColor },
            { label: "DECAY SCORE",  val: `${site.decay_score}%`, color: "var(--yellow)" },
            { label: "STATUS",       val: site.status, color: "var(--green)" },
          ].map(({ label, val, color }) => (
            <div key={label} style={{ background: "rgba(0,223,196,.03)", border: "1px solid var(--pb)",
              padding: "9px 14px", borderRadius: 2 }}>
              <div style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)", letterSpacing: ".18em",
                textTransform: "uppercase", marginBottom: 5 }}>{label}</div>
              <div style={{ fontFamily: "var(--ft)", fontSize: 15, fontWeight: 700, color,
                textShadow: `0 0 10px ${color}44` }}>{val}</div>
            </div>
          ))}
        </div>

        {/* Description */}
        {site.description && (
          <div style={{ marginBottom: 24, padding: "16px 18px", border: "1px solid var(--pb)",
            background: "rgba(0,223,196,.02)", borderRadius: 2 }}>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em",
              textTransform: "uppercase", marginBottom: 9 }}>FIELD NOTES</div>
            <p style={{ fontFamily: "var(--fb)", fontSize: 13, lineHeight: 1.72, color: "var(--text)" }}>
              {site.description}
            </p>
          </div>
        )}

        {/* Access Intel */}
        {(site.entry_intel || site.best_time) && (
          <div style={{ marginBottom: 24, padding: "16px 18px", border: "1px solid var(--pb)",
            background: "rgba(0,223,196,.02)", borderRadius: 2 }}>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em",
              textTransform: "uppercase", marginBottom: 9 }}>ACCESS INTELLIGENCE</div>
            {site.entry_intel && (
              <div style={{ display: "flex", gap: 10, marginBottom: 7 }}>
                <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", minWidth: 80,
                  letterSpacing: ".1em", textTransform: "uppercase" }}>ENTRY →</span>
                <span style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)", lineHeight: 1.4 }}>{site.entry_intel}</span>
              </div>
            )}
            {site.best_time && (
              <div style={{ display: "flex", gap: 10, marginBottom: 7 }}>
                <span style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", minWidth: 80,
                  letterSpacing: ".1em", textTransform: "uppercase" }}>BEST TIME →</span>
                <span style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)", lineHeight: 1.4 }}>{site.best_time}</span>
              </div>
            )}
          </div>
        )}

        {/* Field Reports */}
        {approvedReports.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".3em",
              textTransform: "uppercase", marginBottom: 10 }}>FIELD REPORTS ({approvedReports.length})</div>
            {approvedReports.map(r => (
              <div key={r.id} style={{ background: "rgba(0,223,196,.025)", border: "1px solid rgba(0,223,196,.07)",
                padding: "9px 12px", borderRadius: 2, marginBottom: 8 }}>
                <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--cyan)", marginBottom: 4 }}>
                  {r.author} <span style={{ color: "var(--td)" }}>• {new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                <div style={{ fontFamily: "var(--fb)", fontSize: 12, color: "var(--text)", lineHeight: 1.5 }}>{r.content}</div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div style={{ paddingTop: 20, borderTop: "1px solid var(--pb)", display: "flex",
          justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: "var(--fm)", fontSize: 9, color: "var(--td)", letterSpacing: ".15em" }}>
            GHOST·GRID // MUMBAI ABANDONED SITES NETWORK
          </div>
          <div style={{ fontFamily: "var(--fm)", fontSize: 8, color: "var(--td)" }}>
            ⚠ FOR DOCUMENTATION PURPOSES ONLY
          </div>
        </div>
      </div>
    </div>
  );
}
