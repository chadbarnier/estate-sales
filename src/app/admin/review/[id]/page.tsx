import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { ReviewForm } from "@/components/admin/review-form";
import { createClient } from "@/lib/supabase/server";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { getSettings, insideBbox } from "@/lib/settings";
import { STATUS_LABELS } from "@/lib/seller/data";
import {
  ACCESS_FLAGS,
  CATEGORIES,
  CONTACT_PREFERENCES,
  PAYMENT_METHODS,
  SALE_TYPES,
  labelFor,
} from "@/lib/listing/options";
import { displayDate, displayDateTime, displayTime } from "@/lib/time";
import { pricingSummary } from "@/lib/listing/pricing";
import { notForSaleSentence } from "@/lib/walkthrough/rooms";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap">{children || "—"}</dd>
    </div>
  );
}

export default async function ReviewSalePage({ params }: PageProps<"/admin/review/[id]">) {
  await requireAdmin(); // checked here too: photo URLs are signed with the service role
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [
    { data: sale },
    { data: days },
    { data: photos },
    { data: coords },
    { data: reviews },
    settings,
    { data: rooms },
    { data: items },
  ] = await Promise.all([
    supabase.from("sales").select("*").eq("id", id).maybeSingle(),
    supabase.from("sale_days").select("*").eq("sale_id", id).order("day_date"),
    supabase.from("sale_photos").select("*").eq("sale_id", id).order("sort"),
    supabase.rpc("sale_coordinates", { p_sale_id: id }).maybeSingle(),
    supabase.from("sale_reviews").select("*").eq("sale_id", id).order("created_at", { ascending: false }),
    getSettings(),
    supabase.from("sale_rooms").select("id, name, status").eq("sale_id", id).order("sort"),
    // Only what buyers would see: never the family's private notes.
    supabase.from("items").select("id, room_id, status, title, public_label").eq("sale_id", id),
  ]);
  if (!sale) notFound();

  const urls = await signedPhotoUrls((photos ?? []).map((p) => p.storage_path));
  const inLaunchArea =
    coords?.lat != null && coords.lng != null ? insideBbox(settings.launchBbox, coords.lat, coords.lng) : null;
  const list = (opts: readonly { value: string; label: string }[], v: string[]) =>
    v.map((x) => labelFor(opts, x)).join(", ");

  return (
    <PageShell className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PageTitle>{sale.title}</PageTitle>
          <Badge variant="secondary">{STATUS_LABELS[sale.status]}</Badge>
        </div>
        {sale.submitted_at && <p className="text-muted-foreground">Sent {displayDateTime(sale.submitted_at)}</p>}
      </div>

      <section aria-labelledby="photos-h" className="flex flex-col gap-2">
        <h2 id="photos-h" className="text-lg font-semibold">
          Photos ({photos?.length ?? 0})
        </h2>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {photos?.map((p, i) => (
            <li key={p.id}>
              <a href={urls.get(p.storage_path)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, admin only */}
                <img
                  src={urls.get(p.storage_path)}
                  alt={p.alt_text || `Photo ${i + 1}`}
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-md object-cover"
                />
              </a>
              {p.id === sale.cover_photo_id && <span className="text-sm text-muted-foreground">Cover</span>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="details-h">
        <h2 id="details-h" className="text-lg font-semibold">
          Details
        </h2>
        <dl>
          <Row label="Kind of sale">{labelFor(SALE_TYPES, sale.sale_type)}</Row>
          <Row label="Description">{sale.description}</Row>
          <Row label="Highlights">{sale.highlights.join(" · ")}</Row>
          <Row label="Categories">{list(CATEGORIES, sale.categories)}</Row>
          <Row label="Display name">{sale.display_name}</Row>
          <Row label="Address">
            {sale.street}, {sale.suburb} {sale.state} {sale.postcode}
            {coords?.lat != null && (
              <>
                {" "}
                (
                <a
                  className="text-primary underline"
                  href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  map
                </a>
                )
              </>
            )}
            {inLaunchArea === false && (
              <Badge variant="secondary" className="ml-2">
                Outside the launch area
              </Badge>
            )}
          </Row>
          <Row label="Address shown">{sale.address_reveal_hours} hours before opening</Row>
          <Row label="Days">
            {days
              ?.map(
                (d) =>
                  `${displayDate(d.day_date)}, ${displayTime(d.opens_at, sale.timezone)}–${displayTime(d.closes_at, sale.timezone)}${d.discount_pct ? ` (${d.discount_pct}% off)` : ""}`,
              )
              .join("\n")}
          </Row>
          <Row label="Payment">{list(PAYMENT_METHODS, sale.payment_methods)}</Row>
          <Row label="Pricing">
            {pricingSummary({
              ...sale,
              days: (days ?? []).map((d) => ({
                date: d.day_date,
                closes_at: d.closes_at,
                discount_pct: d.discount_pct,
              })),
            }).join("\n")}
          </Row>
          <Row label="Rooms">
            {(rooms ?? [])
              .map((r) => {
                const n = (photos ?? []).filter((p) => p.room_id === r.id).length;
                const keep = notForSaleSentence(
                  r.name,
                  (items ?? [])
                    .filter((i) => i.room_id === r.id && i.status === "keep")
                    .map((i) => i.public_label ?? ""),
                );
                return `${r.name}: ${r.status === "nothing_for_sale" ? "nothing for sale" : `${n} photos`}${keep ? `. ${keep}` : ""}`;
              })
              .join("\n")}
          </Row>
          <Row label="Standout items">
            {(items ?? [])
              .filter((i) => i.status === "for_sale" || i.status === "sold")
              .map((i) => i.title)
              .join(", ")}
          </Row>
          <Row label="Parking">{sale.parking_notes}</Row>
          <Row label="Access">
            {[list(ACCESS_FLAGS, sale.access_flags), sale.access_notes].filter(Boolean).join(". ")}
          </Row>
          <Row label="Large items">{sale.large_item_pickup}</Row>
          <Row label="House rules">{sale.house_rules}</Row>
          <Row label="Wet weather">{sale.wet_weather}</Row>
          <Row label="Contact">{labelFor(CONTACT_PREFERENCES, sale.contact_preference)}</Row>
        </dl>
      </section>

      {sale.status === "in_review" ? (
        <ReviewForm saleId={sale.id} />
      ) : (
        <p className="rounded-lg bg-muted p-4">This sale isn&apos;t waiting for review.</p>
      )}

      {reviews && reviews.length > 0 && (
        <section aria-labelledby="history-h">
          <h2 id="history-h" className="text-lg font-semibold">
            History
          </h2>
          <ul className="flex flex-col gap-2">
            {reviews.map((r) => (
              <li key={r.id} className="border-b py-2">
                <span className="font-medium">{r.action.replace("_", " ")}</span> ·{" "}
                <span className="text-muted-foreground">{displayDateTime(r.created_at)}</span>
                {r.message && <p className="whitespace-pre-wrap">{r.message}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
