import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { getFamilySale } from "@/lib/seller/data";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Need help?", robots: { index: false } };

const ANSWERS: { q: string; a: string }[] = [
  {
    q: "Someone has no phone or code",
    a: "Their code is their place in the line. Without it, they're welcome to join the walk-ins once booked times finish.",
  },
  {
    q: "Their time has passed",
    a: "Ask them to open their ticket and tap “I'm here”. They'll get the next free time.",
  },
  {
    q: "Someone isn't on the list",
    a: "They can walk in once walk-ins start, or book a free time on their phone now if there's room.",
  },
  {
    q: "Marked absent, but they're here",
    a: "They tap “I'm here” on their ticket, or you find their name and check their code.",
  },
  {
    q: "We're not ready to open",
    a: "On Bookings, tap “Not ready to open?” (from the morning until 30 minutes after opening). We'll tell everyone booked what to do.",
  },
  {
    q: "No signal",
    a: "Keep going. This phone saves every tap and sends them when it's back online.",
  },
];

export default async function EntryHelpPage({ params }: PageProps<"/seller/sales/[id]/entry/help">) {
  const { id } = await params;
  const [, settings] = await Promise.all([getFamilySale(id), getSettings()]);
  const phone = settings.supportContact.phone;
  return (
    <PageShell className="flex max-w-xl flex-col gap-5">
      <Link href={`/seller/sales/${id}/entry`} className="flex min-h-11 items-center gap-1 self-start text-fig">
        <ChevronLeft aria-hidden className="size-5" />
        Bookings
      </Link>
      <PageTitle>Need help?</PageTitle>
      <dl className="flex flex-col gap-4">
        {ANSWERS.map((x) => (
          <div key={x.q} className="flex flex-col gap-1 rounded-xl border bg-card p-4">
            <dt className="font-bold">{x.q}</dt>
            <dd>{x.a}</dd>
          </div>
        ))}
      </dl>
      {phone && (
        <Button asChild variant="outline">
          <a href={`tel:${phone.replace(/\s/g, "")}`}>Call us: {phone}</a>
        </Button>
      )}
    </PageShell>
  );
}
