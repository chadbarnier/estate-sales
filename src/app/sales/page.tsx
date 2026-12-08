import type { Metadata } from "next";
import Link from "next/link";
import { List, Map as MapIcon } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { FiltersForm } from "@/components/discovery/filters-form";
import { SaleCard } from "@/components/discovery/sale-card";
import { SalesMap, type MapPin } from "@/components/discovery/sales-map";
import { getCurrentUser } from "@/lib/auth";
import { filtersHref, parseFilters } from "@/lib/discovery/filters";
import { coverImages, savedSaleIds, searchSales } from "@/lib/discovery/queries";
import { memberTier, searchItems } from "@/lib/discovery/catalogue";
import { Upsell } from "@/components/membership/parts";
import { redirect } from "next/navigation";
import { shouldShowFoundingOffer } from "@/lib/billing/account";
import { itemPrice } from "@/lib/discovery/catalogue-window";
import type { PublicSale } from "@/lib/discovery/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Browse sales",
  description: "Estate, downsizing and moving sales near you, on a map and in a list.",
};

function mapPins(sales: PublicSale[]): MapPin[] {
  return sales.flatMap((s) => {
    const exact = s.lat != null && s.lng != null;
    const lat = exact ? s.lat : s.fuzzed_lat;
    const lng = exact ? s.lng : s.fuzzed_lng;
    if (lat == null || lng == null) return [];
    return [{ id: s.id!, slug: s.slug!, title: s.title ?? "", suburb: s.suburb ?? "", lat, lng, exact }];
  });
}

export default async function SalesPage({ searchParams }: PageProps<"/sales">) {
  const filters = parseFilters(await searchParams);
  const user = await getCurrentUser();
  if (user && (await shouldShowFoundingOffer(user))) redirect("/membership/founding?next=/sales");
  const signedIn = Boolean(user);
  const [{ sales, placeNotFound, origin }, saved] = await Promise.all([
    searchSales(filters),
    savedSaleIds(user?.id ?? null),
  ]);
  const tier = signedIn ? await memberTier() : "guest";
  const wantsItems = Boolean(filters.q) || filters.categories.length > 0;
  const [images, itemHits] = await Promise.all([
    coverImages(sales, signedIn),
    tier === "paid" && wantsItems
      ? searchItems({ q: filters.q, categories: filters.categories, origin, radius: filters.radius })
      : Promise.resolve([]),
  ]);
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const showMap = filters.view === "map";
  const here = filtersHref(filters);

  return (
    <PageShell className="flex max-w-7xl flex-col gap-4">
      <PageTitle>Browse sales</PageTitle>
      <FiltersForm filters={filters} signedIn={signedIn} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-muted-foreground" data-testid="result-count">
          {sales.length === 1 ? "1 sale" : `${sales.length} sales`}
          {filters.q && <> for “{filters.q}”</>}
          {origin && filters.radius && <> within {filters.radius} km</>}
        </p>
        {/* List/map toggle on phones; desktop shows both side by side. */}
        <nav aria-label="View" className="flex gap-2 md:hidden">
          <Button asChild variant={showMap ? "outline" : "secondary"} size="sm">
            <Link href={filtersHref({ ...filters, view: "list" })} aria-current={showMap ? undefined : "page"}>
              <List aria-hidden />
              List
            </Link>
          </Button>
          <Button asChild variant={showMap ? "secondary" : "outline"} size="sm">
            <Link href={filtersHref({ ...filters, view: "map" })} aria-current={showMap ? "page" : undefined}>
              <MapIcon aria-hidden />
              Map
            </Link>
          </Button>
        </nav>
      </div>
      {itemHits.length > 0 && (
        <section aria-labelledby="items-heading" className="flex flex-col gap-2">
          <h2 id="items-heading" className="font-semibold">
            Standout items
          </h2>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2" data-testid="item-results">
            {itemHits.map((item) => (
              <li key={item.id} className="w-40 shrink-0 snap-start">
                <Link
                  href={`/sales/${item.saleSlug}/items/${item.id}`}
                  className="flex flex-col gap-1 rounded-lg border p-2 hover:bg-accent"
                >
                  {item.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                    <img src={item.thumbUrl} alt="" className="aspect-square w-full rounded-md object-cover" />
                  ) : (
                    <span className="aspect-square w-full rounded-md bg-muted" />
                  )}
                  <span className="font-medium">{item.title}</span>
                  <span className="text-muted-foreground">{itemPrice(item)}</span>
                  <span className="truncate text-sm text-muted-foreground">{item.saleTitle}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tier === "free" && wantsItems && (
        <Upsell testId="item-search-upsell">Members can also search standout items across every sale.</Upsell>
      )}
      {placeNotFound && (
        <p className="rounded-lg border p-3">
          We couldn&apos;t find “{filters.near}”, so distance isn&apos;t applied. Try a suburb name or postcode.
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Sales" className={cn(showMap && "hidden md:block")}>
          {sales.length === 0 ? (
            <div className="flex flex-col gap-2 rounded-xl border p-6">
              <h2 className="font-semibold">No sales match</h2>
              <p className="text-muted-foreground">
                Try fewer filters or a wider distance. New sales are added every week.
              </p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {sales.map((s) => (
                <li key={s.id}>
                  <SaleCard
                    sale={s}
                    imageUrl={images.get(s.id!) ?? null}
                    distanceKm={s.distance_km}
                    saved={saved.has(s.id!)}
                    signedIn={signedIn}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Map" className={cn("md:sticky md:top-20 md:self-start", !showMap && "hidden md:block")}>
          {!signedIn ? (
            <div className="flex flex-col gap-3 rounded-xl border bg-card p-6" data-testid="map-signin">
              <h2 className="text-lg font-semibold">See sales on the map</h2>
              <p className="text-muted-foreground">
                To keep families safe, the map is for members. It&apos;s free to join, and addresses appear shortly
                before each sale opens.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link href={`/signup?next=${encodeURIComponent(here)}`}>Create a free account</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/login?next=${encodeURIComponent(here)}`}>Sign in</Link>
                </Button>
              </div>
            </div>
          ) : mapsKey ? (
            <SalesMap pins={mapPins(sales)} mapsKey={mapsKey} />
          ) : (
            <p className="rounded-xl border p-6 text-muted-foreground" data-testid="map-unavailable">
              The map isn&apos;t available right now. Every sale is in the list.
            </p>
          )}
        </section>
      </div>
    </PageShell>
  );
}
