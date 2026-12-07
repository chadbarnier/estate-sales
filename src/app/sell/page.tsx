import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, HeartHandshake, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "List your sale free",
  description: "Run an estate sale of your family's things. Listing is free, and a real person can help you set it up.",
};

export default async function SellPage() {
  const user = await getCurrentUser();
  const start = user ? "/seller" : "/signup?next=%2Fseller%2Fonboarding";

  return (
    <PageShell className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-4">
        <PageTitle>List your sale free</PageTitle>
        <p className="text-lg">
          If you&apos;re clearing a family home, we can help you run a sale of your family&apos;s things. Listing is
          free, and a real person can help you set it up.
        </p>
        <Button asChild size="lg" className="self-start">
          <Link href={start}>{user ? "Go to your sale" : "Get started"}</Link>
        </Button>
      </section>
      <ul className="grid gap-4 md:grid-cols-3">
        <li className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <HeartHandshake aria-hidden className="size-6 text-primary" />
          <h2 className="font-semibold">Help when you want it</h2>
          <p className="text-muted-foreground">We can call to help with the description, prices and dates.</p>
        </li>
        <li className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <CalendarClock aria-hidden className="size-6 text-primary" />
          <h2 className="font-semibold">No crowd at the door</h2>
          <p className="text-muted-foreground">Buyers book a time to come in, so the house never gets too busy.</p>
        </li>
        <li className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <ShieldCheck aria-hidden className="size-6 text-primary" />
          <h2 className="font-semibold">Your address stays private</h2>
          <p className="text-muted-foreground">
            Only signed-in members see it, and only shortly before the sale opens.
          </p>
        </li>
      </ul>
    </PageShell>
  );
}
