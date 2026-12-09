import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { DefinitionRows, TestModeNotice } from "@/components/membership/parts";
import { TestCheckoutForm } from "@/components/membership/test-checkout-form";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { dayText } from "@/lib/billing/format";
import { aud, isPlan, planName, planPriceText } from "@/lib/billing/plans";
import { fakeStripe } from "@/lib/billing/provider";
import { getSettings } from "@/lib/settings";
import { cancelTestCheckout } from "../../actions";

export const metadata: Metadata = { title: "Checkout (test)" };

/** Stands in for Stripe Checkout while there's no Stripe account (wireframe 2). */
export default async function TestCheckoutPage({ params }: PageProps<"/billing/test/checkout/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/billing/test/checkout/${id}`);
  const session = await (await fakeStripe()).getCheckoutSession(id);
  if (!session || session.client_reference_id !== user.id) notFound();

  const settings = await getSettings();
  const prices = settings.billing;
  const meta = session.metadata as Record<string, string>;
  const plan = isPlan(meta.plan) ? meta.plan : "annual";
  const trialEndSec = (session.subscription_data as { trial_end: number | null }).trial_end;
  const trialEnd = trialEndSec ? new Date(trialEndSec * 1000) : null;
  const tz = settings.launchTimezone;
  const period = plan === "annual" ? "year" : "month";

  if (session.status !== "open") {
    return (
      <PageShell className="flex max-w-xl flex-col gap-4">
        <TestModeNotice />
        <PageTitle>This checkout has finished</PageTitle>
        <Button asChild variant="outline">
          <Link href="/me">Your account</Link>
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <TestModeNotice />
      <PageTitle>{trialEnd ? "Start your free trial" : "Join"}</PageTitle>
      <DefinitionRows
        rows={[
          ["Plan", planName(plan)],
          ["Today", aud(trialEnd ? 0 : plan === "annual" ? prices.annualCents : prices.monthlyCents)],
          ...(trialEnd
            ? ([[`From ${dayText(trialEnd, tz, { weekday: false })}`, planPriceText(plan, prices)]] as [
                string,
                string,
              ][])
            : []),
        ]}
      />
      <p className="text-sm text-muted-foreground">
        Renews automatically each {period}.{" "}
        {trialEnd
          ? `Cancel any time before ${dayText(trialEnd, tz, { year: false })} and you won't be charged.`
          : "Cancel any time in Your account."}{" "}
        {meta.promo_code_id ? "Your code's free months replace the free trial." : ""}
      </p>
      <TestCheckoutForm
        sessionId={id}
        cta={trialEnd ? "Start free trial" : `Pay ${aud(plan === "annual" ? prices.annualCents : prices.monthlyCents)}`}
      />
      <p className="text-sm text-muted-foreground">
        By starting, you agree to the{" "}
        <Link href="/refunds" className="underline underline-offset-4">
          refund policy
        </Link>
        .
      </p>
      <form action={cancelTestCheckout}>
        <input type="hidden" name="session" value={id} />
        <Button type="submit" variant="ghost">
          Back to membership
        </Button>
      </form>
    </PageShell>
  );
}
