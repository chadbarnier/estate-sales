import { isPlan } from "./plans";
import type { CardSummary, Plan, ProviderSubscription, SubscriptionStatus } from "./types";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const date = (v: unknown): Date | null => (typeof v === "number" && v > 0 ? new Date(v * 1000) : null);
const idOf = (v: unknown): string | null => str(v) ?? str(obj(v)?.id);

const STATUSES: SubscriptionStatus[] = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "incomplete",
  "incomplete_expired",
  "paused",
];

/** The plan from the price's billing interval (month/year), so no price ids need mapping. */
export function planFromPrice(price: unknown): Plan | null {
  const interval = str(obj(obj(price)?.recurring)?.interval);
  if (interval === "year") return "annual";
  if (interval === "month") return "monthly";
  return null;
}

function cardOf(pm: unknown): CardSummary | null {
  const card = obj(obj(pm)?.card);
  if (!card) return null;
  return { brand: str(card.brand), last4: str(card.last4), fingerprint: str(card.fingerprint) };
}

/**
 * A Stripe subscription object (current API: period dates live on the item) → our shape.
 * Used for both providers: the fake stores Stripe-shaped objects.
 */
export function normalizeSubscription(raw: unknown): ProviderSubscription {
  const s = obj(raw);
  const id = str(s?.id);
  const customerId = idOf(s?.customer);
  const status = str(s?.status) as SubscriptionStatus | null;
  if (!s || !id || !customerId || !status || !STATUSES.includes(status)) {
    throw new Error("Not a subscription object");
  }
  const items = obj(s.items)?.data;
  const item = Array.isArray(items) ? obj(items[0]) : null;
  const metadata = obj(s.metadata) ?? {};
  const metaPlan = metadata.plan;
  return {
    id,
    customerId,
    status,
    plan: planFromPrice(item?.price) ?? (isPlan(metaPlan) ? metaPlan : null),
    userId: str(metadata.user_id),
    promoCodeId: str(metadata.promo_code_id),
    currentPeriodStart: date(item?.current_period_start ?? s.current_period_start),
    currentPeriodEnd: date(item?.current_period_end ?? s.current_period_end),
    trialEnd: date(s.trial_end),
    cancelAtPeriodEnd: s.cancel_at_period_end === true,
    canceledAt: date(s.canceled_at),
    endedAt: date(s.ended_at),
    card: cardOf(s.default_payment_method),
  };
}

/** The subscription an invoice belongs to (current API: parent.subscription_details; older: subscription). */
export function invoiceSubscriptionId(invoice: unknown): string | null {
  const i = obj(invoice);
  return idOf(obj(obj(i?.parent)?.subscription_details)?.subscription) ?? idOf(i?.subscription);
}

export { obj, str, idOf };
