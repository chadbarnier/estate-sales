"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { refundPayment } from "@/lib/billing/refunds";
import { REFUND_REASONS, type RefundReason } from "@/lib/billing/types";
import { createClient } from "@/lib/supabase/server";

export type AdminBillingState = { error?: string; done?: string } | undefined;

export async function findMember(formData: FormData) {
  await requireAdmin("/admin/billing");
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/admin/billing");
  const { data } = await (await createClient()).rpc("admin_find_user_by_email", { p_email: email });
  if (!data) redirect(`/admin/billing?notfound=${encodeURIComponent(email)}`);
  redirect(`/admin/billing/${data}`);
}

/** Refund a payment (refund policy reasons). Goes through the provider, then emails the member. */
export async function refundAction(_prev: AdminBillingState, formData: FormData): Promise<AdminBillingState> {
  const admin = await requireAdmin("/admin/billing");
  const paymentId = String(formData.get("payment") ?? "");
  const reason = String(formData.get("reason") ?? "") as RefundReason;
  if (!(reason in REFUND_REASONS)) return { error: "Choose a reason." };
  const dollars = Number(String(formData.get("amount") ?? "").replace(/[^0-9.]/g, ""));
  const amountCents = Math.round(dollars * 100);
  if (!Number.isFinite(dollars) || amountCents <= 0) return { error: "Enter an amount in dollars, such as 79." };
  const result = await refundPayment({
    paymentId,
    amountCents,
    reason,
    endMembership: formData.get("end") === "on",
    adminId: admin.id,
  });
  if (!result.ok) return { error: result.error };
  const userId = String(formData.get("user") ?? "");
  revalidatePath(`/admin/billing/${userId}`);
  return { done: "Refunded. The member has been emailed." };
}
