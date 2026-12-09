import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { ActionButtonForm } from "@/components/membership/action-form";
import { DefinitionRows, TestModeNotice } from "@/components/membership/parts";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/billing/account";
import { dayText } from "@/lib/billing/format";
import { aud, planPriceText } from "@/lib/billing/plans";
import { getBillingProvider } from "@/lib/billing/provider";
import { getSettings } from "@/lib/settings";
import { switchToYearly } from "@/app/membership/actions";

export const metadata: Metadata = { title: "Switch to yearly", robots: { index: false } };

/** Monthly → yearly with Stripe's proration (decision 64, wireframe 6b). The provider previews the sum. */
export default async function SwitchPage() {
  const user = await requireUser("/me/membership/switch");
  const [{ state }, settings] = await Promise.all([getMembership(user.id), getSettings()]);
  if ((state.kind !== "active" && state.kind !== "trialing") || state.sub.plan !== "monthly") redirect("/me");
  const preview = await (await getBillingProvider()).previewSwitchToYearly(state.sub.subscriptionId);
  if (!preview) redirect("/me");
  const prices = settings.billing;
  const tz = settings.launchTimezone;
  const windowDays = prices.annualRefundWindowDays;

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      {state.sub.provider === "fake" && <TestModeNotice />}
      <PageTitle>Switch to yearly</PageTitle>
      <DefinitionRows
        rows={[
          ["Now", `Monthly, ${planPriceText("monthly", prices)}`],
          ["After switching", `Yearly, ${planPriceText("annual", prices)}`],
          ...(preview.duringTrial
            ? ([["You pay today", aud(0)]] as [string, string][])
            : ([
                [
                  `Credit for ${preview.unusedDays} unused ${preview.unusedDays === 1 ? "day" : "days"}`,
                  `−${aud(preview.creditCents)}`,
                ],
                [
                  "You pay today",
                  <strong key="due" data-testid="due-today">
                    {aud(preview.dueTodayCents)}
                  </strong>,
                ],
              ] as [string, React.ReactNode][])),
        ]}
      />
      <p>
        {preview.duringTrial
          ? `Your free trial carries on. Your first yearly payment of ${aud(prices.annualCents)} is on ${dayText(preview.renewsOn, tz)}.`
          : `Your year starts today and renews on ${dayText(preview.renewsOn, tz)}. You can have this payment refunded in full within ${windowDays} days if you change your mind.`}
      </p>
      <ActionButtonForm action={switchToYearly} pendingText="Switching…" testId="confirm-switch">
        {preview.duringTrial ? "Switch to yearly" : `Switch and pay ${aud(preview.dueTodayCents)}`}
      </ActionButtonForm>
      <Button asChild variant="outline">
        <Link href="/me">Keep monthly</Link>
      </Button>
    </PageShell>
  );
}
