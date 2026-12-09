import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBillingProvider } from "./provider";
import type { RefundReason } from "./types";
import { sendMembershipNotice } from "./webhook";

/**
 * Refunds a payment through the provider (refund policy, decision 62), records it, optionally ends the
 * membership now (annual change of mind, or a member who has died), and emails the member.
 */
export async function refundPayment(input: {
  paymentId: string;
  amountCents: number;
  reason: RefundReason;
  endMembership: boolean;
  adminId: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createAdminClient();
  const { data: payment } = await db
    .from("billing_payments")
    .select(
      "id, user_id, invoice_id, amount_cents, refunded_cents, status, subscription_id, subscriptions(stripe_subscription_id)",
    )
    .eq("id", input.paymentId)
    .maybeSingle();
  if (!payment || payment.status !== "paid") return { ok: false, error: "That payment can't be refunded." };
  const left = payment.amount_cents - payment.refunded_cents;
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0 || input.amountCents > left) {
    return { ok: false, error: `You can refund up to ${(left / 100).toFixed(2)} dollars on this payment.` };
  }

  const provider = await getBillingProvider();
  const refund = await provider.refundInvoice(payment.invoice_id, input.amountCents);
  if (!refund.ok) return refund;

  await db
    .from("billing_payments")
    .update({ refunded_cents: payment.refunded_cents + input.amountCents })
    .eq("id", payment.id);
  await db.from("billing_refunds").insert({
    payment_id: payment.id,
    provider_refund_id: refund.refundId,
    amount_cents: input.amountCents,
    reason: input.reason,
    ended_membership: input.endMembership,
    admin_id: input.adminId,
  });
  if (input.adminId) {
    await db.from("admin_audit").insert({
      admin_id: input.adminId,
      action: "billing.refund",
      target: payment.user_id,
      data: {
        payment_id: payment.id,
        amount_cents: input.amountCents,
        reason: input.reason,
        ended_membership: input.endMembership,
      },
    });
  }

  const subId = payment.subscriptions?.stripe_subscription_id;
  if (input.endMembership && subId) await provider.cancelNow(subId);

  await sendMembershipNotice({ type: "refund_issued", userId: payment.user_id, amountCents: input.amountCents });
  return { ok: true };
}
