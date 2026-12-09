import "server-only";
import Stripe from "stripe";
import { normalizeSubscription } from "./normalize";
import type { BillingProvider, CheckoutInput, PortalInput } from "./provider";
import type { ProviderSubscription, SwitchPreview } from "./types";

/**
 * The real provider, written against the Stripe SDK and switched on with BILLING_PROVIDER=stripe
 * once the owner has an account (decision 60). Nothing here runs without STRIPE_SECRET_KEY.
 * Checklist for switching on: docs/plans/milestone-5.md, "Switching to Stripe at the end".
 */
export class StripeBilling implements BillingProvider {
  readonly name = "stripe" as const;
  private stripe: Stripe;
  private prices: { monthly: string; annual: string };

  constructor(env: Record<string, string | undefined> = process.env) {
    const key = env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    const monthly = env.STRIPE_PRICE_MONTHLY;
    const annual = env.STRIPE_PRICE_ANNUAL;
    if (!monthly || !annual) throw new Error("STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL must be set");
    this.stripe = new Stripe(key);
    this.prices = { monthly, annual };
  }

  async createCheckout(i: CheckoutInput) {
    const metadata = { user_id: i.userId, plan: i.plan, promo_code_id: i.promoCodeId ?? "" };
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      client_reference_id: i.userId,
      ...(i.customerId ? { customer: i.customerId } : { customer_email: i.email ?? undefined }),
      line_items: [{ price: i.plan === "annual" ? this.prices.annual : this.prices.monthly, quantity: 1 }],
      payment_method_collection: "always", // card required, trial or not (spec)
      subscription_data: {
        metadata,
        ...(i.trialEnd ? { trial_end: Math.floor(i.trialEnd.getTime() / 1000) } : {}),
      },
      metadata,
      automatic_tax: { enabled: i.gstRegistered }, // Stripe Tax only once registered for GST (decision 61)
      success_url: `${i.successUrl}${i.successUrl.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: i.cancelUrl,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return { url: session.url };
  }

  async createPortal(i: PortalInput) {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: i.customerId,
      return_url: i.returnUrl,
      // Straight to the cancel confirmation, so cancelling stays two clicks from /me (spec acceptance).
      ...(i.flow === "cancel" && i.subscriptionId
        ? {
            flow_data: {
              type: "subscription_cancel" as const,
              subscription_cancel: { subscription: i.subscriptionId },
              after_completion: {
                type: "redirect" as const,
                redirect: { return_url: i.afterCancelUrl ?? i.returnUrl },
              },
            },
          }
        : {}),
    });
    return { url: session.url };
  }

  async retrieveSubscription(id: string): Promise<ProviderSubscription | null> {
    try {
      const sub = await this.stripe.subscriptions.retrieve(id, { expand: ["default_payment_method"] });
      return normalizeSubscription(sub);
    } catch (e) {
      if (e instanceof Stripe.errors.StripeInvalidRequestError && e.statusCode === 404) return null;
      throw e;
    }
  }

  async endTrialNow(id: string) {
    await this.stripe.subscriptions.update(id, { trial_end: "now" });
  }

  async setCancelAtPeriodEnd(id: string, cancel: boolean) {
    await this.stripe.subscriptions.update(id, { cancel_at_period_end: cancel });
    return { ok: true as const };
  }

  async cancelNow(id: string) {
    await this.stripe.subscriptions.cancel(id);
    return { ok: true as const };
  }

  async previewSwitchToYearly(id: string): Promise<SwitchPreview | null> {
    const sub = await this.stripe.subscriptions.retrieve(id);
    const item = sub.items.data[0];
    if (!item || item.price.recurring?.interval !== "month" || !["trialing", "active"].includes(sub.status))
      return null;
    if (sub.status === "trialing" && sub.trial_end) {
      const end = new Date(sub.trial_end * 1000);
      return { creditCents: 0, unusedDays: 0, dueTodayCents: 0, renewsOn: end, duringTrial: true };
    }
    const now = Math.floor(Date.now() / 1000);
    const preview = await this.stripe.invoices.createPreview({
      customer: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      subscription: id,
      subscription_details: {
        items: [{ id: item.id, price: this.prices.annual }],
        proration_behavior: "always_invoice",
        billing_cycle_anchor: { type: "now" },
        proration_date: now,
      },
    });
    const credit = preview.lines.data.filter((l) => l.amount < 0).reduce((sum, l) => sum - l.amount, 0);
    const renewsOn = new Date(now * 1000);
    renewsOn.setUTCFullYear(renewsOn.getUTCFullYear() + 1);
    return {
      creditCents: credit,
      unusedDays: Math.round((item.current_period_end - now) / 86_400),
      dueTodayCents: preview.amount_due,
      renewsOn,
      duringTrial: false,
    };
  }

  async switchToYearly(id: string) {
    const sub = await this.stripe.subscriptions.retrieve(id);
    const item = sub.items.data[0];
    if (!item || item.price.recurring?.interval !== "month") {
      return { ok: false as const, error: "Only a monthly membership can switch to yearly." };
    }
    const trialing = sub.status === "trialing";
    // Decision 64: credit the unused month, charge the rest now, the year starts today. During a trial, just change plan.
    const params: Stripe.SubscriptionUpdateParams = {
      items: [{ id: item.id, price: this.prices.annual }],
      metadata: { ...sub.metadata, plan: "annual" },
      proration_behavior: trialing ? "none" : "always_invoice",
    };
    if (!trialing) {
      params.billing_cycle_anchor = { type: "now" };
      params.payment_behavior = "error_if_incomplete";
    }
    await this.stripe.subscriptions.update(id, params);
    return { ok: true as const };
  }

  async refundInvoice(invoiceId: string, amountCents: number) {
    const invoice = await this.stripe.invoices.retrieve(invoiceId, { expand: ["payments"] });
    const paymentIntent = invoice.payments?.data
      .map((p) => p.payment.payment_intent)
      .find((pi): pi is string | Stripe.PaymentIntent => Boolean(pi));
    if (!paymentIntent) return { ok: false as const, error: "No card payment found for that invoice." };
    const refund = await this.stripe.refunds.create({
      payment_intent: typeof paymentIntent === "string" ? paymentIntent : paymentIntent.id,
      amount: amountCents,
    });
    return { ok: true as const, refundId: refund.id };
  }
}
