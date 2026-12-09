import "server-only";
import type { ProviderName } from "./types";

/** Only used to verify and sign webhooks offline in test mode; never sent anywhere. */
const LOCAL_FAKE_SECRET = "whsec_fake_provider_local_development_only";

/**
 * Which billing provider runs (decision 60). `fake` by default; `stripe` once the owner has an account.
 * The fake provider is refused on the production deployment unless BILLING_FAKE_ALLOWED=1
 * (for a public test site before launch), so a live site can never "take" pretend payments.
 */
export function billingProviderName(env: Record<string, string | undefined> = process.env): ProviderName {
  const chosen = (env.BILLING_PROVIDER || "fake").trim();
  if (chosen === "stripe") return "stripe";
  if (chosen !== "fake") throw new Error(`BILLING_PROVIDER must be "fake" or "stripe", not "${chosen}"`);
  if (env.VERCEL_ENV === "production" && env.BILLING_FAKE_ALLOWED !== "1") {
    throw new Error(
      "The test billing provider is off on production. Set BILLING_PROVIDER=stripe, or BILLING_FAKE_ALLOWED=1 for a test site.",
    );
  }
  return "fake";
}

export function webhookSecret(env: Record<string, string | undefined> = process.env): string {
  if (billingProviderName(env) === "stripe") {
    const s = env.STRIPE_WEBHOOK_SECRET;
    if (!s) throw new Error("STRIPE_WEBHOOK_SECRET is not set");
    return s;
  }
  // Hosted test sites must set their own, so nobody can forge test events with the well-known local one.
  if (env.BILLING_WEBHOOK_SECRET) return env.BILLING_WEBHOOK_SECRET;
  if (env.VERCEL_ENV) throw new Error("BILLING_WEBHOOK_SECRET is not set");
  return LOCAL_FAKE_SECRET;
}

export function isFakeBilling(): boolean {
  try {
    return billingProviderName() === "fake";
  } catch {
    return false;
  }
}
