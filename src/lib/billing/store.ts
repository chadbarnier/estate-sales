import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json as DbJson } from "@/lib/supabase/database.types";
import type { FakeObjectStore } from "./fake";
import type { BillingStore, PaymentRecord } from "./handler";
import type { Plan, ProviderName, StoredSubscription, SubscriptionStatus } from "./types";

type SubRow = {
  id: string;
  user_id: string;
  provider: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  status: string;
  plan: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  ended_at: string | null;
  grace_until: string | null;
  card_brand: string | null;
  card_last4: string | null;
  card_fingerprint_hash: string | null;
  promo_code_id: string | null;
  last_event_at: string;
};

const d = (v: string | null) => (v ? new Date(v) : null);
const iso = (v: Date | null) => (v ? v.toISOString() : null);

export function fromRow(r: SubRow): StoredSubscription {
  return {
    id: r.id,
    userId: r.user_id,
    provider: r.provider as ProviderName,
    customerId: r.stripe_customer_id,
    subscriptionId: r.stripe_subscription_id,
    status: r.status as SubscriptionStatus,
    plan: r.plan as Plan | null,
    currentPeriodStart: d(r.current_period_start),
    currentPeriodEnd: d(r.current_period_end),
    trialEnd: d(r.trial_end),
    cancelAtPeriodEnd: r.cancel_at_period_end,
    canceledAt: d(r.canceled_at),
    endedAt: d(r.ended_at),
    graceUntil: d(r.grace_until),
    cardBrand: r.card_brand,
    cardLast4: r.card_last4,
    cardFingerprintHash: r.card_fingerprint_hash,
    promoCodeId: r.promo_code_id,
    lastEventAt: new Date(r.last_event_at),
  };
}

/** Card fingerprints are stored hashed, salted per deployment. */
export function hashFingerprint(fingerprint: string): string {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return createHash("sha256").update(`card:${salt}:${fingerprint}`).digest("hex");
}

/** The webhook's view of the database, through the service role. */
export class SupabaseBillingStore implements BillingStore {
  private db = createAdminClient();
  constructor(private provider: ProviderName) {}

  async beginEvent(e: { id: string; type: string; createdAt: Date; subscriptionRef: string | null }) {
    const { data: seen } = await this.db.from("billing_events").select("processed_at").eq("id", e.id).maybeSingle();
    if (seen?.processed_at) return "duplicate" as const;
    if (!seen) {
      const { error } = await this.db.from("billing_events").insert({
        id: e.id,
        provider: this.provider,
        type: e.type,
        event_created_at: e.createdAt.toISOString(),
        subscription_ref: e.subscriptionRef,
      });
      // Two deliveries at once: the other one has it.
      if (error?.code === "23505") return "duplicate" as const;
      if (error) throw new Error(error.message);
    }
    return "new" as const;
  }

  async finishEvent(id: string, o: { userId: string | null; error?: string }) {
    await this.db
      .from("billing_events")
      .update({
        user_id: o.userId,
        processed_at: o.error ? null : new Date().toISOString(),
        error: o.error ? o.error.slice(0, 500) : null,
      })
      .eq("id", id);
  }

  async findUserByCustomer(customerId: string) {
    if (!customerId) return null;
    const { data } = await this.db
      .from("billing_customers")
      .select("user_id")
      .eq("provider", this.provider)
      .eq("customer_id", customerId)
      .maybeSingle();
    return data?.user_id ?? null;
  }

  async upsertCustomer(userId: string, customerId: string) {
    const { error } = await this.db
      .from("billing_customers")
      .upsert({ user_id: userId, provider: this.provider, customer_id: customerId }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
  }

  async getSubscription(subscriptionId: string) {
    const { data } = await this.db
      .from("subscriptions")
      .select("*")
      .eq("provider", this.provider)
      .eq("stripe_subscription_id", subscriptionId)
      .maybeSingle();
    return data ? fromRow(data as SubRow) : null;
  }

  async saveSubscription(
    row: Omit<StoredSubscription, "id">,
  ): Promise<{ result: "saved" | "stale"; id: string | null }> {
    const values = {
      user_id: row.userId,
      provider: row.provider,
      stripe_customer_id: row.customerId,
      stripe_subscription_id: row.subscriptionId,
      status: row.status,
      plan: row.plan,
      current_period_start: iso(row.currentPeriodStart),
      current_period_end: iso(row.currentPeriodEnd),
      trial_end: iso(row.trialEnd),
      cancel_at_period_end: row.cancelAtPeriodEnd,
      canceled_at: iso(row.canceledAt),
      ended_at: iso(row.endedAt),
      grace_until: iso(row.graceUntil),
      card_brand: row.cardBrand,
      card_last4: row.cardLast4,
      card_fingerprint_hash: row.cardFingerprintHash,
      promo_code_id: row.promoCodeId,
      last_event_at: row.lastEventAt.toISOString(),
      updated_at: new Date().toISOString(),
    };
    const existing = await this.getSubscription(row.subscriptionId);
    if (!existing) {
      const { data, error } = await this.db.from("subscriptions").insert(values).select("id").single();
      if (error?.code === "23505") return this.saveSubscription(row); // created by a parallel event
      if (error) throw new Error(error.message);
      return { result: "saved" as const, id: data.id };
    }
    // Only if no newer event has been applied (compare-and-set on last_event_at).
    const { data, error } = await this.db
      .from("subscriptions")
      .update(values)
      .eq("id", existing.id)
      .lte("last_event_at", values.last_event_at)
      .select("id");
    if (error) throw new Error(error.message);
    return data.length ? { result: "saved" as const, id: existing.id } : { result: "stale" as const, id: existing.id };
  }

  async hasPaidPayment(subscriptionRowId: string) {
    const { count } = await this.db
      .from("billing_payments")
      .select("id", { count: "exact", head: true })
      .eq("subscription_id", subscriptionRowId)
      .eq("status", "paid");
    return (count ?? 0) > 0;
  }

  async recordPayment(p: PaymentRecord) {
    const { error } = await this.db.from("billing_payments").upsert(
      {
        user_id: p.userId,
        subscription_id: p.subscriptionRowId,
        provider: this.provider,
        invoice_id: p.invoiceId,
        plan: p.plan,
        reason: p.reason,
        amount_cents: p.amountCents,
        status: p.status,
        paid_at: iso(p.paidAt),
      },
      { onConflict: "provider,invoice_id" },
    );
    if (error) throw new Error(error.message);
  }

  async claimTrial(userId: string, cardHash: string | null, subscriptionRowId: string) {
    const { data: mine } = await this.db
      .from("trial_claims")
      .select("subscription_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (mine) return mine.subscription_id === subscriptionRowId ? ("claimed" as const) : ("user_used" as const);
    if (cardHash) {
      const { count } = await this.db
        .from("trial_claims")
        .select("id", { count: "exact", head: true })
        .eq("card_fingerprint_hash", cardHash);
      if ((count ?? 0) > 0) return "card_used" as const;
    }
    const { error } = await this.db
      .from("trial_claims")
      .insert({ user_id: userId, card_fingerprint_hash: cardHash, subscription_id: subscriptionRowId });
    if (error?.code === "23505") return "user_used" as const;
    if (error) throw new Error(error.message);
    return "claimed" as const;
  }

  async redeemPromo(promoCodeId: string, userId: string, subscriptionRowId: string) {
    const { error } = await this.db
      .from("promo_redemptions")
      .insert({ promo_code_id: promoCodeId, user_id: userId, subscription_id: subscriptionRowId });
    if (error?.code === "23505") return; // already counted
    if (error) throw new Error(error.message);
    const { error: countError } = await this.db.rpc("count_promo_use", { p_promo_code_id: promoCodeId });
    if (countError) throw new Error(countError.message);
  }
}

/** The fake provider's "Stripe database". */
export class SupabaseFakeObjects implements FakeObjectStore {
  private db = createAdminClient();

  async get(id: string) {
    const { data } = await this.db.from("fake_billing_objects").select("data").eq("id", id).maybeSingle();
    return (data?.data as unknown as Record<string, unknown> | undefined) ?? null;
  }

  async put(id: string, type: string, data: Record<string, unknown>) {
    const { error } = await this.db
      .from("fake_billing_objects")
      .upsert({ id, type, data: data as unknown as NonNullable<DbJson>, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  }

  async listByCustomer(type: string, customerId: string) {
    const { data } = await this.db
      .from("fake_billing_objects")
      .select("data")
      .eq("type", type)
      .eq("data->>customer", customerId)
      .order("created_at", { ascending: false });
    return (data ?? []).map((r) => r.data as unknown as Record<string, unknown>);
  }
}
