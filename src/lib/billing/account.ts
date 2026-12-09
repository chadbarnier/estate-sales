import "server-only";
import { cache } from "react";
import type { CurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/time";
import { fromRow } from "./store";
import { foundingOfferDue, membershipState, type MembershipState } from "./state";
import type { StoredSubscription } from "./types";

export type Tier = "guest" | "free" | "paid";

/** The signed-in member's newest subscription (RLS: their own rows only). */
export const getCurrentSubscription = cache(async (userId: string): Promise<StoredSubscription | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? fromRow(data) : null;
});

export const getTier = cache(async (): Promise<Tier> => {
  const { data } = await (await createClient()).rpc("member_tier");
  return (data as Tier | null) ?? "guest";
});

export async function getMembership(userId: string): Promise<{ state: MembershipState; tier: Tier }> {
  const [sub, tier, settings] = await Promise.all([getCurrentSubscription(userId), getTier(), getSettings()]);
  const state = membershipState({
    sub,
    foundingUntil: settings.foundingUntil,
    today: todayIn(settings.launchTimezone),
  });
  return { state, tier };
}

/** True when the one-time founding offer should be shown to this user now. */
export async function shouldShowFoundingOffer(user: CurrentUser): Promise<boolean> {
  const settings = await getSettings();
  if (!settings.foundingUntil || !user.profile) return false;
  const tz = settings.launchTimezone;
  return foundingOfferDue({
    foundingUntil: settings.foundingUntil,
    today: todayIn(tz),
    joinedOn: todayIn(tz, new Date(user.profile.created_at)),
    seenAt: user.profile.founding_offer_seen_at,
    paid: (await getTier()) === "paid",
  });
}
