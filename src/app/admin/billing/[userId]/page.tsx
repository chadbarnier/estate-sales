import { notFound } from "next/navigation";
import { RefundForm } from "@/components/admin/refund-form";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { DefinitionRows } from "@/components/membership/parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dayText } from "@/lib/billing/format";
import { aud, planName } from "@/lib/billing/plans";
import { inAnnualRefundWindow } from "@/lib/billing/state";
import { getSettings } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** A member's billing (wireframe 10): plan, status, payments, refunds and the recent webhook events. */
export default async function AdminMemberBillingPage({ params }: PageProps<"/admin/billing/[userId]">) {
  const { userId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound();
  const supabase = await createClient(); // admin RLS
  const [{ data: profile }, { data: subs }, { data: payments }, { data: events }, { data: trial }, settings, auth] =
    await Promise.all([
      supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
      supabase.from("subscriptions").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      supabase.from("billing_payments").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      supabase
        .from("billing_events")
        .select("id, type, event_created_at, error, processed_at")
        .eq("user_id", userId)
        .order("event_created_at", { ascending: false })
        .limit(15),
      supabase.from("trial_claims").select("created_at").eq("user_id", userId).maybeSingle(),
      getSettings(),
      createAdminClient().auth.admin.getUserById(userId),
    ]);
  if (!profile) notFound();
  const tz = settings.launchTimezone;
  const sub = subs?.[0];
  const paid = (payments ?? []).filter((p) => p.status === "paid" && p.amount_cents > p.refunded_cents);
  const last = paid[0];
  const windowDays = settings.billing.annualRefundWindowDays;
  const suggested = last
    ? {
        paymentId: last.id,
        reason:
          last.plan === "annual" && inAnnualRefundWindow(last.paid_at ? new Date(last.paid_at) : null, windowDays)
            ? ("annual_change_of_mind" as const)
            : ("charged_by_mistake" as const),
      }
    : null;
  const day = (iso: string | null) => (iso ? dayText(new Date(iso), tz, { weekday: false }) : "");

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div>
        <PageTitle>{profile.display_name ?? "Member"}</PageTitle>
        <p className="text-muted-foreground">{auth.data.user?.email} · member billing</p>
      </div>
      <Card>
        <CardContent className="pt-6">
          <DefinitionRows
            rows={[
              ["Plan", sub ? planName(sub.plan as "monthly" | "annual" | null) : "None"],
              ["Status", sub ? `${sub.status}${sub.cancel_at_period_end ? " (cancelled at period end)" : ""}` : "Free"],
              ["Provider", sub ? (sub.provider === "fake" ? "Test (fake)" : "Stripe") : "—"],
              ["Period ends", sub ? day(sub.current_period_end) : "—"],
              ...(sub?.grace_until ? ([["Grace until", day(sub.grace_until)]] as [string, string][]) : []),
              ["Last payment", last ? `${aud(last.amount_cents)} on ${day(last.paid_at)}` : "None"],
              ["Trial used", trial ? "Yes" : "No"],
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Refund a payment</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {paid.length ? (
            <RefundForm
              userId={userId}
              suggested={suggested}
              payments={paid.map((p) => ({
                id: p.id,
                leftCents: p.amount_cents - p.refunded_cents,
                label: `${aud(p.amount_cents)} on ${day(p.paid_at)} (${p.reason.replace("_", " ")})${p.refunded_cents ? `, ${aud(p.refunded_cents)} refunded` : ""}`,
              }))}
            />
          ) : (
            <p className="text-muted-foreground">No payments to refund.</p>
          )}
          <p className="text-sm text-muted-foreground">
            Policy: annual within {windowDays} days of a charge · charged by mistake · problem on our side · member has
            died · hardship.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Payments</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-1">
            {(payments ?? []).map((p) => (
              <li key={p.id} className="flex flex-wrap gap-x-3">
                <span>{day(p.paid_at ?? p.created_at)}</span>
                <span>{aud(p.amount_cents)}</span>
                <span className="text-muted-foreground">
                  {p.status}
                  {p.refunded_cents ? `, ${aud(p.refunded_cents)} refunded` : ""}
                </span>
              </li>
            ))}
            {!payments?.length && <li className="text-muted-foreground">None.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent events</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-1 font-mono text-sm">
            {(events ?? []).map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-3">
                <span>{day(e.event_created_at)}</span>
                <span>{e.type}</span>
                {e.error && <span className="text-destructive">failed: {e.error}</span>}
              </li>
            ))}
            {!events?.length && <li className="text-muted-foreground">None.</li>}
          </ul>
        </CardContent>
      </Card>
    </PageShell>
  );
}
