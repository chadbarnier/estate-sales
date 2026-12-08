import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { TickList } from "@/components/membership/parts";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/billing/account";
import { dayText } from "@/lib/billing/format";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

/** After checkout. With Stripe the webhook can take a moment, so this page copes with "not yet". */
export default async function WelcomePage() {
  const user = await requireUser("/membership/welcome");
  const [{ state }, settings] = await Promise.all([getMembership(user.id), getSettings()]);
  const tz = settings.launchTimezone;

  if (state.kind === "none" || state.kind === "ended") {
    return (
      <PageShell className="flex max-w-xl flex-col gap-4">
        <PageTitle>Setting up your membership</PageTitle>
        <p>This usually takes a few seconds. Refresh this page in a moment.</p>
        <Button asChild variant="outline">
          <Link href="/membership/welcome">Refresh</Link>
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageTitle>You&apos;re a member</PageTitle>
        {state.kind === "trialing" ? (
          <p className="text-lg" data-testid="welcome-trial">
            Your free trial runs until <strong>{dayText(state.sub.trialEnd, tz, { year: false })}</strong>.
          </p>
        ) : (
          <p className="text-lg">Thank you for joining. Member features are on now.</p>
        )}
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Now open to you</h2>
        <TickList
          items={[
            "Standout items, up to 7 days early",
            "First-hour entry times (when booking opens)",
            "Item search across sales",
            "Unlimited saved sales",
          ]}
        />
      </section>
      <p className="text-muted-foreground">
        Change or cancel any time in{" "}
        <Link href="/me" className="underline underline-offset-4">
          Your account
        </Link>
        .
      </p>
      <Button asChild size="lg">
        <Link href="/sales">Find sales near you</Link>
      </Button>
    </PageShell>
  );
}
