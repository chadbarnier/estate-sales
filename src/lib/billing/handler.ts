import { invoiceSubscriptionId, normalizeSubscription, str, idOf } from "./normalize";
import type {
  BillingEvent,
  PaymentReason,
  Plan,
  ProviderName,
  ProviderSubscription,
  StoredSubscription,
} from "./types";

/**
 * Webhook event handling, shared by both providers. Pure apart from its injected dependencies,
 * so ordering, repeats and the trial rules are unit-tested with an in-memory store.
 *
 * Rules:
 * - Idempotent: every event id is recorded first; a repeat of a processed event does nothing.
 * - Order-proof: the subscription is re-read from the provider rather than trusted from the event, and a write
 *   is skipped when a newer event has already been applied.
 * - Grace: when a subscription becomes past_due, grace_until = the failure time + payment_grace_days. It isn't
 *   pushed back by later retries, and it is cleared once the subscription is paid again.
 * - One free trial per person, by user id and by card. A trial on a card that already had one ends at once.
 */

export interface PaymentRecord {
  userId: string;
  subscriptionRowId: string | null;
  invoiceId: string;
  plan: Plan | null;
  reason: PaymentReason;
  amountCents: number;
  status: "paid" | "failed";
  paidAt: Date | null;
}

export interface BillingStore {
  /** Records the event id. "duplicate" when it was already processed successfully. */
  beginEvent(e: {
    id: string;
    type: string;
    createdAt: Date;
    subscriptionRef: string | null;
  }): Promise<"new" | "duplicate">;
  finishEvent(id: string, outcome: { userId: string | null; error?: string }): Promise<void>;
  findUserByCustomer(customerId: string): Promise<string | null>;
  upsertCustomer(userId: string, customerId: string): Promise<void>;
  getSubscription(subscriptionId: string): Promise<StoredSubscription | null>;
  /** Inserts or updates; "stale" (nothing written) when the stored row has a newer last_event_at. */
  saveSubscription(row: Omit<StoredSubscription, "id">): Promise<{ result: "saved" | "stale"; id: string | null }>;
  hasPaidPayment(subscriptionRowId: string): Promise<boolean>;
  recordPayment(p: PaymentRecord): Promise<void>;
  /** Claims the user's one trial. Says why not when the user, or someone else on this card, had one. */
  claimTrial(
    userId: string,
    cardHash: string | null,
    subscriptionRowId: string,
  ): Promise<"claimed" | "user_used" | "card_used">;
  redeemPromo(promoCodeId: string, userId: string, subscriptionRowId: string): Promise<void>;
}

export type MembershipNotice =
  | { type: "welcome"; userId: string; sub: StoredSubscription }
  | { type: "trial_ending"; userId: string; sub: StoredSubscription }
  | { type: "trial_not_available"; userId: string; sub: StoredSubscription }
  | { type: "renewal_reminder"; userId: string; sub: StoredSubscription; amountCents: number }
  | {
      type: "payment_received";
      userId: string;
      sub: StoredSubscription | null;
      amountCents: number;
      reason: PaymentReason;
    }
  | { type: "payment_failed"; userId: string; sub: StoredSubscription; amountCents: number }
  | { type: "cancelled"; userId: string; sub: StoredSubscription }
  | { type: "ended"; userId: string; sub: StoredSubscription };

export interface HandlerDeps {
  provider: {
    name: ProviderName;
    retrieveSubscription(id: string): Promise<ProviderSubscription | null>;
    endTrialNow(id: string): Promise<void>;
  };
  store: BillingStore;
  notify(n: MembershipNotice): Promise<void>;
  hashFingerprint(fingerprint: string): string;
  graceDays: number;
}

export type HandleResult = { outcome: "processed" | "duplicate" | "ignored"; userId: string | null };

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.upcoming",
]);

export async function handleBillingEvent(event: BillingEvent, deps: HandlerDeps): Promise<HandleResult> {
  if (!HANDLED.has(event.type)) return { outcome: "ignored", userId: null };

  const object = event.data.object;
  const subscriptionRef = event.type.startsWith("invoice.")
    ? invoiceSubscriptionId(object)
    : event.type.startsWith("customer.subscription.")
      ? str(object.id)
      : idOf(object.subscription);
  const at = new Date(event.created * 1000);

  const begun = await deps.store.beginEvent({ id: event.id, type: event.type, createdAt: at, subscriptionRef });
  if (begun === "duplicate") return { outcome: "duplicate", userId: null };

  let userId: string | null = null;
  try {
    userId = await dispatch(event, object, subscriptionRef, at, deps);
    await deps.store.finishEvent(event.id, { userId });
    return { outcome: "processed", userId };
  } catch (e) {
    // Left unprocessed, so the sender's retry runs it again.
    await deps.store.finishEvent(event.id, { userId, error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

async function dispatch(
  event: BillingEvent,
  object: Record<string, unknown>,
  subscriptionRef: string | null,
  at: Date,
  deps: HandlerDeps,
): Promise<string | null> {
  switch (event.type) {
    case "checkout.session.completed": {
      const userId = str(object.client_reference_id);
      const customerId = idOf(object.customer);
      if (userId && customerId) await deps.store.upsertCustomer(userId, customerId);
      if (!subscriptionRef) return userId;
      const synced = await syncSubscription(subscriptionRef, at, deps, { userId });
      return synced?.row.userId ?? userId;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const synced = await syncSubscription(subscriptionRef!, at, deps, { fallback: object });
      return synced?.row.userId ?? null;
    }

    case "customer.subscription.trial_will_end": {
      const synced = await syncSubscription(subscriptionRef!, at, deps, { fallback: object });
      if (synced && synced.row.status === "trialing" && !synced.row.cancelAtPeriodEnd) {
        await deps.notify({ type: "trial_ending", userId: synced.row.userId, sub: synced.row });
      }
      return synced?.row.userId ?? null;
    }

    case "invoice.upcoming": {
      if (!subscriptionRef) return null;
      const synced = await syncSubscription(subscriptionRef, at, deps, {});
      const amount = num(object.amount_due);
      if (synced && synced.row.plan === "annual" && !synced.row.cancelAtPeriodEnd && amount > 0) {
        await deps.notify({
          type: "renewal_reminder",
          userId: synced.row.userId,
          sub: synced.row,
          amountCents: amount,
        });
      }
      return synced?.row.userId ?? null;
    }

    case "invoice.paid":
    case "invoice.payment_failed": {
      const paid = event.type === "invoice.paid";
      const synced = subscriptionRef ? await syncSubscription(subscriptionRef, at, deps, {}) : null;
      const userId = synced?.row.userId ?? (await deps.store.findUserByCustomer(idOf(object.customer) ?? "")) ?? null;
      if (!userId) throw new Error("Invoice for an unknown customer");
      const invoiceId = str(object.id);
      const amount = num(paid ? object.amount_paid : object.amount_due);
      if (!invoiceId || amount <= 0) return userId; // trial and free-month invoices are A$0: nothing to record

      const rowId = synced?.id ?? null;
      let reason = paymentReason(str(object.billing_reason));
      if (reason === "renewal" && rowId && !(await deps.store.hasPaidPayment(rowId))) reason = "first";
      await deps.store.recordPayment({
        userId,
        subscriptionRowId: rowId,
        invoiceId,
        plan: synced?.row.plan ?? null,
        reason,
        amountCents: amount,
        status: paid ? "paid" : "failed",
        paidAt: paid ? at : null,
      });
      if (paid) {
        await deps.notify({ type: "payment_received", userId, sub: synced?.row ?? null, amountCents: amount, reason });
      } else if (synced) {
        await deps.notify({ type: "payment_failed", userId, sub: synced.row, amountCents: amount });
      }
      return userId;
    }
  }
  return null;
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function paymentReason(billingReason: string | null): PaymentReason {
  switch (billingReason) {
    case "subscription_create":
      return "first";
    case "subscription_cycle":
      return "renewal";
    case "subscription_update":
      return "plan_change";
    default:
      return "other";
  }
}

/** Re-reads the subscription, saves it unless a newer event got there first, and acts on what changed. */
async function syncSubscription(
  subscriptionId: string,
  at: Date,
  deps: HandlerDeps,
  hints: { userId?: string | null; fallback?: Record<string, unknown> },
): Promise<{ row: StoredSubscription; id: string } | null> {
  let sub = await deps.provider.retrieveSubscription(subscriptionId);
  // A deleted subscription can't always be fetched again; the event's own copy is then the latest there is.
  if (!sub && hints.fallback) sub = normalizeSubscription(hints.fallback);
  if (!sub) throw new Error(`Subscription ${subscriptionId} not found at the provider`);

  const existing = await deps.store.getSubscription(sub.id);
  const userId =
    existing?.userId ?? sub.userId ?? hints.userId ?? (await deps.store.findUserByCustomer(sub.customerId));
  if (!userId) throw new Error("Subscription for an unknown customer");

  const graceMs = deps.graceDays * 86_400_000;
  const graceUntil = sub.status === "past_due" ? (existing?.graceUntil ?? new Date(at.getTime() + graceMs)) : null;
  const cardHash = sub.card?.fingerprint ? deps.hashFingerprint(sub.card.fingerprint) : null;

  const row: Omit<StoredSubscription, "id"> = {
    userId,
    provider: deps.provider.name,
    customerId: sub.customerId,
    subscriptionId: sub.id,
    status: sub.status,
    plan: sub.plan,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    trialEnd: sub.trialEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    canceledAt: sub.canceledAt,
    endedAt: sub.endedAt,
    graceUntil,
    cardBrand: sub.card?.brand ?? existing?.cardBrand ?? null,
    cardLast4: sub.card?.last4 ?? existing?.cardLast4 ?? null,
    cardFingerprintHash: cardHash ?? existing?.cardFingerprintHash ?? null,
    promoCodeId: sub.promoCodeId ?? existing?.promoCodeId ?? null,
    lastEventAt: at,
  };

  const saved = await deps.store.saveSubscription(row);
  if (saved.result === "stale" || !saved.id) return existing ? { row: existing, id: existing.id } : null;
  const stored: StoredSubscription = { ...row, id: saved.id };

  // First sight of a live subscription: welcome, and claim the one trial (or the promo code).
  const live = stored.status === "trialing" || stored.status === "active";
  if (!existing && live) {
    if (stored.promoCodeId) {
      await deps.store.redeemPromo(stored.promoCodeId, userId, saved.id);
      await deps.store.claimTrial(userId, stored.cardFingerprintHash, saved.id);
    } else if (stored.status === "trialing") {
      const claim = await deps.store.claimTrial(userId, stored.cardFingerprintHash, saved.id);
      if (claim !== "claimed") {
        // Spec: one trial per person and card. The membership starts now instead.
        await deps.notify({ type: "trial_not_available", userId, sub: stored });
        await deps.provider.endTrialNow(stored.subscriptionId);
        return { row: stored, id: saved.id };
      }
    }
    await deps.notify({ type: "welcome", userId, sub: stored });
  }

  if (existing) {
    if (!existing.cancelAtPeriodEnd && stored.cancelAtPeriodEnd && stored.status !== "canceled") {
      await deps.notify({ type: "cancelled", userId, sub: stored });
    }
    if (existing.status !== "canceled" && stored.status === "canceled" && !existing.cancelAtPeriodEnd) {
      // Ended without the member choosing to (payments kept failing, or ended by us after a refund).
      await deps.notify({ type: "ended", userId, sub: stored });
    }
  }

  return { row: stored, id: saved.id };
}
