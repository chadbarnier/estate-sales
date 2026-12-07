import { getCurrentUser } from "@/lib/auth";
import { getPublicSaleById } from "@/lib/discovery/queries";
import { buildIcs } from "@/lib/discovery/calendar";
import { saleDays } from "@/lib/discovery/format";
import { siteConfig } from "@/lib/site";

// GET /api/calendar/<saleId>.ics — members only (guests can share, not add to calendar).
// The street is included only if public_sales already reveals it to this user.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = file.replace(/\.ics$/, "");
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to add sales to your calendar.", { status: 401 });
  const sale = await getPublicSaleById(id);
  if (!sale || sale.phase === "ended") return new Response("Not found", { status: 404 });

  const ics = buildIcs({
    id: sale.id!,
    title: sale.title ?? "Sale",
    url: new URL(`/sales/${sale.slug}`, siteConfig().url).toString(),
    suburb: sale.suburb,
    state: sale.state,
    postcode: sale.postcode,
    street: sale.street,
    revealAt: sale.reveal_at,
    days: saleDays(sale).map((d) => ({ date: d.date, opens_at: d.opens_at, closes_at: d.closes_at })),
  });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sale.slug}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
