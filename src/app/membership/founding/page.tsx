import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { PendingButton } from "@/components/membership/pending-button";
import { TickList } from "@/components/membership/parts";
import { requireUser } from "@/lib/auth";
import { planPriceText } from "@/lib/billing/plans";
import { getSettings } from "@/lib/settings";
import { dismissFoundingOffer } from "../actions";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

/** The one-time offer when the founding period has ended (spec). Either button marks it seen. */
export default async function FoundingOfferPage({ searchParams }: PageProps<"/membership/founding">) {
  await requireUser("/membership/founding");
  const settings = await getSettings();
  const { next } = await searchParams;
  const after = typeof next === "string" ? next : "/sales";
  const prices = settings.billing;
  const ended = settings.foundingUntil
    ? new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", day: "numeric", month: "long" }).format(
        new Date(`${settings.foundingUntil}T00:00:00Z`),
      )
    : null;

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <PageTitle>Thank you for being a founding member</PageTitle>
      <p>
        Since you joined, you&apos;ve had every member feature for free.
        {ended ? ` The founding period ended on ${ended}.` : ""}
      </p>
      <p>
        Your account stays free. If you&apos;d like to keep the member features, you can join for{" "}
        {planPriceText("annual", prices)} or {planPriceText("monthly", prices)}. You won&apos;t be charged unless you
        choose a plan.
      </p>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">You keep, for free</h2>
        <TickList
          items={[
            "Browsing sales, photos and addresses",
            "Standout items from 48 hours before",
            `Up to ${prices.savedSalesFreeLimit} saved sales`,
            "Entry times you've already booked",
          ]}
        />
      </section>
      <div className="flex flex-col gap-3 sm:flex-row">
        <form action={dismissFoundingOffer}>
          <input type="hidden" name="next" value="/membership" />
          <PendingButton size="lg" className="w-full">
            See membership
          </PendingButton>
        </form>
        <form action={dismissFoundingOffer}>
          <input type="hidden" name="next" value={after} />
          <PendingButton size="lg" variant="outline" className="w-full" data-testid="founding-not-now">
            Not now
          </PendingButton>
        </form>
      </div>
      <p className="text-sm text-muted-foreground">We&apos;ll only show this once.</p>
    </PageShell>
  );
}
