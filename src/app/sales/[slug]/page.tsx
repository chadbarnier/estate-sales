import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Clock, Lock, MapPin, Navigation } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SaveButton } from "@/components/discovery/save-button";
import { ShareButtons } from "@/components/discovery/share-buttons";
import { SalesMap } from "@/components/discovery/sales-map";
import { getCurrentUser } from "@/lib/auth";
import { siteConfig } from "@/lib/site";
import { blurredCoverUrl, getPublicSale, salePhotos, savedSaleIds } from "@/lib/discovery/queries";
import {
  addressMessage,
  addressState,
  badges,
  dateSpan,
  dayLine,
  phaseLabel,
  saleDays,
  type PublicSale,
} from "@/lib/discovery/format";
import { directionsUrls, googleCalendarUrl, type CalendarSale } from "@/lib/discovery/calendar";
import { ACCESS_FLAGS, CATEGORIES, PAYMENT_METHODS, SALE_TYPES, labelFor } from "@/lib/listing/options";
import { pricingSummary } from "@/lib/listing/pricing";
import { RoomByRoom } from "@/components/discovery/room-by-room";
import { catalogueSummary, memberTier, publicItems, publicRooms } from "@/lib/discovery/catalogue";
import { catalogueNotice } from "@/lib/discovery/catalogue-window";
import { getSettings } from "@/lib/settings";
import { displayDate } from "@/lib/time";
import { PickTime } from "@/components/entry/pick-time";
import { OfferDialog } from "@/components/entry/offer-dialog";
import { LiveBanner } from "@/components/entry/live-banner";
import { liveStatus, myBookings, myWaitlist, publicSlots } from "@/lib/entry/queries";
import { isLive } from "@/lib/entry/format";

type Props = PageProps<"/sales/[slug]">;

function saleUrl(slug: string) {
  return new URL(`/sales/${slug}`, siteConfig().url).toString();
}

// Only fields every visitor may see go into metadata: crawlers and link previews are guests.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sale = await getPublicSale(slug);
  if (!sale) return { title: "Sale not found", robots: { index: false } };
  const when = dateSpan(sale.first_day, sale.last_day);
  const description = `${labelFor(SALE_TYPES, sale.sale_type)} in ${sale.suburb}, ${when}. ${sale.description ?? ""}`
    .slice(0, 200)
    .trim();
  const title = `${sale.title} · ${sale.suburb}`;
  return {
    title,
    description,
    alternates: { canonical: `/sales/${slug}` },
    openGraph: { type: "website", title, description, url: `/sales/${slug}` },
    twitter: { card: "summary_large_image", title, description },
    robots: sale.phase === "ended" ? { index: false } : undefined,
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="grid gap-1 border-b py-2 last:border-b-0 sm:grid-cols-[11rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function jsonLd(sale: PublicSale) {
  // schema.org Event without the street address (spec: never in search engine snippets).
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: sale.title,
    description: sale.description,
    startDate: sale.first_opens_at,
    endDate: sale.last_closes_at,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    isAccessibleForFree: true,
    url: saleUrl(sale.slug!),
    image: [new URL(`/sales/${sale.slug}/opengraph-image`, siteConfig().url).toString()],
    location: {
      "@type": "Place",
      name: sale.suburb,
      address: {
        "@type": "PostalAddress",
        addressLocality: sale.suburb,
        addressRegion: sale.state,
        postalCode: sale.postcode,
        addressCountry: "AU",
      },
    },
  };
}

export default async function SalePage({ params }: Props) {
  const { slug } = await params;
  const sale = await getPublicSale(slug);
  if (!sale) notFound();

  const user = await getCurrentUser();
  const signedIn = Boolean(user);
  const [photos, saved, rooms, items, summary, tier, settings, slots, bookings, lines, live] = await Promise.all([
    signedIn ? salePhotos(sale.id!) : Promise.resolve([]),
    savedSaleIds(user?.id ?? null),
    publicRooms(sale.id!),
    signedIn ? publicItems(sale.id!) : Promise.resolve([]),
    catalogueSummary(sale.id!),
    memberTier(),
    getSettings(),
    sale.booked_entry ? publicSlots(sale.id!) : Promise.resolve([]),
    signedIn ? myBookings() : Promise.resolve([]),
    signedIn ? myWaitlist() : Promise.resolve([]),
    liveStatus(sale.id!),
  ]);
  const myBooking = bookings.find((b) => b.sale_id === sale.id && isLive(b) && b.status !== "tentative") ?? null;
  const myLines = lines.filter((w) => w.sale_id === sale.id);
  const offer = myLines.find((w) => w.status === "offered");
  // With rooms, room photos appear in "Room by room"; the top gallery keeps the cover and any loose photos.
  const roomIds = new Set(rooms.map((r) => r.id));
  const gallery = rooms.length
    ? photos.filter((p) => !p.roomId || !roomIds.has(p.roomId) || p.id === sale.cover_photo_id)
    : photos;
  const notice =
    items.length === 0 && sale.first_opens_at
      ? catalogueNotice({
          tier,
          firstOpensAt: sale.first_opens_at,
          publicHours: settings.cataloguePublicHours,
          paidDays: settings.paidCatalogueMaxDays,
          timezone: sale.timezone,
        })
      : null;
  const pricing = pricingSummary({
    pricing_style: sale.pricing_style,
    offers_welcome: Boolean(sale.offers_welcome),
    price_cap_cents: sale.price_cap_cents,
    bundle_deals: Boolean(sale.bundle_deals),
    last_hour_discount_pct: sale.last_hour_discount_pct ?? 0,
    fill_a_bag_cents: sale.fill_a_bag_cents,
    timezone: sale.timezone,
    days: saleDays(sale).map((d) => ({ date: d.date, closes_at: d.closes_at, discount_pct: d.discount_pct })),
  });
  const tz = sale.timezone;
  const days = saleDays(sale);
  const address = addressState(sale, signedIn);
  const phase = phaseLabel(sale);
  const path = `/sales/${slug}`;
  const url = saleUrl(slug);
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const guestCover = signedIn ? null : blurredCoverUrl(sale);
  const calendar: CalendarSale = {
    id: sale.id!,
    title: sale.title ?? "Sale",
    url,
    suburb: sale.suburb,
    state: sale.state,
    postcode: sale.postcode,
    street: sale.street,
    revealAt: sale.reveal_at,
    days: days.map((d) => ({ date: d.date, opens_at: d.opens_at, closes_at: d.closes_at })),
  };
  const ld = JSON.stringify(jsonLd(sale)).replace(/</g, "\\u003c");
  const firstDay = days[0];

  return (
    <PageShell className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />

      {sale.is_owner && (
        <p className="rounded-lg border bg-accent p-3">
          This is how buyers see your sale.{" "}
          <Link href={`/seller/sales/${sale.id}/edit/basics`} className="font-medium underline underline-offset-4">
            Edit your listing
          </Link>
        </p>
      )}

      {/* Gallery */}
      <section aria-label="Photos">
        {signedIn ? (
          gallery.length > 0 && (
            <ul className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2" data-testid="gallery">
              {gallery.map((p, i) => (
                <li key={p.id} className="w-[85%] shrink-0 snap-start sm:w-[45%] lg:w-[32%]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt={p.alt ?? `Photo ${i + 1} of ${gallery.length}`}
                    width={p.width}
                    height={p.height}
                    loading={i < 2 ? "eager" : "lazy"}
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                  />
                </li>
              ))}
            </ul>
          )
        ) : (
          <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted sm:aspect-[21/9]">
            {guestCover && (
              // A 48 px image blurred on the server; the full photo is never sent to guests.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={guestCover}
                alt=""
                className="size-full scale-110 object-cover blur-lg"
                data-testid="guest-cover"
              />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/40 p-4 text-center">
              <p className="font-medium">
                Sign in to see {sale.photo_count === 1 ? "the photo" : `all ${sale.photo_count} photos`}
              </p>
              <Button asChild>
                <Link href={`/signup?next=${encodeURIComponent(path)}`}>Create a free account</Link>
              </Button>
            </div>
          </div>
        )}
      </section>

      {live && <LiveBanner live={live} tz={tz} />}

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{labelFor(SALE_TYPES, sale.sale_type)}</Badge>
          {phase && <Badge>{phase}</Badge>}
          {badges(sale).map((b) => (
            <Badge key={b} variant={b === "Members' hour" ? "members" : "tint"}>
              {b}
            </Badge>
          ))}
        </div>
        <PageTitle>{sale.title}</PageTitle>
        <p className="flex items-center gap-2 text-lg">
          <MapPin aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          {sale.suburb}, {sale.state} · {dateSpan(sale.first_day, sale.last_day)}
        </p>
        {sale.display_name && <p className="text-muted-foreground">Hosted by {sale.display_name}</p>}
        <div className="flex flex-wrap gap-2">
          <SaveButton
            saleId={sale.id!}
            title={sale.title ?? "sale"}
            saved={saved.has(sale.id!)}
            signedIn={signedIn}
            nextPath={path}
            withLabel
          />
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-8">
          <section aria-labelledby="when-heading" className="flex flex-col gap-3">
            <h2 id="when-heading" className="text-lg font-semibold">
              Dates and hours
            </h2>
            <ul className="flex flex-col gap-2" data-testid="sale-days">
              {days.map((d) => (
                <li key={d.date} className="flex flex-wrap items-baseline gap-x-3">
                  <Clock aria-hidden className="size-4 self-center text-muted-foreground" />
                  <span>{dayLine(d, tz)}</span>
                  {d.discount_pct > 0 && <Badge variant="secondary">{d.discount_pct}% off</Badge>}
                </li>
              ))}
            </ul>
          </section>

          {slots.length > 0 && sale.phase !== "ended" ? (
            <PickTime
              slots={slots}
              tz={tz}
              signedIn={signedIn}
              path={path}
              booking={myBooking && { id: myBooking.id, slot_id: myBooking.slot_id, party_size: myBooking.party_size }}
              waitlist={myLines}
              addressNote={address.kind === "later" ? addressMessage(address, tz) : null}
              walkInsFrom={Object.fromEntries(
                days
                  .map((d) => [
                    slots.find((s) => s.day_date === d.date)?.sale_day_id,
                    d.walk_ins ? d.booked_entry_until : null,
                  ])
                  .filter(([id]) => id),
              )}
            />
          ) : (
            <section aria-labelledby="entry-heading" className="flex flex-col gap-2">
              <h2 id="entry-heading" className="text-lg font-semibold">
                Getting in
              </h2>
              {sale.booked_entry ? (
                <p>
                  This sale uses booked entry times, so there&apos;s no need to line up.
                  {sale.members_hour && firstDay && (
                    <>
                      {" "}
                      The first {sale.first_hour_minutes} minutes on {displayDate(firstDay.date)} are for members.
                    </>
                  )}
                </p>
              ) : (
                <p>Walk in during opening hours.</p>
              )}
              {sale.booked_entry && sale.walk_ins && <p>Walk-ins are welcome once booked entry ends.</p>}
            </section>
          )}
          {offer && <OfferDialog offer={offer} />}

          <section aria-labelledby="about-heading" className="flex flex-col gap-3">
            <h2 id="about-heading" className="text-lg font-semibold">
              About this sale
            </h2>
            <p className="whitespace-pre-wrap">{sale.description}</p>
            {(sale.highlights?.length ?? 0) > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Highlights">
                {sale.highlights!.map((h) => (
                  <li key={h}>
                    <Badge variant="secondary">{h}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted-foreground">
              {(sale.categories ?? []).map((c) => labelFor(CATEGORIES, c)).join(" · ")}
            </p>
          </section>

          {(rooms.length > 0 || summary.length > 0) && (
            <RoomByRoom
              slug={slug}
              rooms={rooms}
              photos={photos}
              items={items}
              summary={summary}
              notice={
                notice && (
                  <>
                    {notice}
                    {tier === "guest" && (
                      <>
                        {" "}
                        <Link
                          href={`/signup?next=${encodeURIComponent(path)}`}
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          Create a free account
                        </Link>
                      </>
                    )}
                    {tier === "free" && (
                      <>
                        {" "}
                        <Link
                          href="/membership"
                          className="font-medium text-primary underline underline-offset-4"
                          data-testid="catalogue-upsell"
                        >
                          About membership
                        </Link>
                      </>
                    )}
                  </>
                )
              }
            />
          )}

          <section aria-labelledby="info-heading" className="flex flex-col gap-2">
            <h2 id="info-heading" className="text-lg font-semibold">
              Buyer information
            </h2>
            <dl>
              <Row label="Payment">
                {(sale.payment_methods ?? []).map((p) => labelFor(PAYMENT_METHODS, p)).join(", ")}
              </Row>
              <Row label="Pricing">{pricing.join(" ")}</Row>
              <Row label="Access">{(sale.access_flags ?? []).map((a) => labelFor(ACCESS_FLAGS, a)).join(", ")}</Row>
              <Row label="Trailer">{sale.trailer_needed ? "Bring a trailer for large items" : null}</Row>
              <Row label="House rules">{sale.house_rules}</Row>
              <Row label="Wet weather">{sale.wet_weather}</Row>
              <Row label="Parking">{sale.parking_notes}</Row>
              <Row label="Access notes">{sale.access_notes}</Row>
              <Row label="Large items">{sale.large_item_pickup}</Row>
            </dl>
            {!signedIn && (
              <p className="text-muted-foreground">
                Members also see house rules, parking and pickup details.{" "}
                <Link
                  href={`/login?next=${encodeURIComponent(path)}`}
                  className="font-medium text-primary underline underline-offset-4"
                >
                  Sign in
                </Link>
              </p>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-8">
          <section
            aria-labelledby="where-heading"
            className="flex flex-col gap-3 rounded-xl border p-4"
            data-testid="where"
          >
            <h2 id="where-heading" className="text-lg font-semibold">
              Where
            </h2>
            {address.kind === "shown" ? (
              <>
                <p className="text-lg font-medium" data-testid="street-address">
                  {sale.street}, {sale.suburb} {sale.state} {sale.postcode}
                </p>
                {sale.lat != null && sale.lng != null && (
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                      <a href={directionsUrls(sale.lat, sale.lng).google} target="_blank" rel="noopener noreferrer">
                        <Navigation aria-hidden />
                        Google Maps
                      </a>
                    </Button>
                    <Button asChild variant="outline">
                      <a href={directionsUrls(sale.lat, sale.lng).apple} target="_blank" rel="noopener noreferrer">
                        <Navigation aria-hidden />
                        Apple Maps
                      </a>
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p>
                  {sale.suburb}, {sale.state} {sale.postcode}
                </p>
                <p className="flex items-start gap-2 text-muted-foreground" data-testid="address-notice">
                  <Lock aria-hidden className="mt-1 size-4 shrink-0" />
                  {addressMessage(address, tz)}
                </p>
                {address.kind === "guest" && (
                  <Button asChild>
                    <Link href={`/login?next=${encodeURIComponent(path)}`}>Sign in</Link>
                  </Button>
                )}
              </>
            )}
            {signedIn && mapsKey && (sale.lat ?? sale.fuzzed_lat) != null && (
              <SalesMap
                mapsKey={mapsKey}
                pins={[
                  {
                    id: sale.id!,
                    slug: sale.slug!,
                    title: sale.title ?? "",
                    suburb: sale.suburb ?? "",
                    lat: (sale.lat ?? sale.fuzzed_lat)!,
                    lng: (sale.lng ?? sale.fuzzed_lng)!,
                    exact: sale.lat != null,
                  },
                ]}
              />
            )}
          </section>

          {signedIn && sale.phase !== "ended" && (
            <section aria-labelledby="calendar-heading" className="flex flex-col gap-3">
              <h2 id="calendar-heading" className="text-lg font-semibold">
                Add to calendar
              </h2>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <a href={`/api/calendar/${sale.id}.ics`} download>
                    <CalendarPlus aria-hidden />
                    Calendar file (.ics)
                  </a>
                </Button>
                {days.map((d) => (
                  <Button key={d.date} asChild variant="outline">
                    <a href={googleCalendarUrl(calendar, d)} target="_blank" rel="noopener noreferrer">
                      Google Calendar{days.length > 1 ? `: ${displayDate(d.date, { weekday: "short" })}` : ""}
                    </a>
                  </Button>
                ))}
              </div>
              {address.kind === "later" && (
                <p className="text-muted-foreground">
                  The address isn&apos;t in the calendar yet. Add the sale again once the address appears above.
                </p>
              )}
            </section>
          )}

          <ShareButtons url={url} title={sale.title ?? "Estate sale"} />
        </aside>
      </div>
    </PageShell>
  );
}
