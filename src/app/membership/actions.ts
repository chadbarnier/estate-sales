"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCurrentSubscription } from "@/lib/billing/account";
import { getBillingProvider } from "@/lib/billing/provider";
import { safeNextPath } from "@/lib/safe-redirect";
import { siteConfig } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export type MembershipActionState = { error?: string } | undefined;

/** Turn renewal back on after cancelling ("Keep my membership"). */
export async function keepMembership(): Promise<MembershipActionState> {
  const user = await requireUser("/me");
  const sub = await getCurrentSubscription(user.id);
  if (!sub || sub.status === "canceled")
    return { error: "This membership has already ended. You can join again from Membership." };
  const result = await (await getBillingProvider()).setCancelAtPeriodEnd(sub.subscriptionId, false);
  if (!result.ok) return { error: result.error };
  revalidatePath("/me");
  redirect("/me?kept=1");
}

/** Cancel at the end of the paid period. Used by the test portal; with Stripe the hosted portal does this. */
export async function cancelMembership(): Promise<MembershipActionState> {
  const user = await requireUser("/me");
  const sub = await getCurrentSubscription(user.id);
  if (!sub || sub.status === "canceled") return { error: "There's no membership to cancel." };
  const result = await (await getBillingProvider()).setCancelAtPeriodEnd(sub.subscriptionId, true);
  if (!result.ok) return { error: result.error };
  revalidatePath("/me");
  redirect("/me/membership/cancelled");
}

/** Monthly → yearly (decision 64). The provider works out the credit; we never calculate a charge here. */
export async function switchToYearly(): Promise<MembershipActionState> {
  const user = await requireUser("/me/membership/switch");
  const sub = await getCurrentSubscription(user.id);
  if (!sub || sub.plan !== "monthly") return { error: "Only a monthly membership can switch to yearly." };
  const result = await (await getBillingProvider()).switchToYearly(sub.subscriptionId);
  if (!result.ok) return { error: result.error };
  revalidatePath("/me");
  redirect("/me?switched=1");
}

/** The founding offer is shown once: remember that it was seen, then go on. */
export async function dismissFoundingOffer(formData: FormData) {
  const user = await requireUser("/membership/founding");
  await (
    await createClient()
  )
    .from("profiles")
    .update({ founding_offer_seen_at: new Date().toISOString() })
    .eq("id", user.id);
  const next = formData.get("next");
  redirect(safeNextPath(typeof next === "string" ? next : null, siteConfig().url, "/sales"));
}
