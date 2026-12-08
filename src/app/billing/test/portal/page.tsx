import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { ActionButtonForm } from "@/components/membership/action-form";
import { PendingButton } from "@/components/membership/pending-button";
import { DefinitionRows, TestModeNotice } from "@/components/membership/parts";
import { TestCardForm } from "@/components/membership/test-card-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/billing/account";
import { cardText, dayText } from "@/lib/billing/format";
import { aud, planName, planPrice } from "@/lib/billing/plans";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { cancelMembership, keepMembership } from "@/app/membership/actions";
import { runTestTool, type TestTool } from "../actions";

export const metadata: Metadata = { title: "Manage membership (test)" };

const DONE: Record<TestTool | "card", string> = {
  end_trial: "The trial has ended and the first payment was taken.",
  renew: "The period ended: the membership renewed, or ended if it was cancelled.",
  payment_fails: "The next payment failed. The membership is in its grace period.",
  retries_run_out: "Payment retries ran out. The membership has ended.",
  trial_will_end: "Sent the trial-ending event (as Stripe does 3 days before).",
  upcoming_renewal: "Sent the upcoming-renewal event.",
  refund_last: "The last payment was refunded and the membership ended.",
  card: "Card updated.",
};

const TOOLS: [TestTool, string][] = [
  ["end_trial", "End trial now"],
  ["trial_will_end", "Trial ending soon"],
  ["renew", "Renew now"],
  ["upcoming_renewal", "Renewal reminder"],
  ["payment_fails", "Payment fails"],
  ["retries_run_out", "Retries run out"],
  ["refund_last", "Refund last payment"],
];

/** Stands in for the Stripe Customer Portal while there's no Stripe account (wireframe 6). */
export default async function TestPortalPage({ searchParams }: PageProps<"/billing/test/portal">) {
  const user = await requireUser("/billing/test/portal");
  const params = await searchParams;
  const [{ state }, settings] = await Promise.all([getMembership(user.id), getSettings()]);
  const tz = settings.launchTimezone;
  const prices = settings.billing;
  const day = (d: Date | null) => dayText(d, tz, { year: false, weekday: false });

  const done =
    typeof params.done === "string" ? DONE[params.done as TestTool] : params.updated === "card" ? DONE.card : null;
  const error = typeof params.error === "string" ? params.error : null;

  if (state.kind === "none" || state.kind === "founding") {
    return (
      <PageShell className="flex max-w-xl flex-col gap-4">
        <TestModeNotice />
        <PageTitle>Manage membership</PageTitle>
        <p>There&apos;s no membership on this account.</p>
        <Button asChild variant="outline">
          <Link href="/me">Your account</Link>
        </Button>
      </PageShell>
    );
  }
  const sub = state.sub;

  const { data: receipts } = await (
    await createClient()
  )
    .from("billing_payments")
    .select("id, amount_cents, refunded_cents, paid_at, status, reason")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(12);

  const status =
    state.kind === "trialing"
      ? `Free trial until ${day(sub.trialEnd)}`
      : state.kind === "cancelling"
        ? `Cancelled, member features until ${day(sub.currentPeriodEnd)}`
        : state.kind === "past_due"
          ? `Payment due, member features until ${day(sub.graceUntil)}`
          : state.kind === "ended"
            ? "Ended"
            : "Active";
  const nextPayment =
    (state.kind === "trialing" || state.kind === "active") && sub.plan
      ? `${aud(planPrice(sub.plan, prices))} on ${dayText(state.kind === "trialing" ? sub.trialEnd : sub.currentPeriodEnd, tz, { weekday: false })}`
      : "None";
  const confirmCancel =
    params.flow === "cancel" && (state.kind === "trialing" || state.kind === "active" || state.kind === "past_due");

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <TestModeNotice />
      <div className="flex items-center justify-between gap-4">
        <PageTitle>Manage membership</PageTitle>
        <Button asChild variant="ghost" size="sm">
          <Link href="/me">Your account</Link>
        </Button>
      </div>

      {done && (
        <p role="status" className="rounded-lg border bg-muted/50 p-3" data-testid="tool-done">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-3">
          {error}
        </p>
      )}

      {confirmCancel && (
        <div className="flex flex-col gap-3 rounded-xl border-2 border-primary p-4" data-testid="confirm-cancel">
          <p className="font-semibold">Cancel your membership?</p>
          <p>
            You won&apos;t be charged again, and you keep member features until{" "}
            {day(
              state.kind === "trialing"
                ? sub.trialEnd
                : state.kind === "past_due"
                  ? sub.graceUntil
                  : sub.currentPeriodEnd,
            )}
            .
          </p>
          <ActionButtonForm
            action={cancelMembership}
            variant="destructive"
            pendingText="Cancelling…"
            testId="cancel-membership"
          >
            Cancel membership
          </ActionButtonForm>
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          <DefinitionRows
            rows={[
              ["Plan", planName(sub.plan)],
              [
                "Status",
                <span key="s" data-testid="portal-status">
                  {status}
                </span>,
              ],
              ["Next payment", nextPayment],
              ["Card", cardText(sub.cardBrand, sub.cardLast4)],
            ]}
          />
        </CardContent>
      </Card>

      {state.kind !== "ended" && (
        <section className="flex flex-col gap-4">
          {(state.kind === "trialing" || state.kind === "active") && sub.plan === "monthly" && (
            <Button asChild variant="outline">
              <Link href="/me/membership/switch" data-testid="switch-yearly">
                Switch to yearly
              </Link>
            </Button>
          )}
          <TestCardForm />
          {state.kind === "cancelling" ? (
            <ActionButtonForm action={keepMembership} testId="keep-membership">
              Keep my membership
            </ActionButtonForm>
          ) : (
            !confirmCancel && (
              <ActionButtonForm
                action={cancelMembership}
                variant="outline"
                pendingText="Cancelling…"
                testId="cancel-membership"
              >
                Cancel membership
              </ActionButtonForm>
            )
          )}
          <p className="text-sm text-muted-foreground">
            Cancelling stops future payments. You keep member features until the end of the time you&apos;ve paid for
            (or the trial). Yearly plans can&apos;t switch to monthly part-way through a year.
          </p>
        </section>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Receipts</CardTitle>
        </CardHeader>
        <CardContent>
          {receipts && receipts.length > 0 ? (
            <ul className="flex flex-col gap-2" data-testid="receipts">
              {receipts.map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-x-4">
                  <span>{r.paid_at ? dayText(new Date(r.paid_at), tz, { weekday: false }) : "Not paid"}</span>
                  <span>
                    {aud(r.amount_cents)}
                    {r.status === "failed" ? " (failed)" : ""}
                    {r.refunded_cents > 0 ? ` (${aud(r.refunded_cents)} refunded)` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No payments yet.</p>
          )}
          {!prices.gstRegistered && <p className="mt-3 text-sm text-muted-foreground">Receipts, not tax invoices.</p>}
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3 rounded-xl border border-dashed p-4" aria-labelledby="tools">
        <h2 id="tools" className="font-semibold">
          Test tools
        </h2>
        <p className="text-sm text-muted-foreground">Make Stripe&apos;s later events happen now.</p>
        <div className="flex flex-wrap gap-2">
          {TOOLS.map(([tool, label]) => (
            <form key={tool} action={runTestTool}>
              <input type="hidden" name="tool" value={tool} />
              <PendingButton variant="outline" size="sm" data-testid={`tool-${tool}`}>
                {label}
              </PendingButton>
            </form>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
