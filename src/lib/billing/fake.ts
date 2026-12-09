import { createHash, randomBytes } from "node:crypto";
import { addMonths, addPlanPeriod } from "./plans";
import { previewSwitchToYearly } from "./proration";
import type { BillingEvent, Plan, SwitchPreview } from "./types";

/**
 * The built-in test provider (decision 60). It behaves like a small Stripe: it keeps Stripe-shaped
 * customers, checkout sessions, subscriptions and invoices, and every change produces the same events
 * Stripe would send. No network, no keys, no money.
 *
 * Storage and event delivery are injected: the app stores objects in `fake_billing_objects` and delivers
 * events, signed, through the real webhook code; unit tests use memory.
 */

type Json = Record<string, unknown>;

export interface FakeObjectStore {
  get(id: string): Promise<Json | null>;
  put(id: string, type: string, data: Json): Promise<void>;
  listByCustomer(type: string, customerId: string): Promise<Json[]>;
}

export interface FakeStripeOptions {
  store: FakeObjectStore;
  deliver(event: BillingEvent): Promise<void>;
  prices: { monthlyCents: number; annualCents: number };
  clock?: () => Date;
}

export const TEST_CARDS = {
  ok: "4242 4242 4242 4242",
  okMastercard: "5555 5555 5555 4444",
  declined: "4000 0000 0000 0002",
} as const;

export type CheckoutScenario = "none" | "card_declined" | "needs_check" | "slow";

export type FakeResult = { ok: true } | { ok: false; error: string };

const sec = (d: Date) => Math.floor(d.getTime() / 1000);
const id = (prefix: string) => `${prefix}_test_${randomBytes(9).toString("base64url")}`;

export function cardDigits(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export function luhnValid(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** A test card as a Stripe payment method. The fingerprint is stable per card number, like Stripe's. */
export function fakePaymentMethod(cardNumber: string): Json {
  const digits = cardDigits(cardNumber);
  const brand = digits.startsWith("4")
    ? "visa"
    : /^5[1-5]/.test(digits)
      ? "mastercard"
      : digits.startsWith("3")
        ? "amex"
        : "unknown";
  return {
    id: id("pm"),
    object: "payment_method",
    type: "card",
    card: {
      brand,
      last4: digits.slice(-4),
      fingerprint: "fp_" + createHash("sha256").update(`fake-card:${digits}`).digest("hex").slice(0, 16),
      exp_month: 12,
      exp_year: 2030,
      declines: digits === cardDigits(TEST_CARDS.declined),
    },
  };
}

export class FakeStripe {
  private readonly store: FakeObjectStore;
  private readonly deliver: (e: BillingEvent) => Promise<void>;
  private readonly prices: { monthlyCents: number; annualCents: number };
  private readonly clock: () => Date;

  constructor(o: FakeStripeOptions) {
    this.store = o.store;
    this.deliver = o.deliver;
    this.prices = o.prices;
    this.clock = o.clock ?? (() => new Date());
  }

  // --- Checkout -------------------------------------------------------------------------------------------

  async createCheckoutSession(p: {
    userId: string;
    customerId: string | null;
    plan: Plan;
    trialEnd: Date | null;
    promoCodeId: string | null;
    successUrl: string;
    cancelUrl: string;
  }): Promise<Json> {
    const session: Json = {
      id: id("cs"),
      object: "checkout.session",
      mode: "subscription",
      status: "open",
      client_reference_id: p.userId,
      customer: p.customerId,
      subscription: null,
      created: sec(this.clock()),
      success_url: p.successUrl,
      cancel_url: p.cancelUrl,
      metadata: { plan: p.plan, promo_code_id: p.promoCodeId ?? "" },
      subscription_data: {
        trial_end: p.trialEnd ? sec(p.trialEnd) : null,
        metadata: { user_id: p.userId, plan: p.plan, promo_code_id: p.promoCodeId ?? "" },
      },
      amount_total: p.trialEnd ? 0 : this.price(p.plan),
    };
    await this.store.put(session.id as string, "checkout.session", session);
    return session;
  }

  async getCheckoutSession(sessionId: string): Promise<Json | null> {
    const s = await this.store.get(sessionId);
    return s?.object === "checkout.session" ? s : null;
  }

  /** The "Pay" button on the test checkout. Creates the customer and subscription, then sends the events. */
  async completeCheckout(sessionId: string, cardNumber: string): Promise<FakeResult & { session?: Json }> {
    const session = await this.getCheckoutSession(sessionId);
    if (!session || session.status !== "open") return { ok: false, error: "This checkout has already finished." };
    const digits = cardDigits(cardNumber);
    if (!luhnValid(digits))
      return { ok: false, error: "That card number isn't right. Use a test card, such as 4242 4242 4242 4242." };
    const pm = fakePaymentMethod(digits);
    if ((pm.card as Json).declines) return { ok: false, error: "Your card was declined. Try another card." };

    const now = this.clock();
    const data = session.subscription_data as Json;
    const meta = data.metadata as Json;
    const plan = meta.plan as Plan;
    const trialEnd = typeof data.trial_end === "number" ? new Date(data.trial_end * 1000) : null;

    let customerId = session.customer as string | null;
    if (!customerId) {
      customerId = id("cus");
      await this.store.put(customerId, "customer", {
        id: customerId,
        object: "customer",
        metadata: { user_id: session.client_reference_id },
        created: sec(now),
      });
    }

    const periodEnd = trialEnd ?? addPlanPeriod(now, plan);
    const sub: Json = {
      id: id("sub"),
      object: "subscription",
      customer: customerId,
      status: trialEnd ? "trialing" : "active",
      cancel_at_period_end: false,
      canceled_at: null,
      ended_at: null,
      start_date: sec(now),
      trial_start: trialEnd ? sec(now) : null,
      trial_end: trialEnd ? sec(trialEnd) : null,
      metadata: { ...meta },
      items: { object: "list", data: [this.item(plan, now, periodEnd)] },
      default_payment_method: pm,
      livemode: false,
    };
    const invoice = await this.newInvoice(
      sub,
      "subscription_create",
      trialEnd ? 0 : this.price(plan),
      "paid",
      now,
      periodEnd,
    );
    sub.latest_invoice = invoice.id;
    await this.store.put(sub.id as string, "subscription", sub);

    const done = { ...session, status: "complete", customer: customerId, subscription: sub.id };
    await this.store.put(sessionId, "checkout.session", done);

    // Stripe doesn't promise an order; this one sends the subscription first, like it usually does.
    await this.emit("customer.subscription.created", sub);
    await this.emit("invoice.paid", invoice);
    await this.emit("checkout.session.completed", done);
    return { ok: true, session: done };
  }

  async expireCheckout(sessionId: string): Promise<void> {
    const session = await this.getCheckoutSession(sessionId);
    if (session && session.status === "open")
      await this.store.put(sessionId, "checkout.session", { ...session, status: "expired" });
  }

  // --- Subscriptions --------------------------------------------------------------------------------------

  async retrieveSubscription(subId: string): Promise<Json | null> {
    const s = await this.store.get(subId);
    return s?.object === "subscription" ? s : null;
  }

  async listInvoices(customerId: string): Promise<Json[]> {
    return this.store.listByCustomer("invoice", customerId);
  }

  async setCancelAtPeriodEnd(subId: string, cancel: boolean): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status === "canceled") return { ok: false, error: "This membership has already ended." };
    const next = { ...sub, cancel_at_period_end: cancel, canceled_at: cancel ? sec(this.clock()) : null };
    await this.save(next);
    await this.emit("customer.subscription.updated", next);
    return { ok: true };
  }

  /** Ends the subscription straight away (used with a refund). */
  async cancelNow(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status === "canceled") return { ok: true };
    const now = sec(this.clock());
    const next = { ...sub, status: "canceled", canceled_at: sub.canceled_at ?? now, ended_at: now };
    await this.save(next);
    await this.emit("customer.subscription.deleted", next);
    return { ok: true };
  }

  async updateCard(subId: string, cardNumber: string): Promise<FakeResult> {
    const digits = cardDigits(cardNumber);
    if (!luhnValid(digits))
      return { ok: false, error: "That card number isn't right. Use a test card, such as 4242 4242 4242 4242." };
    const pm = fakePaymentMethod(digits);
    if ((pm.card as Json).declines) return { ok: false, error: "Your card was declined. Try another card." };
    const sub = await this.mustSub(subId);
    let next: Json = { ...sub, default_payment_method: pm };
    await this.save(next);
    await this.emit("customer.subscription.updated", next);

    // A new card pays what's owing straight away.
    if (sub.status === "past_due" && sub.latest_invoice) {
      const open = await this.store.get(sub.latest_invoice as string);
      if (open && open.status === "open") {
        const now = this.clock();
        const paid: Json = { ...open, status: "paid", amount_paid: open.amount_due, paid_at: sec(now) };
        await this.store.put(open.id as string, "invoice", paid);
        next = { ...next, status: "active" };
        await this.save(next);
        await this.emit("invoice.paid", paid);
        await this.emit("customer.subscription.updated", next);
      }
    }
    return { ok: true };
  }

  /** Test tool and the "one trial per card" rule: the trial ends now and the first payment is taken. */
  async endTrialNow(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status !== "trialing") return { ok: false, error: "This membership isn't in its free trial." };
    const now = this.clock();
    return this.charge({ ...sub, trial_end: sec(now) }, now, "subscription_cycle");
  }

  /** Test tool: the period ends now. A membership cancelled at period end ends; otherwise it renews. */
  async renewNow(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status === "canceled") return { ok: false, error: "This membership has already ended." };
    const now = this.clock();
    if (sub.cancel_at_period_end) {
      const ended = { ...sub, status: "canceled", ended_at: sec(now) };
      await this.save(ended);
      await this.emit("customer.subscription.deleted", ended);
      return { ok: true };
    }
    return this.charge(sub, now, "subscription_cycle");
  }

  /** Test tool: the next payment fails (the period rolls over, the invoice stays open, status past_due). */
  async failNextPayment(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status === "canceled") return { ok: false, error: "This membership has already ended." };
    if (sub.cancel_at_period_end)
      return { ok: false, error: "This membership is cancelled, so there's no next payment." };
    const now = this.clock();
    return this.charge(sub, now, "subscription_cycle", true);
  }

  /** Test tool: Smart Retries gave up. The subscription is cancelled. */
  async retriesRunOut(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status !== "past_due") return { ok: false, error: "There's no failed payment to retry." };
    const now = sec(this.clock());
    const ended = { ...sub, status: "canceled", canceled_at: now, ended_at: now };
    await this.save(ended);
    await this.emit("customer.subscription.deleted", ended);
    return { ok: true };
  }

  /** Test tool: what Stripe sends 3 days before a trial ends. */
  async trialWillEnd(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    if (sub.status !== "trialing") return { ok: false, error: "This membership isn't in its free trial." };
    await this.emit("customer.subscription.trial_will_end", sub);
    return { ok: true };
  }

  /** Test tool: what Stripe sends before a renewal (`invoice.upcoming`). */
  async upcomingRenewal(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    const item = this.itemOf(sub);
    const plan = (item.price as Json).recurring as Json;
    const upcoming: Json = {
      id: null, // upcoming invoices have no id yet
      object: "invoice",
      customer: sub.customer,
      parent: { type: "subscription_details", subscription_details: { subscription: sub.id } },
      billing_reason: "upcoming",
      amount_due: this.price(plan.interval === "year" ? "annual" : "monthly"),
      amount_paid: 0,
      next_payment_attempt: item.current_period_end,
    };
    await this.emit("invoice.upcoming", upcoming);
    return { ok: true };
  }

  // --- Plan change: monthly → yearly only (decision 64) ---------------------------------------------------

  async previewSwitchToYearly(subId: string): Promise<SwitchPreview | null> {
    const sub = await this.retrieveSubscription(subId);
    if (!sub || this.planOf(sub) !== "monthly" || !["trialing", "active"].includes(sub.status as string)) return null;
    const item = this.itemOf(sub);
    return previewSwitchToYearly({
      now: this.clock(),
      periodStart: new Date((item.current_period_start as number) * 1000),
      periodEnd: new Date((item.current_period_end as number) * 1000),
      monthlyCents: this.prices.monthlyCents,
      annualCents: this.prices.annualCents,
      trialing: sub.status === "trialing",
      trialEnd: typeof sub.trial_end === "number" ? new Date(sub.trial_end * 1000) : null,
    });
  }

  async switchToYearly(subId: string): Promise<FakeResult> {
    const sub = await this.mustSub(subId);
    const preview = await this.previewSwitchToYearly(subId);
    if (!preview) return { ok: false, error: "Only a monthly membership can switch to yearly." };
    const now = this.clock();
    const meta = { ...(sub.metadata as Json), plan: "annual" };
    if (preview.duringTrial) {
      // The trial carries on; the first yearly payment is when it ends.
      const item = this.itemOf(sub);
      const start = new Date((item.current_period_start as number) * 1000);
      const end = new Date((item.current_period_end as number) * 1000);
      const next = { ...sub, metadata: meta, items: { object: "list", data: [this.item("annual", start, end)] } };
      await this.save(next);
      await this.emit("customer.subscription.updated", next);
      return { ok: true };
    }
    const pm = sub.default_payment_method as Json | null;
    if ((pm?.card as Json | undefined)?.declines)
      return { ok: false, error: "Your card was declined. Update your card and try again." };
    const end = addPlanPeriod(now, "annual");
    const next: Json = {
      ...sub,
      status: "active",
      metadata: meta,
      items: { object: "list", data: [this.item("annual", now, end)] },
    };
    const invoice = await this.newInvoice(
      next,
      "subscription_update",
      preview.dueTodayCents,
      "paid",
      now,
      end,
      -preview.creditCents,
    );
    next.latest_invoice = invoice.id;
    await this.save(next);
    await this.emit("customer.subscription.updated", next);
    await this.emit("invoice.paid", invoice);
    return { ok: true };
  }

  // --- Refunds --------------------------------------------------------------------------------------------

  async refundInvoice(
    invoiceId: string,
    amountCents: number,
  ): Promise<{ ok: true; refundId: string } | { ok: false; error: string }> {
    const inv = await this.store.get(invoiceId);
    if (!inv || inv.object !== "invoice" || inv.status !== "paid")
      return { ok: false, error: "That payment can't be refunded." };
    const already = (inv.amount_refunded as number | undefined) ?? 0;
    if (amountCents <= 0 || already + amountCents > (inv.amount_paid as number)) {
      return { ok: false, error: "That's more than is left to refund." };
    }
    const refundId = id("re");
    await this.store.put(invoiceId, "invoice", { ...inv, amount_refunded: already + amountCents });
    return { ok: true, refundId };
  }

  // --- Internals ------------------------------------------------------------------------------------------

  private price(plan: Plan): number {
    return plan === "annual" ? this.prices.annualCents : this.prices.monthlyCents;
  }

  private item(plan: Plan, start: Date, end: Date): Json {
    return {
      id: id("si"),
      object: "subscription_item",
      price: {
        id: `price_test_${plan}`,
        object: "price",
        currency: "aud",
        unit_amount: this.price(plan),
        recurring: { interval: plan === "annual" ? "year" : "month", interval_count: 1 },
      },
      quantity: 1,
      current_period_start: sec(start),
      current_period_end: sec(end),
    };
  }

  private itemOf(sub: Json): Json {
    const first = ((sub.items as Json).data as Json[])[0];
    if (!first) throw new Error("Test subscription has no item");
    return first;
  }

  private planOf(sub: Json): Plan {
    return (((this.itemOf(sub).price as Json).recurring as Json).interval === "year" ? "annual" : "monthly") as Plan;
  }

  private async mustSub(subId: string): Promise<Json> {
    const sub = await this.retrieveSubscription(subId);
    if (!sub) throw new Error("No such test subscription");
    return sub;
  }

  private async save(sub: Json): Promise<void> {
    await this.store.put(sub.id as string, "subscription", sub);
  }

  /** Starts a new period from `now` and charges for it. A failing card leaves the invoice open and the status past_due. */
  private async charge(sub: Json, now: Date, reason: string, forceFail = false): Promise<FakeResult> {
    const plan = this.planOf(sub);
    const end = addPlanPeriod(now, plan);
    const pm = sub.default_payment_method as Json | null;
    const fails = forceFail || Boolean((pm?.card as Json | undefined)?.declines);
    const item = { ...this.itemOf(sub), current_period_start: sec(now), current_period_end: sec(end) };
    const next: Json = {
      ...sub,
      status: fails ? "past_due" : "active",
      items: { object: "list", data: [item] },
    };
    const invoice = await this.newInvoice(next, reason, this.price(plan), fails ? "open" : "paid", now, end);
    next.latest_invoice = invoice.id;
    await this.save(next);
    await this.emit("customer.subscription.updated", next);
    await this.emit(fails ? "invoice.payment_failed" : "invoice.paid", invoice);
    return { ok: true };
  }

  private async newInvoice(
    sub: Json,
    billingReason: string,
    amount: number,
    status: "paid" | "open",
    now: Date,
    periodEnd: Date,
    creditCents = 0,
  ): Promise<Json> {
    const invoice: Json = {
      id: id("in"),
      object: "invoice",
      customer: sub.customer,
      parent: { type: "subscription_details", subscription_details: { subscription: sub.id } },
      billing_reason: billingReason,
      currency: "aud",
      amount_due: amount,
      amount_paid: status === "paid" ? amount : 0,
      amount_refunded: 0,
      proration_credit: creditCents,
      status,
      created: sec(now),
      paid_at: status === "paid" ? sec(now) : null,
      period_start: sec(now),
      period_end: sec(periodEnd),
    };
    await this.store.put(invoice.id as string, "invoice", invoice);
    return invoice;
  }

  private async emit(type: string, object: Json): Promise<void> {
    await this.deliver({
      id: id("evt"),
      object: "event",
      type,
      created: sec(this.clock()),
      livemode: false,
      data: { object: structuredClone(object) },
    });
  }
}

/** Free months from a promo code end here (they replace the trial). */
export function promoTrialEnd(now: Date, freeMonths: number): Date {
  return addMonths(now, freeMonths);
}
