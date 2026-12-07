"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email/send";
import { ListingReviewEmail, listingReviewSubject, type ReviewOutcome } from "@/lib/email/templates/listing-review";
import { siteConfig } from "@/lib/site";
import { REVIEW_CHECKLIST } from "@/lib/admin/review";
import type { Sale } from "@/lib/supabase/types";

export type ReviewState = { status: "idle" } | { status: "error"; message: string };

const NOTIFICATION_TYPES: Record<ReviewOutcome, string> = {
  approve: "listing_approved",
  request_changes: "listing_changes_requested",
  reject: "listing_rejected",
};

export async function reviewSaleAction(saleId: string, _prev: ReviewState, formData: FormData): Promise<ReviewState> {
  await requireAdmin();
  const outcome = formData.get("decision") as ReviewOutcome;
  if (!["approve", "request_changes", "reject"].includes(outcome))
    return { status: "error", message: "Choose an action." };
  const message = String(formData.get("message") ?? "").trim();
  const checklist = Object.fromEntries(REVIEW_CHECKLIST.map((c) => [c.key, formData.get(c.key) === "on"]));

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_sale", {
    p_sale_id: saleId,
    p_action: outcome,
    p_message: message,
    p_checklist: checklist,
  });
  const sale = data as Sale | null;
  if (error || !sale) {
    return {
      status: "error",
      message: error?.code === "22023" ? error.message : "That didn't save. Please try again.",
    };
  }

  // Email the seller. The address lives in auth only, so look it up with the service role.
  const admin = createAdminClient();
  const [{ data: owner }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(sale.owner_id),
    admin.from("profiles").select("display_name").eq("id", sale.owner_id).single(),
  ]);
  let emailStatus = "failed";
  if (owner.user?.email) {
    const site = siteConfig();
    const result = await sendEmail({
      userId: sale.owner_id,
      to: owner.user.email,
      type: NOTIFICATION_TYPES[outcome],
      subject: listingReviewSubject(outcome, sale.title ?? "your sale"),
      payload: { sale_id: sale.id },
      react: ListingReviewEmail({
        outcome,
        appName: site.name,
        firstName: profile?.display_name?.split(" ")[0] ?? null,
        saleTitle: sale.title ?? "your sale",
        message: message || null,
        dashboardUrl: `${site.url}/seller`,
        revealHours: sale.address_reveal_hours,
      }),
    });
    emailStatus = result.status;
  }

  revalidatePath("/admin", "layout");
  redirect(`/admin/review?done=${outcome}&email=${emailStatus}`);
}

export async function completeCareTask(taskId: string, formData: FormData) {
  await requireAdmin();
  const dollars = String(formData.get("cost") ?? "").replace(/[$,\s]/g, "");
  const cost = dollars ? Math.round(Number(dollars) * 100) : null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const supabase = await createClient();
  await supabase
    .from("care_tasks")
    .update({ status: "done", cost_cents: Number.isFinite(cost) ? cost : null, ...(notes ? { notes } : {}) })
    .eq("id", taskId)
    .eq("status", "todo");
  revalidatePath("/admin", "layout");
}
