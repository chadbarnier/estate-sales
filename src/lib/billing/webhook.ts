import "server-only";
import * as Sentry from "@sentry/nextjs";
import { createElement } from "react";
import { sendEmail } from "@/lib/email/send";
import { MembershipEmail, membershipSubject, type MembershipEmailKind } from "@/lib/email/templates/membership";
import { getSettings } from "@/lib/settings";
import { siteConfig } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";
import { displayDate } from "@/lib/time";
import { webhookSecret } from "./config";
import { handleBillingEvent, type MembershipNotice } from "./handler";
import { aud, planName, planPriceText } from "./plans";
import { getBillingProvider, webhookVerifier } from "./provider";
import { SupabaseBillingStore, hashFingerprint } from "./store";
import type { BillingEvent } from "./types";

/**
 * Verifies a webhook's signature and handles the event. Used by POST /api/stripe/webhook and, in test
 * mode, by the fake provider's in-process delivery, so both go through the same checks.
 * 2xx: done (or a repeat, or a type we don't use). 400: bad signature. 500: failed; the sender retries.
 */
export async function processWebhook(
  rawBody: string,
  signature: string | null,
): Promise<{ status: number; body: string }> {
  let event: BillingEvent;
  try {
    if (!signature) return { status: 400, body: "Missing signature" };
    event = webhookVerifier().webhooks.constructEvent(rawBody, signature, webhookSecret()) as unknown as BillingEvent;
  } catch {
    return { status: 400, body: "Bad signature" };
  }

  const [provider, settings] = await Promise.all([getBillingProvider(), getSettings()]);
  try {
    const result = await handleBillingEvent(event, {
      provider,
      store: new SupabaseBillingStore(provider.name),
      notify: sendMembershipNotice,
      hashFingerprint,
      graceDays: settings.billing.paymentGraceDays,
    });
    return { status: 200, body: result.outcome };
  } catch (e) {
    Sentry.captureException(e, { tags: { billing_event: event.type } });
    console.error(`Billing event ${event.id} (${event.type}) failed`, e);
    return { status: 500, body: "Failed" };
  }
}

/** Formats a date for emails in the launch city. */
function day(d: Date | null, tz: string): string | null {
  if (!d) return null;
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return displayDate(local, { weekday: "long", year: true });
}

export async function sendMembershipNotice(
  n: MembershipNotice | { type: "refund_issued"; userId: string; amountCents: number },
) {
  const { data } = await createAdminClient().auth.admin.getUserById(n.userId);
  const to = data.user?.email;
  if (!to) return;
  const settings = await getSettings();
  const site = siteConfig();
  const tz = settings.launchTimezone;
  const sub = "sub" in n ? n.sub : null;
  const plan = sub?.plan ?? "annual";
  const prices = settings.billing;

  let date: Date | null = null;
  let amount: number | null = "amountCents" in n ? n.amountCents : null;
  switch (n.type) {
    case "welcome":
      date = sub?.status === "trialing" ? sub.trialEnd : null;
      break;
    case "trial_ending":
      date = sub?.trialEnd ?? null;
      break;
    case "renewal_reminder":
      date = sub?.currentPeriodEnd ?? null;
      break;
    case "payment_failed":
      date = sub?.graceUntil ?? null;
      break;
    case "cancelled":
      date = sub?.currentPeriodEnd ?? null;
      break;
    case "trial_not_available":
      amount = null;
      break;
  }

  const kind: MembershipEmailKind = n.type;
  await sendEmail({
    userId: n.userId,
    to,
    type: `membership_${kind}`,
    subject: membershipSubject(kind, site.name),
    react: createElement(MembershipEmail, {
      kind,
      appName: site.name,
      planName: planName(plan),
      priceText: planPriceText(plan, prices),
      date: day(date, tz),
      amount: amount != null ? aud(amount) : null,
      accountUrl: `${site.url}/me`,
      refundsUrl: `${site.url}/refunds`,
      gstRegistered: prices.gstRegistered,
      refundWindowDays: prices.annualRefundWindowDays,
      testMode: (sub?.provider ?? "fake") === "fake",
    }),
  });
}
