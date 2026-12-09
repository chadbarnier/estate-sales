import "server-only";
import Stripe from "stripe";
import { getSettings } from "@/lib/settings";
import { billingProviderName, webhookSecret } from "./config";
import { FakeStripe } from "./fake";
import { normalizeSubscription } from "./normalize";
import { SupabaseFakeObjects } from "./store";
import type { BillingEvent, Plan, ProviderName, ProviderSubscription, SwitchPreview } from "./types";

export type ActionResult = { ok: true } | { ok: false; error: string };

export interface CheckoutInput {
  userId: string;
  email: string | null;
  customerId: string | null;
  plan: Plan;
  trialEnd: Date | null;
  promoCodeId: string | null;
  gstRegistered: boolean;
  successUrl: string;
  cancelUrl: string;
}

export interface PortalInput {
  customerId: string;
  returnUrl: string;
  flow?: "cancel";
  subscriptionId?: string;
  afterCancelUrl?: string;
}

/** Everything the app asks of a payment provider. Two implementations: `fake` (test mode) and `stripe`. */
export interface BillingProvider {
  readonly name: ProviderName;
  createCheckout(i: CheckoutInput): Promise<{ url: string }>;
  createPortal(i: PortalInput): Promise<{ url: string }>;
  retrieveSubscription(id: string): Promise<ProviderSubscription | null>;
  endTrialNow(id: string): Promise<void>;
  setCancelAtPeriodEnd(id: string, cancel: boolean): Promise<ActionResult>;
  cancelNow(id: string): Promise<ActionResult>;
  previewSwitchToYearly(id: string): Promise<SwitchPreview | null>;
  switchToYearly(id: string): Promise<ActionResult>;
  refundInvoice(
    invoiceId: string,
    amountCents: number,
  ): Promise<{ ok: true; refundId: string } | { ok: false; error: string }>;
}

/** Offline signer and verifier: the SDK needs a key to construct, but webhooks never call Stripe. */
let verifier: Stripe | undefined;
export function webhookVerifier(): Stripe {
  verifier ??= new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_offline_webhook_verifier");
  return verifier;
}

/** The fake provider, wired to its table and to the real webhook code. */
export async function fakeStripe(): Promise<FakeStripe> {
  const { billing } = await getSettings();
  return new FakeStripe({
    store: new SupabaseFakeObjects(),
    prices: { monthlyCents: billing.monthlyCents, annualCents: billing.annualCents },
    deliver: deliverFakeEvent,
  });
}

/**
 * Sends a test event exactly as Stripe would: serialised, signed with the webhook secret, then verified and
 * handled by the same code as POST /api/stripe/webhook. It runs in-process (no HTTP hop back to ourselves),
 * so it can't get lost and the change is visible on the next page load.
 */
async function deliverFakeEvent(event: BillingEvent): Promise<void> {
  const payload = JSON.stringify(event);
  const secret = webhookSecret();
  const signature = webhookVerifier().webhooks.generateTestHeaderString({ payload, secret });
  const { processWebhook } = await import("./webhook");
  const result = await processWebhook(payload, signature);
  if (result.status >= 400) throw new Error(`Test event ${event.type} was not accepted: ${result.body}`);
}

class FakeBilling implements BillingProvider {
  readonly name = "fake" as const;

  async createCheckout(i: CheckoutInput) {
    const fake = await fakeStripe();
    const session = await fake.createCheckoutSession(i);
    return { url: `/billing/test/checkout/${session.id}` };
  }

  async createPortal(i: PortalInput) {
    const params = new URLSearchParams({ return: i.returnUrl });
    if (i.flow === "cancel") params.set("flow", "cancel");
    return { url: `/billing/test/portal?${params}` };
  }

  async retrieveSubscription(id: string) {
    const raw = await (await fakeStripe()).retrieveSubscription(id);
    return raw ? normalizeSubscription(raw) : null;
  }

  async endTrialNow(id: string) {
    await (await fakeStripe()).endTrialNow(id);
  }

  async setCancelAtPeriodEnd(id: string, cancel: boolean) {
    return (await fakeStripe()).setCancelAtPeriodEnd(id, cancel);
  }

  async cancelNow(id: string) {
    return (await fakeStripe()).cancelNow(id);
  }

  async previewSwitchToYearly(id: string) {
    return (await fakeStripe()).previewSwitchToYearly(id);
  }

  async switchToYearly(id: string) {
    return (await fakeStripe()).switchToYearly(id);
  }

  async refundInvoice(invoiceId: string, amountCents: number) {
    return (await fakeStripe()).refundInvoice(invoiceId, amountCents);
  }
}

export async function getBillingProvider(): Promise<BillingProvider> {
  if (billingProviderName() === "stripe") {
    const { StripeBilling } = await import("./stripe");
    return new StripeBilling();
  }
  return new FakeBilling();
}
