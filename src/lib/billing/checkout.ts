import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { siteConfig } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/time";
import { getCurrentSubscription } from "./account";
import { addMonths } from "./plans";
import { getBillingProvider } from "./provider";
import { membershipState } from "./state";
import type { Plan } from "./types";

export const CHECKOUT_ERRORS = {
  founding: "You already have every member feature free during the founding period.",
  already_member: "You're already a member. You can change your membership in Your account.",
  bad_code: "That code isn't valid, or it has ended. Check it and try again, or leave it empty.",
  code_used: "Only one code can be used on an account, and this account has already used one.",
  unavailable: "We couldn't start the checkout just now. Please try again in a minute.",
} as const;

export type CheckoutError = keyof typeof CHECKOUT_ERRORS;

export function normalizePromoCode(input: string | null | undefined): string | null {
  const code = (input ?? "").trim().toUpperCase().replace(/\s+/g, "");
  return code ? code : null;
}

/**
 * Starts a checkout. Everything that matters is decided here, on the server: the plan's price lives with
 * the provider, the trial is only offered once per person, and a promo code replaces the trial.
 */
export async function beginCheckout(
  user: CurrentUser,
  plan: Plan,
  promoInput: string | null,
): Promise<{ url: string } | { error: CheckoutError }> {
  const settings = await getSettings();
  const today = todayIn(settings.launchTimezone);
  const sub = await getCurrentSubscription(user.id);
  const state = membershipState({ sub, foundingUntil: settings.foundingUntil, today });
  if (state.kind === "founding") return { error: "founding" };
  if (state.kind !== "none" && state.kind !== "ended") return { error: "already_member" };

  const supabase = await createClient();
  const now = new Date();
  let trialEnd: Date | null = null;
  let promoCodeId: string | null = null;

  const code = normalizePromoCode(promoInput);
  if (code) {
    const { data: redeemed } = await supabase
      .from("promo_redemptions")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (redeemed) return { error: "code_used" };
    // Promo codes aren't readable by members (RLS), so look the code up with the service role.
    const { data: promo } = await createAdminClient()
      .from("promo_codes")
      .select("id, free_months, expires_on, max_uses, uses, active")
      .eq("code", code)
      .maybeSingle();
    if (
      !promo ||
      !promo.active ||
      promo.expires_on < today ||
      (promo.max_uses != null && promo.uses >= promo.max_uses)
    ) {
      return { error: "bad_code" };
    }
    promoCodeId = promo.id;
    trialEnd = addMonths(now, promo.free_months);
  } else {
    const { data: claim } = await supabase.from("trial_claims").select("id").eq("user_id", user.id).maybeSingle();
    if (!claim && settings.billing.trialDays > 0)
      trialEnd = new Date(now.getTime() + settings.billing.trialDays * 86_400_000);
  }

  const { data: customer } = await supabase
    .from("billing_customers")
    .select("customer_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const site = siteConfig();
  try {
    const provider = await getBillingProvider();
    return await provider.createCheckout({
      userId: user.id,
      email: user.email,
      customerId: customer?.customer_id ?? null,
      plan,
      trialEnd,
      promoCodeId,
      gstRegistered: settings.billing.gstRegistered,
      successUrl: `${site.url}/membership/welcome`,
      cancelUrl: `${site.url}/membership?plan=${plan}`,
    });
  } catch (e) {
    console.error("Checkout failed", e);
    return { error: "unavailable" };
  }
}

/** Same-site check for the form-post API routes (server actions get this from Next.js). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin form posts from older browsers may omit it; cookies are SameSite=Lax
  try {
    return new URL(origin).host === new URL(request.url).host || origin === siteConfig().url;
  } catch {
    return false;
  }
}
