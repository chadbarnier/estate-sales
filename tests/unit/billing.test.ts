import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { FakeStripe, TEST_CARDS, luhnValid, type FakeObjectStore } from "@/lib/billing/fake";
import {
  handleBillingEvent,
  type BillingStore,
  type MembershipNotice,
  type PaymentRecord,
} from "@/lib/billing/handler";
import { normalizeSubscription } from "@/lib/billing/normalize";
import { addMonths, annualPerMonthText, annualSavingCents, aud, planPriceText } from "@/lib/billing/plans";
import { previewSwitchToYearly } from "@/lib/billing/proration";
import type { BillingEvent, StoredSubscription } from "@/lib/billing/types";

const PRICES = { monthlyCents: 800, annualCents: 7900 };
const USER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

/** In-memory stand-in for the `subscriptions`, `billing_*`, `trial_claims` and `promo_*` tables. */
class MemoryBillingStore implements BillingStore {
  events = new Map<string, { processed: boolean; error?: string }>();
  customers = new Map<string, string>(); // customerId -> userId
  subs = new Map<string, StoredSubscription>();
  payments: PaymentRecord[] = [];
  trials: { userId: string; cardHash: string | null }[] = [];
  promos: { promoCodeId: string; userId: string }[] = [];
  private n = 0;

  async beginEvent(e: { id: string }) {
    const seen = this.events.get(e.id);
    if (seen?.processed) return "duplicate" as const;
    this.events.set(e.id, { processed: false });
    return "new" as const;
  }
  async finishEvent(id: string, o: { error?: string }) {
    this.events.set(id, { processed: !o.error, error: o.error });
  }
  async findUserByCustomer(c: string) {
    return this.customers.get(c) ?? null;
  }
  async upsertCustomer(u: string, c: string) {
    this.customers.set(c, u);
  }
  async getSubscription(id: string) {
    return this.subs.get(id) ?? null;
  }
  async saveSubscription(row: Omit<StoredSubscription, "id">) {
    const existing = this.subs.get(row.subscriptionId);
    if (existing && existing.lastEventAt > row.lastEventAt) return { result: "stale" as const, id: existing.id };
    const id = existing?.id ?? `row-${++this.n}`;
    this.subs.set(row.subscriptionId, { ...row, id });
    return { result: "saved" as const, id };
  }
  async hasPaidPayment(rowId: string) {
    return this.payments.some((p) => p.subscriptionRowId === rowId && p.status === "paid");
  }
  async recordPayment(p: PaymentRecord) {
    this.payments = this.payments.filter((x) => x.invoiceId !== p.invoiceId);
    this.payments.push(p);
  }
  async claimTrial(userId: string, cardHash: string | null) {
    if (this.trials.some((t) => t.userId === userId)) return "user_used" as const;
    if (cardHash && this.trials.some((t) => t.cardHash === cardHash)) return "card_used" as const;
    this.trials.push({ userId, cardHash });
    return "claimed" as const;
  }
  async redeemPromo(promoCodeId: string, userId: string) {
    this.promos.push({ promoCodeId, userId });
  }
}

class MemoryObjects implements FakeObjectStore {
  map = new Map<string, Record<string, unknown>>();
  async get(id: string) {
    return this.map.get(id) ?? null;
  }
  async put(id: string, _type: string, data: Record<string, unknown>) {
    this.map.set(id, structuredClone(data));
  }
  async listByCustomer(type: string, customerId: string) {
    return [...this.map.values()].filter((o) => o.object === type && o.customer === customerId);
  }
}

let now: Date;
let store: MemoryBillingStore;
let fake: FakeStripe;
let notices: MembershipNotice[];
let delivered: BillingEvent[];
let deliverNow: boolean;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");

function deps() {
  return {
    provider: {
      name: "fake" as const,
      retrieveSubscription: async (id: string) => {
        const raw = await fake.retrieveSubscription(id);
        return raw ? normalizeSubscription(raw) : null;
      },
      endTrialNow: async (id: string) => {
        await fake.endTrialNow(id);
      },
    },
    store,
    notify: async (n: MembershipNotice) => {
      notices.push(n);
    },
    hashFingerprint: hash,
    graceDays: 7,
  };
}

beforeEach(() => {
  now = new Date("2026-12-07T01:00:00Z");
  store = new MemoryBillingStore();
  notices = [];
  delivered = [];
  deliverNow = true;
  fake = new FakeStripe({
    store: new MemoryObjects(),
    prices: PRICES,
    clock: () => now,
    deliver: async (e) => {
      delivered.push(e);
      if (deliverNow) await handleBillingEvent(e, deps());
    },
  });
});

async function subscribe(opts: { userId?: string; plan?: "monthly" | "annual"; trial?: boolean; card?: string } = {}) {
  const userId = opts.userId ?? USER;
  const plan = opts.plan ?? "annual";
  const session = await fake.createCheckoutSession({
    userId,
    customerId: null,
    plan,
    trialEnd: opts.trial === false ? null : new Date(now.getTime() + 14 * 86_400_000),
    promoCodeId: null,
    successUrl: "/membership/welcome",
    cancelUrl: "/membership",
  });
  const result = await fake.completeCheckout(session.id as string, opts.card ?? TEST_CARDS.ok);
  expect(result.ok).toBe(true);
  return [...store.subs.values()].filter((s) => s.userId === userId).at(-1)!;
}

describe("plans and prices", () => {
  it("formats prices without GST wording until registered (decision 61)", () => {
    expect(aud(800)).toBe("A$8");
    expect(aud(7340)).toBe("A$73.40");
    expect(planPriceText("annual", { ...PRICES, gstRegistered: false })).toBe("A$79 a year");
    expect(planPriceText("monthly", { ...PRICES, gstRegistered: true })).toBe("A$8 a month incl. GST");
    expect(annualSavingCents({ ...PRICES, gstRegistered: false })).toBe(1700);
    expect(annualPerMonthText({ ...PRICES, gstRegistered: false })).toBe("about A$6.60 a month");
  });

  it("adds months like Stripe, clamping to the end of a short month", () => {
    expect(addMonths(new Date("2027-01-31T00:00:00Z"), 1).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(addMonths(new Date("2026-12-07T01:00:00Z"), 12).toISOString()).toBe("2027-12-07T01:00:00.000Z");
  });

  it("checks test card numbers", () => {
    expect(luhnValid("4242424242424242")).toBe(true);
    expect(luhnValid("4242424242424241")).toBe(false);
  });
});

describe("monthly → yearly proration (decision 64)", () => {
  it("credits unused time at the monthly price and charges the rest of the yearly price", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    const end = new Date("2026-12-31T00:00:00Z"); // 30 days
    const p = previewSwitchToYearly({
      now: new Date("2026-12-10T00:00:00Z"), // 21 days left
      periodStart: start,
      periodEnd: end,
      ...PRICES,
      trialing: false,
    });
    expect(p).toMatchObject({ creditCents: 560, unusedDays: 21, dueTodayCents: 7340, duringTrial: false });
    expect(p.renewsOn.toISOString()).toBe("2027-12-10T00:00:00.000Z");
  });

  it("charges nothing during a trial; the trial carries on", () => {
    const trialEnd = new Date("2026-12-21T00:00:00Z");
    const p = previewSwitchToYearly({
      now: new Date("2026-12-10T00:00:00Z"),
      periodStart: new Date("2026-12-07T00:00:00Z"),
      periodEnd: trialEnd,
      ...PRICES,
      trialing: true,
      trialEnd,
    });
    expect(p).toMatchObject({ creditCents: 0, dueTodayCents: 0, duringTrial: true });
    expect(p.renewsOn).toEqual(trialEnd);
  });
});

describe("webhook handling with the fake provider", () => {
  it("subscribing with a trial makes a trialing row, claims the trial and sends a welcome", async () => {
    const sub = await subscribe();
    expect(sub).toMatchObject({ status: "trialing", plan: "annual", cardLast4: "4242", graceUntil: null });
    expect(sub.cardFingerprintHash).toHaveLength(64);
    expect(sub.trialEnd?.toISOString()).toBe("2026-12-21T01:00:00.000Z");
    expect(store.trials).toHaveLength(1);
    expect(notices.map((n) => n.type)).toEqual(["welcome"]);
    expect(delivered.map((e) => e.type)).toEqual([
      "customer.subscription.created",
      "invoice.paid",
      "checkout.session.completed",
    ]);
    expect(store.payments).toHaveLength(0); // the A$0 trial invoice isn't a payment
  });

  it("ignores a repeated event", async () => {
    await subscribe();
    const before = notices.length;
    const again = await handleBillingEvent(delivered[0]!, deps());
    expect(again.outcome).toBe("duplicate");
    expect(notices.length).toBe(before);
  });

  it("re-runs an event that failed the first time", async () => {
    deliverNow = false;
    await subscribe().catch(() => undefined);
    const created = delivered[0]!;
    const failing = {
      ...deps(),
      store: Object.assign(Object.create(store), {
        getSubscription: async () => {
          throw new Error("db down");
        },
      }),
    };
    await expect(handleBillingEvent(created, failing)).rejects.toThrow("db down");
    const retry = await handleBillingEvent(created, deps());
    expect(retry.outcome).toBe("processed");
  });

  it("copes with events arriving in any order, and ignores stale ones", async () => {
    deliverNow = false;
    const session = await fake.createCheckoutSession({
      userId: USER,
      customerId: null,
      plan: "monthly",
      trialEnd: null,
      promoCodeId: null,
      successUrl: "/",
      cancelUrl: "/",
    });
    await fake.completeCheckout(session.id as string, TEST_CARDS.ok);
    const [created, paid, completed] = delivered as [BillingEvent, BillingEvent, BillingEvent];
    now = new Date(now.getTime() + 60_000);
    await fake.setCancelAtPeriodEnd(String(created.data.object.id), true);
    const cancelled = delivered[3]!;

    // Newest first: checkout, then the cancel, then the older events.
    for (const e of [completed, cancelled, paid, created]) await handleBillingEvent(e, deps());
    const row = [...store.subs.values()][0]!;
    expect(row.userId).toBe(USER);
    expect(row.cancelAtPeriodEnd).toBe(true); // older events didn't undo the cancel
    expect(row.lastEventAt.toISOString()).toBe(new Date(cancelled.created * 1000).toISOString());
    expect(store.payments).toMatchObject([{ reason: "first", amountCents: 800, status: "paid" }]);
  });

  it("gives one trial per person: a second checkout's trial ends at once", async () => {
    const first = await subscribe();
    await fake.cancelNow(first.subscriptionId);
    notices = [];
    const second = await subscribe();
    expect(second.status).toBe("active");
    expect(notices.map((n) => n.type)).toContain("trial_not_available");
    expect(store.payments.at(-1)).toMatchObject({ amountCents: 7900, reason: "first" });
  });

  it("gives one trial per card, across accounts", async () => {
    await subscribe({ userId: USER });
    const other = await subscribe({ userId: OTHER });
    expect(other.status).toBe("active");
    expect(store.payments.find((p) => p.userId === OTHER)).toMatchObject({ amountCents: 7900 });
  });

  it("a different card on another account gets its own trial", async () => {
    await subscribe({ userId: USER });
    const other = await subscribe({ userId: OTHER, card: TEST_CARDS.okMastercard });
    expect(other.status).toBe("trialing");
  });

  it("refuses the declined test card at checkout", async () => {
    const session = await fake.createCheckoutSession({
      userId: USER,
      customerId: null,
      plan: "annual",
      trialEnd: null,
      promoCodeId: null,
      successUrl: "/",
      cancelUrl: "/",
    });
    const r = await fake.completeCheckout(session.id as string, TEST_CARDS.declined);
    expect(r).toEqual({ ok: false, error: "Your card was declined. Try another card." });
    expect(store.subs.size).toBe(0);
  });

  it("a failed payment starts 7 days' grace; a new card clears it", async () => {
    const sub = await subscribe({ trial: false });
    now = new Date("2027-12-07T01:00:00Z");
    await fake.failNextPayment(sub.subscriptionId);
    let row = store.subs.get(sub.subscriptionId)!;
    expect(row.status).toBe("past_due");
    expect(row.graceUntil?.toISOString()).toBe("2027-12-14T01:00:00.000Z");
    expect(notices.at(-1)).toMatchObject({ type: "payment_failed", amountCents: 7900 });
    expect(store.payments.at(-1)).toMatchObject({ status: "failed", reason: "renewal" });

    // A later event doesn't push the grace period back.
    now = new Date("2027-12-09T01:00:00Z");
    await fake.trialWillEnd(sub.subscriptionId).catch(() => undefined);
    await fake.upcomingRenewal(sub.subscriptionId);
    row = store.subs.get(sub.subscriptionId)!;
    expect(row.graceUntil?.toISOString()).toBe("2027-12-14T01:00:00.000Z");

    await fake.updateCard(sub.subscriptionId, TEST_CARDS.okMastercard);
    row = store.subs.get(sub.subscriptionId)!;
    expect(row).toMatchObject({ status: "active", graceUntil: null, cardLast4: "4444" });
  });

  it("retries running out ends the membership and says so", async () => {
    const sub = await subscribe({ trial: false });
    await fake.failNextPayment(sub.subscriptionId);
    await fake.retriesRunOut(sub.subscriptionId);
    expect(store.subs.get(sub.subscriptionId)?.status).toBe("canceled");
    expect(notices.at(-1)?.type).toBe("ended");
  });

  it("cancel and undo: cancel_at_period_end flips, one 'cancelled' email, then the period ends", async () => {
    const sub = await subscribe();
    await fake.setCancelAtPeriodEnd(sub.subscriptionId, true);
    expect(store.subs.get(sub.subscriptionId)?.cancelAtPeriodEnd).toBe(true);
    expect(notices.filter((n) => n.type === "cancelled")).toHaveLength(1);
    await fake.setCancelAtPeriodEnd(sub.subscriptionId, false);
    expect(store.subs.get(sub.subscriptionId)?.cancelAtPeriodEnd).toBe(false);
    await fake.setCancelAtPeriodEnd(sub.subscriptionId, true);
    await fake.renewNow(sub.subscriptionId); // the trial runs out with the membership cancelled
    expect(store.subs.get(sub.subscriptionId)?.status).toBe("canceled");
    expect(notices.filter((n) => n.type === "ended")).toHaveLength(0); // they chose to cancel: no "ended" email
    expect(store.payments).toHaveLength(0); // never charged
  });

  it("ending the trial takes the first payment; a renewal is a renewal", async () => {
    const sub = await subscribe({ plan: "monthly" });
    await fake.endTrialNow(sub.subscriptionId);
    expect(store.subs.get(sub.subscriptionId)?.status).toBe("active");
    await fake.renewNow(sub.subscriptionId);
    expect(store.payments.map((p) => [p.reason, p.amountCents])).toEqual([
      ["first", 800],
      ["renewal", 800],
    ]);
  });

  it("switching monthly → yearly charges the yearly price less the credit and starts the year today", async () => {
    const sub = await subscribe({ plan: "monthly", trial: false }); // period 7 Dec → 7 Jan (31 days)
    now = new Date("2026-12-17T01:00:00Z"); // 21 of 31 days unused
    const preview = await fake.previewSwitchToYearly(sub.subscriptionId);
    expect(preview).toMatchObject({ creditCents: 542, unusedDays: 21, dueTodayCents: 7358 });
    await fake.switchToYearly(sub.subscriptionId);
    const row = store.subs.get(sub.subscriptionId)!;
    expect(row.plan).toBe("annual");
    expect(row.currentPeriodEnd?.toISOString()).toBe("2027-12-17T01:00:00.000Z");
    expect(store.payments.at(-1)).toMatchObject({ reason: "plan_change", amountCents: 7358, plan: "annual" });
    expect(await fake.previewSwitchToYearly(sub.subscriptionId)).toBeNull(); // no yearly → monthly
  });

  it("sends a renewal reminder only for yearly plans", async () => {
    const monthly = await subscribe({ plan: "monthly", trial: false });
    await fake.upcomingRenewal(monthly.subscriptionId);
    expect(notices.some((n) => n.type === "renewal_reminder")).toBe(false);
    await fake.cancelNow(monthly.subscriptionId);
    const yearly = await subscribe({ userId: OTHER, plan: "annual", trial: false, card: TEST_CARDS.okMastercard });
    await fake.upcomingRenewal(yearly.subscriptionId);
    expect(notices.at(-1)).toMatchObject({ type: "renewal_reminder", amountCents: 7900 });
  });

  it("sends the trial-ending reminder", async () => {
    const sub = await subscribe();
    await fake.trialWillEnd(sub.subscriptionId);
    expect(notices.at(-1)?.type).toBe("trial_ending");
  });

  it("a promo code is redeemed and counts as the trial", async () => {
    const session = await fake.createCheckoutSession({
      userId: USER,
      customerId: null,
      plan: "annual",
      trialEnd: addMonths(now, 3),
      promoCodeId: "promo-1",
      successUrl: "/",
      cancelUrl: "/",
    });
    await fake.completeCheckout(session.id as string, TEST_CARDS.ok);
    const row = [...store.subs.values()][0]!;
    expect(row).toMatchObject({ status: "trialing", promoCodeId: "promo-1" });
    expect(row.trialEnd?.toISOString()).toBe("2027-03-07T01:00:00.000Z");
    expect(store.promos).toEqual([{ promoCodeId: "promo-1", userId: USER }]);
    expect(store.trials).toHaveLength(1);
  });

  it("refunds no more than was paid", async () => {
    await subscribe({ trial: false });
    const invoiceId = store.payments[0]!.invoiceId;
    expect(await fake.refundInvoice(invoiceId, 8000)).toMatchObject({ ok: false });
    expect(await fake.refundInvoice(invoiceId, 7900)).toMatchObject({ ok: true });
    expect(await fake.refundInvoice(invoiceId, 1)).toMatchObject({ ok: false });
  });

  it("ignores event types it doesn't handle", async () => {
    const r = await handleBillingEvent(
      { id: "evt_x", object: "event", type: "customer.created", created: 1, livemode: false, data: { object: {} } },
      deps(),
    );
    expect(r.outcome).toBe("ignored");
  });
});
