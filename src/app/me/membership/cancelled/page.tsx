import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { ActionButtonForm } from "@/components/membership/action-form";
import { TestModeNotice } from "@/components/membership/parts";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/billing/account";
import { dayText } from "@/lib/billing/format";
import { inAnnualRefundWindow } from "@/lib/billing/state";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { keepMembership } from "@/app/membership/actions";

export const metadata: Metadata = { title: "Membership cancelled", robots: { index: false } };

/** After cancelling (wireframe 7). "Keep my membership" undoes it with one tap. */
export default async function CancelledPage() {
  const user = await requireUser("/me/membership/cancelled");
  const [{ state }, settings] = await Promise.all([getMembership(user.id), getSettings()]);
  if (state.kind !== "cancelling") redirect("/me");

  const { data: lastPaid } = await (
    await createClient()
  )
    .from("billing_payments")
    .select("paid_at, plan")
    .eq("user_id", user.id)
    .eq("status", "paid")
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const windowDays = settings.billing.annualRefundWindowDays;
  const refundable =
    lastPaid?.plan === "annual" &&
    inAnnualRefundWindow(lastPaid.paid_at ? new Date(lastPaid.paid_at) : null, windowDays);
  const support = settings.supportContact;

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      {state.sub.provider === "fake" && <TestModeNotice />}
      <div className="flex flex-col gap-2">
        <PageTitle>Your membership is cancelled</PageTitle>
        <p className="text-lg">You won&apos;t be charged again.</p>
      </div>
      <p data-testid="features-until">
        You keep member features until{" "}
        <strong>{dayText(state.sub.currentPeriodEnd, settings.launchTimezone, { year: false })}</strong>. Entry times
        you&apos;ve booked stay booked. We&apos;ve emailed you a confirmation.
      </p>
      {refundable && (
        <div className="rounded-xl border p-4">
          <p className="font-medium">Paid for a year in the last {windowDays} days?</p>
          <p>
            You can have that payment refunded in full.{" "}
            {support.email ? (
              <a href={`mailto:${support.email}?subject=Refund%20request`} className="underline underline-offset-4">
                Ask for a refund
              </a>
            ) : (
              <Link href="/refunds" className="underline underline-offset-4">
                How to ask for a refund
              </Link>
            )}
          </p>
        </div>
      )}
      <ActionButtonForm action={keepMembership} pendingText="Keeping your membership…" testId="keep-membership">
        Keep my membership
      </ActionButtonForm>
      <Button asChild variant="outline">
        <Link href="/me">Back to your account</Link>
      </Button>
    </PageShell>
  );
}
