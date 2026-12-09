"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCurrentSubscription } from "@/lib/billing/account";
import { isFakeBilling } from "@/lib/billing/config";
import { fakeStripe } from "@/lib/billing/provider";
import { refundPayment } from "@/lib/billing/refunds";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/site";

/**
 * Test mode only (decision 60): what Stripe's hosted checkout and portal would do, plus tools to make
 * Stripe's later events happen now. Refused unless the fake provider is the one running.
 */

export type TestActionState = { error?: string; needsCheck?: boolean } | undefined;

function assertFake() {
  if (!isFakeBilling()) throw new Error("Test billing is off");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function completeTestCheckout(_prev: TestActionState, formData: FormData): Promise<TestActionState> {
  assertFake();
  const user = await requireUser("/membership");
  const sessionId = String(formData.get("session") ?? "");
  const card = String(formData.get("card") ?? "");
  const scenario = String(formData.get("scenario") ?? "none");
  const fake = await fakeStripe();
  const session = await fake.getCheckoutSession(sessionId);
  if (!session || session.client_reference_id !== user.id)
    return { error: "This checkout isn't yours, or it has ended." };

  if (scenario === "card_declined") return { error: "Your card was declined. Try another card." };
  if (scenario === "slow") await sleep(3000);
  if (scenario === "needs_check" && formData.get("approved") !== "1") return { needsCheck: true };
  if (formData.get("approved") === "0")
    return { error: "Your bank didn't approve the payment. Try again or use another card." };

  const result = await fake.completeCheckout(sessionId, card);
  if (!result.ok) return { error: result.error };
  redirect(new URL(String(session.success_url), siteConfig().url).pathname);
}

export async function cancelTestCheckout(formData: FormData) {
  assertFake();
  await requireUser("/membership");
  const sessionId = String(formData.get("session") ?? "");
  const fake = await fakeStripe();
  const session = await fake.getCheckoutSession(sessionId);
  await fake.expireCheckout(sessionId);
  redirect(
    session
      ? new URL(String(session.cancel_url), siteConfig().url).pathname + new URL(String(session.cancel_url)).search
      : "/membership",
  );
}

export async function updateTestCard(_prev: TestActionState, formData: FormData): Promise<TestActionState> {
  assertFake();
  const user = await requireUser("/billing/test/portal");
  const sub = await getCurrentSubscription(user.id);
  if (!sub) return { error: "There's no membership." };
  const result = await (await fakeStripe()).updateCard(sub.subscriptionId, String(formData.get("card") ?? ""));
  if (!result.ok) return { error: result.error };
  revalidatePath("/billing/test/portal");
  redirect("/billing/test/portal?updated=card");
}

const TOOLS = [
  "end_trial",
  "renew",
  "payment_fails",
  "retries_run_out",
  "trial_will_end",
  "upcoming_renewal",
  "refund_last",
] as const;
export type TestTool = (typeof TOOLS)[number];

export async function runTestTool(formData: FormData) {
  assertFake();
  const user = await requireUser("/billing/test/portal");
  const tool = String(formData.get("tool")) as TestTool;
  if (!TOOLS.includes(tool)) redirect("/billing/test/portal");
  const sub = await getCurrentSubscription(user.id);
  if (!sub) redirect("/billing/test/portal");
  const fake = await fakeStripe();
  const id = sub.subscriptionId;
  if (tool === "refund_last") {
    // As if support had approved a refund of the latest payment (the real thing is on the admin billing page).
    const { data: last } = await (
      await createClient()
    )
      .from("billing_payments")
      .select("id, amount_cents, refunded_cents")
      .eq("user_id", user.id)
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const left = last ? last.amount_cents - last.refunded_cents : 0;
    const r =
      last && left > 0
        ? await refundPayment({
            paymentId: last.id,
            amountCents: left,
            reason: "annual_change_of_mind",
            endMembership: true,
            adminId: null,
          })
        : { ok: false as const, error: "There's no payment to refund." };
    revalidatePath("/me");
    redirect(`/billing/test/portal?${r.ok ? "done=refund_last" : `error=${encodeURIComponent(r.error)}`}`);
  }
  const result =
    tool === "end_trial"
      ? await fake.endTrialNow(id)
      : tool === "renew"
        ? await fake.renewNow(id)
        : tool === "payment_fails"
          ? await fake.failNextPayment(id)
          : tool === "retries_run_out"
            ? await fake.retriesRunOut(id)
            : tool === "trial_will_end"
              ? await fake.trialWillEnd(id)
              : await fake.upcomingRenewal(id);
  revalidatePath("/me");
  const q = result.ok ? `done=${tool}` : `error=${encodeURIComponent(result.error)}`;
  redirect(`/billing/test/portal?${q}`);
}
