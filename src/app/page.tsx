import Link from "next/link";
import { CalendarClock, MapPin, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <PageShell className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Estate sales this weekend</h1>
        <p className="max-w-prose text-lg text-muted-foreground">
          Walk through whole homes of furniture, tools, china and collectables. Book a time to go in instead of lining
          up.
        </p>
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

      {/* Map + "This weekend near me" list arrives in Milestone 3 (Discovery). */}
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
