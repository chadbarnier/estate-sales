import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { MEMBER_FEATURES, TickList } from "@/components/membership/parts";
import { PlanPicker, type PlanOption } from "@/components/membership/plan-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/billing/account";
import { CHECKOUT_ERRORS, type CheckoutError } from "@/lib/billing/checkout";
import { annualPerMonthText, annualSavingCents, aud, gstSuffix, planPriceText } from "@/lib/billing/plans";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { displayDate } from "@/lib/time";

export const metadata: Metadata = {
  title: "Membership",
  description: "Get to the good sales first: see standout items early, book the first hour, and search across sales.",
};

export default async function MembershipPage({ searchParams }: PageProps<"/membership">) {
  const params = await searchParams;
  const [user, settings] = await Promise.all([getCurrentUser(), getSettings()]);
  const prices = settings.billing;
  const membership = user ? await getMembership(user.id) : null;
  const state = membership?.state.kind ?? "none";

  let trialUsed = false;
  if (user) {
    const { data } = await (
      await createClient()
    )
      .from("trial_claims")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    trialUsed = Boolean(data);
  }
  const trialDays = trialUsed || prices.trialDays <= 0 ? null : prices.trialDays;

  const error = typeof params.error === "string" ? params.error : null;
  const errorText =
    error && error in CHECKOUT_ERRORS
      ? CHECKOUT_ERRORS[error as CheckoutError]
      : error
        ? "Please choose a plan."
        : null;
  const initialPlan = params.plan === "monthly" ? "monthly" : "annual";

  const saving = annualSavingCents(prices);
  const options: PlanOption[] = [
    {
      plan: "annual",
      title: "Yearly",
      price: `${planPriceText("annual", prices)} (${annualPerMonthText(prices)})`,
      badge: saving > 0 ? `Save ${aud(saving)}` : undefined,
      priceText: planPriceText("annual", prices),
      period: "year",
    },
    {
      plan: "monthly",
      title: "Monthly",
      price: planPriceText("monthly", prices),
      priceText: planPriceText("monthly", prices),
      period: "month",
    },
  ];

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageTitle>Membership</PageTitle>
        <p className="text-lg text-muted-foreground">Get to the good sales first. Cancel any time.</p>
      </div>

      {errorText && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          {errorText}
        </p>
      )}

      {state === "founding" && membership?.state.kind === "founding" ? (
        <Card data-testid="founding-active">
          <CardContent className="flex flex-col gap-3 pt-6">
            <p className="font-medium">You&apos;re a founding member.</p>
            <p>
              Every member feature is free for everyone until{" "}
              {displayDate(membership.state.until, { weekday: "long", year: true })}. You won&apos;t be asked to pay,
              and nothing renews automatically when it ends.
            </p>
          </CardContent>
        </Card>
      ) : state === "none" || state === "ended" ? (
        <PlanPicker
          options={options}
          initialPlan={initialPlan}
          trialDays={trialDays}
          cta={trialDays ? `Start ${trialDays}-day free trial` : user ? "Join now" : "Join"}
        />
      ) : (
        <Card data-testid="already-member">
          <CardContent className="flex flex-col gap-3 pt-6">
            <p className="font-medium">You&apos;re a member.</p>
            <Button asChild variant="outline">
              <Link href="/me">Your account</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>What members get</CardTitle>
        </CardHeader>
        <CardContent>
          <TickList items={MEMBER_FEATURES} />
        </CardContent>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="faq">
        <h2 id="faq" className="text-xl font-semibold">
          Questions
        </h2>
        <Faq q="Do I need to be a member?">
          No. A free account lets you browse every sale, see photos and addresses, save up to{" "}
          {prices.savedSalesFreeLimit} sales and book entry from the second hour. Membership gets you there first.
        </Faq>
        <Faq q="How does the free trial work?">
          {prices.trialDays > 0
            ? `You get ${prices.trialDays} days free. We ask for a card but don't charge it until the trial ends, and we email you ${prices.trialReminderDays} days before. Cancel before then and you pay nothing. One trial per person.`
            : "There's no free trial at the moment."}
        </Faq>
        <Faq q="How do I cancel?">
          Go to Your account, then Manage membership, then Cancel membership. You keep member features until the end of
          the time you&apos;ve paid for, and any entry times you&apos;ve booked stay booked.
        </Faq>
        <Faq q="Can I get a refund?">
          Yearly payments can be refunded in full within {prices.annualRefundWindowDays} days, including renewals.
          Monthly payments aren&apos;t refunded for part-months.{" "}
          <Link href="/refunds" className="underline underline-offset-4">
            Read the refund policy
          </Link>
          .
        </Faq>
        <Faq q="Can I switch plans?">
          Monthly members can switch to yearly any time; the unused part of the month comes off the price. Yearly plans
          can&apos;t switch to monthly part-way through a year.
        </Faq>
        <Faq q="Do sellers pay?">No. Listing a sale is free. We never take payment for anything sold at a sale.</Faq>
        {gstSuffix(prices) === "" && <p className="text-sm text-muted-foreground">Prices are in Australian dollars.</p>}
      </section>
    </PageShell>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-medium">{q}</h3>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}
