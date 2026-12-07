import { ImageResponse } from "next/og";
import { createAdminClient } from "@/lib/supabase/admin";
import { blurredCover } from "@/lib/photos/cover";
import { dateSpan } from "@/lib/discovery/format";
import { siteConfig } from "@/lib/site";

export const alt = "Estate sale";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Link previews are seen by anyone, so this uses only what guests may see: title, suburb, dates,
// and the server-blurred cover. Read through public_sales with no user, i.e. as a guest.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const site = siteConfig();
  const { data: sale } = /^[a-z0-9-]{1,80}$/.test(slug)
    ? await createAdminClient()
        .from("public_sales")
        .select("id, title, suburb, state, first_day, last_day")
        .eq("slug", slug)
        .maybeSingle()
    : { data: null };
  const cover = sale ? await blurredCover(sale.id!) : null;
  const background = cover ? `data:image/jpeg;base64,${cover.toString("base64")}` : null;

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#2f5d4c" }}>
      {background && (
         
        <img
          src={background}
          alt=""
          width={1200}
          height={630}
          style={{ position: "absolute", objectFit: "cover", filter: "blur(24px)", transform: "scale(1.1)" }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: 64,
          background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.15))",
          color: "white",
        }}
      >
        <div style={{ fontSize: 30, opacity: 0.9 }}>{site.name}</div>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, marginTop: 12 }}>
          {sale?.title ?? "Estate sale"}
        </div>
        {sale && (
          <div style={{ fontSize: 36, marginTop: 20 }}>
            {`${sale.suburb}, ${sale.state} · ${dateSpan(sale.first_day, sale.last_day)}`}
          </div>
        )}
        <div style={{ fontSize: 28, marginTop: 20, opacity: 0.9 }}>Book a free entry time</div>
      </div>
    </div>,
    { ...size, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
