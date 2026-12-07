"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { errorState, formValues, getOne, type FormState } from "@/lib/forms";
import { sendEmail } from "@/lib/email/send";
import { HelperInviteEmail, helperInviteSubject } from "@/lib/email/templates/helper-invite";
import { siteConfig } from "@/lib/site";
import { getSettings } from "@/lib/settings";
import { isUuid } from "@/lib/seller/data";

const helpersPath = (saleId: string) => `/seller/sales/${saleId}/helpers`;

const HINT_MESSAGES: Record<string, string> = {
  own_email: "That's your own email address.",
  already_helping: "They're already helping with this sale.",
  helpers_max: "This sale has as many helpers as it can have.",
};

/** Creates (or renews) an invite and emails the link. The token is only ever stored hashed. */
async function invite(saleId: string, email: string, purpose: "help" | "review") {
  const user = await requireUser(helpersPath(saleId));
  const supabase = await createClient();
  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.rpc("invite_helper", { p_sale_id: saleId, p_email: email, p_token: token });
  if (error) {
    return {
      ok: false as const,
      message: (error.hint && HINT_MESSAGES[error.hint]) || "We couldn't send that invite. Please try again.",
    };
  }
  const [{ data: sale }, settings] = await Promise.all([
    supabase.from("sales").select("title").eq("id", saleId).single(),
    getSettings(),
  ]);
  const site = siteConfig();
  const inviterName = user.profile?.display_name?.trim() || "A family member";
  const saleTitle = sale?.title || "a family sale";
  const result = await sendEmail({
    // Recorded against the inviter: the person invited may not have an account yet.
    userId: user.id,
    to: email,
    type: "helper_invite",
    subject: helperInviteSubject(inviterName, saleTitle),
    payload: { sale_id: saleId },
    react: HelperInviteEmail({
      appName: site.name,
      inviterName,
      saleTitle,
      inviteUrl: `${site.url}/invite/${token}`,
      expiresDays: settings.helperInviteDays,
      purpose,
    }),
  });
  if (result.status === "failed") {
    return { ok: false as const, message: "The invite is saved but the email didn't go. Please try sending it again." };
  }
  return { ok: true as const };
}

const emailSchema = z.string().trim().toLowerCase().email({ error: "Please enter an email address." }).max(254);

export async function inviteHelper(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!isUuid(saleId)) redirect("/seller");
  const values = formValues(formData);
  const parsed = emailSchema.safeParse(getOne(values, "email") ?? "");
  if (!parsed.success) return errorState({ email: parsed.error.issues[0]!.message }, values);
  const purpose = getOne(values, "purpose") === "review" ? "review" : "help";
  const r = await invite(saleId, parsed.data, purpose);
  if (!r.ok) return errorState({ email: r.message }, values);
  revalidatePath(helpersPath(saleId));
  redirect(`${helpersPath(saleId)}?sent=1`);
}

export async function resendInvite(saleId: string, email: string) {
  if (!isUuid(saleId)) redirect("/seller");
  const r = await invite(saleId, email, "help");
  revalidatePath(helpersPath(saleId));
  redirect(`${helpersPath(saleId)}?${r.ok ? "sent=1" : "error=1"}`);
}

export async function removeHelper(saleId: string, email: string) {
  if (!isUuid(saleId)) redirect("/seller");
  await requireUser(helpersPath(saleId));
  const supabase = await createClient();
  await supabase.rpc("remove_helper", { p_sale_id: saleId, p_email: email });
  revalidatePath(helpersPath(saleId));
  redirect(helpersPath(saleId));
}

/** A helper stops helping. */
export async function leaveSale(saleId: string) {
  if (!isUuid(saleId)) redirect("/seller");
  const user = await requireUser("/seller");
  const supabase = await createClient();
  await supabase.rpc("remove_helper", { p_sale_id: saleId, p_email: user.email ?? "" });
  revalidatePath("/seller", "layout");
  redirect("/seller");
}

export type AcceptState = { status: "idle" } | { status: "error"; message: string };

const ACCEPT_MESSAGES: Record<string, string> = {
  invalid: "This invite is no longer valid. Please ask for a new one.",
  expired: "This invite has expired. Please ask for a new one.",
  wrong_email: "This invite was sent to a different email address. Please sign in with that address.",
  own_sale: "You already run this sale.",
};

export async function acceptInvite(token: string, _prev: AcceptState): Promise<AcceptState> {
  await requireUser(`/invite/${token}`);
  const supabase = await createClient();
  const { data: saleId, error } = await supabase.rpc("accept_helper_invite", { p_token: token });
  if (error || !saleId) {
    return {
      status: "error",
      message: (error?.hint && ACCEPT_MESSAGES[error.hint]) || "That didn't work. Please try again.",
    };
  }
  revalidatePath("/seller", "layout");
  redirect(`/seller/sales/${saleId}/edit/rooms`);
}
