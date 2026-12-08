import type { StoredSubscription } from "./types";

/** What /me and the banner show. Mirrors member_tier() in SQL, which stays the only gate for features. */
export type MembershipState =
  | { kind: "founding"; until: string }
  | { kind: "none" }
  | { kind: "trialing"; sub: StoredSubscription }
  | { kind: "active"; sub: StoredSubscription }
  | { kind: "cancelling"; sub: StoredSubscription } // cancelled, member features until the period ends
  | { kind: "past_due"; sub: StoredSubscription } // payment failed, inside the grace period
  | { kind: "ended"; sub: StoredSubscription };

export function membershipState(input: {
  sub: StoredSubscription | null;
  foundingUntil: string | null;
  today: string; // YYYY-MM-DD in the launch city
  now?: Date;
}): MembershipState {
  const now = (input.now ?? new Date()).getTime();
  const { sub } = input;
  const live =
    sub &&
    ((["trialing", "active"].includes(sub.status) &&
      !(sub.cancelAtPeriodEnd && sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() <= now)) ||
      (sub.status === "past_due" && sub.graceUntil && sub.graceUntil.getTime() > now));
  if (sub && live) {
    if (sub.status === "past_due") return { kind: "past_due", sub };
    if (sub.cancelAtPeriodEnd) return { kind: "cancelling", sub };
    return sub.status === "trialing" ? { kind: "trialing", sub } : { kind: "active", sub };
  }
  if (input.foundingUntil && input.foundingUntil >= input.today)
    return { kind: "founding", until: input.foundingUntil };
  return sub ? { kind: "ended", sub } : { kind: "none" };
}

/**
 * The one-time "founding period has ended" offer (spec): for people who joined during the founding period,
 * once it has passed, who haven't seen it and aren't paying.
 */
export function foundingOfferDue(input: {
  foundingUntil: string | null;
  today: string;
  joinedOn: string; // YYYY-MM-DD in the launch city
  seenAt: string | null;
  paid: boolean;
}): boolean {
  if (!input.foundingUntil || input.seenAt || input.paid) return false;
  return input.foundingUntil < input.today && input.joinedOn <= input.foundingUntil;
}

/** Can this member still ask for the no-questions annual refund (refund policy)? */
export function inAnnualRefundWindow(paidAt: Date | null, windowDays: number, now = new Date()): boolean {
  if (!paidAt) return false;
  return now.getTime() - paidAt.getTime() <= windowDays * 86_400_000;
}
