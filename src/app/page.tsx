import Link from "next/link";
import { CalendarClock, MapPin, Search, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageShell } from "@/components/layout/page-shell";
import { SaleCard } from "@/components/discovery/sale-card";
import { getCurrentUser } from "@/lib/auth";
import { EMPTY_FILTERS } from "@/lib/discovery/filters";
import { coverImages, savedSaleIds, searchSales } from "@/lib/discovery/queries";

export default async function HomePage() {
  const user = await getCurrentUser();
  const signedIn = Boolean(user);
  // "This weekend"; if nothing is on, the next sales coming up.
  let weekend = true;
  let { sales } = await searchSales({ ...EMPTY_FILTERS, when: "weekend" }, { limit: 6 });
  if (sales.length === 0) {
    weekend = false;
    ({ sales } = await searchSales(EMPTY_FILTERS, { limit: 6 }));
  }
  const [images, saved] = await Promise.all([coverImages(sales, signedIn), savedSaleIds(user?.id ?? null)]);

  return (
    <PageShell className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Estate sales this weekend</h1>
        <p className="max-w-prose text-lg text-muted-foreground">
          Walk through whole homes of furniture, tools, china and collectables. Book a time to go in instead of lining
          up.
        </p>
        <form action="/sales" method="get" role="search" aria-label="Search sales" className="flex max-w-xl gap-2">
          <label htmlFor="home-q" className="sr-only">
            Search sales
          </label>
          <Input id="home-q" name="q" type="search" placeholder="Search: teak, Makita, vinyl…" maxLength={100} />
          <Button type="submit" aria-label="Search">
            <Search aria-hidden />
          </Button>
        </form>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/sales">Browse sales</Link>
          </Button>
          {!user && (
            <Button asChild size="lg" variant="outline">
              <Link href="/signup">Create a free account</Link>
            </Button>
          )}
        </div>
      </section>

      <section aria-labelledby="weekend" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="weekend" className="text-xl font-semibold">
            {weekend ? "On this weekend" : "Coming up"}
          </h2>
          <Link
            href={weekend ? "/sales?when=weekend&view=map" : "/sales?view=map"}
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            See them on the map
          </Link>
        </div>
        {sales.length === 0 ? (
          <p className="text-muted-foreground">No sales are listed yet. Check back closer to the weekend.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sales.map((s) => (
              <li key={s.id}>
                <SaleCard
                  sale={s}
                  imageUrl={images.get(s.id!) ?? null}
                  distanceKm={null}
                  saved={saved.has(s.id!)}
                  signedIn={signedIn}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-4">
        <h2 id="how" className="text-xl font-semibold">
          How it works
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          <Feature icon={<MapPin aria-hidden />} title="Find sales near you">
            See what&apos;s on this weekend on a map. Addresses appear close to the sale for everyone&apos;s safety.
          </Feature>
          <Feature icon={<CalendarClock aria-hidden />} title="Book a time to go in">
            Pick a free entry time and skip the queue on the morning.
          </Feature>
          <Feature icon={<Tag aria-hidden />} title="Selling a family home?">
            List your sale for free. We&apos;ll help you set it up.{" "}
            <Link href="/sell" className="font-medium text-primary underline underline-offset-4">
              Find out more
            </Link>
          </Feature>
        </ul>
      </section>
    </PageShell>
  );
}

function Feature({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-5">
      <span className="text-primary [&_svg]:size-6">{icon}</span>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-muted-foreground">{children}</p>
    </li>
  );
}
