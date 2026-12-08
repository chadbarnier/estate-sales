/** Shared billing types. No server-only imports, so business rules can be unit-tested. */

export type Plan = "monthly" | "annual";
export type ProviderName = "fake" | "stripe";

/** Stripe's subscription statuses, stored as-is. */
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

/** A Stripe-shaped webhook event. The fake provider produces exactly this shape. */
export interface BillingEvent {
  id: string;
  object: "event";
  type: string;
  created: number; // unix seconds
  livemode: boolean;
  data: { object: Record<string, unknown> };
}

export interface CardSummary {
  brand: string | null;
  last4: string | null;
  fingerprint: string | null; // the provider's raw fingerprint; hashed before it is stored
}

/** A subscription as read back from the provider, in our own terms. */
export interface ProviderSubscription {
  id: string;
  customerId: string;
  status: SubscriptionStatus;
  plan: Plan | null;
  userId: string | null;
  promoCodeId: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  endedAt: Date | null;
  card: CardSummary | null;
}

/** A row of `subscriptions`, as the webhook handler sees it. */
export interface StoredSubscription {
  id: string;
  userId: string;
  provider: ProviderName;
  customerId: string;
  subscriptionId: string;
  status: SubscriptionStatus;
  plan: Plan | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  endedAt: Date | null;
  graceUntil: Date | null;
  cardBrand: string | null;
  cardLast4: string | null;
  cardFingerprintHash: string | null;
  promoCodeId: string | null;
  lastEventAt: Date;
}

export type PaymentReason = "first" | "renewal" | "plan_change" | "other";

export type RefundReason = "annual_change_of_mind" | "charged_by_mistake" | "our_problem" | "member_died" | "hardship";

export const REFUND_REASONS: Record<RefundReason, string> = {
  annual_change_of_mind: "Annual plan, within the refund window",
  charged_by_mistake: "Charged by mistake",
  our_problem: "A problem on our side",
  member_died: "The member has died",
  hardship: "Hardship",
};

export interface SwitchPreview {
  creditCents: number;
  unusedDays: number;
  dueTodayCents: number;
  renewsOn: Date;
  /** During a free trial nothing is charged now; the trial carries on. */
  duringTrial: boolean;
}
