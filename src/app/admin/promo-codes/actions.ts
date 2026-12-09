"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { normalizePromoCode } from "@/lib/billing/checkout";
import { createClient } from "@/lib/supabase/server";

export type PromoState = { error?: string; done?: string } | undefined;

/** Create a code: free months only, an end date, optional cap on uses (M5 plan, "Promo codes"). */
export async function createPromoCode(_prev: PromoState, formData: FormData): Promise<PromoState> {
  const admin = await requireAdmin("/admin/promo-codes");
  const code = normalizePromoCode(String(formData.get("code") ?? ""));
  if (!code || !/^[A-Z0-9-]{3,30}$/.test(code)) return { error: "Use 3 to 30 letters, numbers or dashes." };
  const freeMonths = Number(formData.get("months"));
  if (!Number.isInteger(freeMonths) || freeMonths < 1 || freeMonths > 12)
    return { error: "Free months must be 1 to 12." };
  const expiresOn = String(formData.get("ends") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) return { error: "Choose an end date." };
  const maxRaw = String(formData.get("max") ?? "").trim();
  const maxUses = maxRaw ? Number(maxRaw) : null;
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1))
    return { error: "Most uses must be a whole number." };
  const kind = String(formData.get("kind") ?? "goodwill");
  if (!["partner", "sale", "goodwill"].includes(kind)) return { error: "Choose a kind." };
  const note =
    String(formData.get("note") ?? "")
      .trim()
      .slice(0, 200) || null;

  const supabase = await createClient();
  const { error } = await supabase.from("promo_codes").insert({
    code,
    kind,
    free_months: freeMonths,
    expires_on: expiresOn,
    max_uses: maxUses,
    note,
    created_by: admin.id,
  });
  if (error?.code === "23505") return { error: "That code already exists." };
  if (error) return { error: "Couldn't create the code." };
  await supabase.from("admin_audit").insert({
    admin_id: admin.id,
    action: "promo.create",
    target: code,
    data: { free_months: freeMonths, expires_on: expiresOn, max_uses: maxUses },
  });
  revalidatePath("/admin/promo-codes");
  return { done: `Created ${code}.` };
}

export async function setPromoActive(formData: FormData) {
  const admin = await requireAdmin("/admin/promo-codes");
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "1";
  const supabase = await createClient();
  await supabase.from("promo_codes").update({ active }).eq("id", id);
  await supabase
    .from("admin_audit")
    .insert({ admin_id: admin.id, action: active ? "promo.resume" : "promo.pause", target: id });
  revalidatePath("/admin/promo-codes");
}
