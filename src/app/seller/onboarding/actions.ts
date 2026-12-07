"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import { errorState, formValues, getOne, type FormState } from "@/lib/forms";
import { fieldErrors } from "@/lib/listing/schemas";
import { AU_STATES } from "@/lib/listing/options";
import { todayIn } from "@/lib/time";
import { isOnboardingStep, nextOnboardingStep, normaliseAuMobile, type OnboardingStep } from "@/lib/seller/onboarding";
import type { Database } from "@/lib/supabase/database.types";

type SellerUpdate = Database["public"]["Tables"]["seller_profiles"]["Update"];

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Please keep this under ${max} characters.` })
    .optional()
    .transform((v) => (v ? v : null));

const yesNo = z.enum(["yes", "no"], { error: "Please choose yes or no, or skip this question." });

const schemas = {
  "about-you": z.object({
    display_name: optional(80),
    mobile: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return null;
        const m = normaliseAuMobile(v);
        if (!m)
          ctx.addIssue({ code: "custom", message: "Please enter an Australian mobile number, like 0412 345 678." });
        return m;
      }),
  }),
  reason: z
    .object({
      sale_reason: z.enum(["loss", "care", "downsizing", "moving", "other"], {
        error: "Please choose one, or skip this question.",
      }),
      reason_other: optional(200),
    })
    .transform((v) => ({ ...v, reason_other: v.sale_reason === "other" ? v.reason_other : null })),
  card: z
    .object({
      care_card_opt_in: yesNo,
      card_recipient_name: optional(120),
      line1: optional(120),
      line2: optional(120),
      suburb: optional(80),
      state: z
        .enum(AU_STATES)
        .optional()
        .or(z.literal("").transform(() => undefined)),
      postcode: optional(4),
      loved_one_first_name: optional(60),
    })
    .superRefine((v, ctx) => {
      if (v.care_card_opt_in !== "yes") return;
      if (!v.card_recipient_name)
        ctx.addIssue({ code: "custom", path: ["card_recipient_name"], message: "Who should we address the card to?" });
      if (!v.line1) ctx.addIssue({ code: "custom", path: ["line1"], message: "Please enter the street address." });
      if (!v.suburb) ctx.addIssue({ code: "custom", path: ["suburb"], message: "Please enter the suburb." });
      if (!v.state) ctx.addIssue({ code: "custom", path: ["state"], message: "Please choose the state." });
      if (!v.postcode || !/^\d{4}$/.test(v.postcode))
        ctx.addIssue({ code: "custom", path: ["postcode"], message: "Postcodes have 4 numbers." });
    }),
  "move-in": z.object({
    move_in_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Please choose a date, or skip this question." }),
  }),
  property: z.object({
    sale_suburb: optional(80),
    sale_postcode: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || /^\d{4}$/.test(v), { error: "Postcodes have 4 numbers." })
      .transform((v) => v || null),
  }),
  timing: z.object({
    sale_timing: z.enum(["this_month", "next_month", "not_sure"], {
      error: "Please choose one, or skip this question.",
    }),
  }),
  helpers: z.object({ helpers_expected: yesNo }),
  call: z.object({ concierge_requested: yesNo, concierge_preferred_time: optional(120) }),
} satisfies Record<OnboardingStep, z.ZodType>;

export async function saveOnboardingStep(step: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!isOnboardingStep(step)) redirect("/seller/onboarding");
  const user = await requireUser(`/seller/onboarding/${step}`);
  const supabase = await createClient();
  const values = formValues(formData);

  // The row exists from the first screen on, even if every question is skipped.
  const { error: ensureError } = await supabase
    .from("seller_profiles")
    .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  if (ensureError) return errorState({}, values, "We couldn't save that just now. Please try again.");

  if (getOne(values, "intent") !== "skip") {
    const parsed = schemas[step].safeParse(values);
    if (!parsed.success) return errorState(fieldErrors(parsed.error), values);
    const data = parsed.data as Record<string, unknown>;

    if (step === "about-you") {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: data.display_name as string | null, mobile: data.mobile as string | null })
        .eq("id", user.id);
      if (error) return errorState({}, values, "We couldn't save that just now. Please try again.");
    } else {
      const update = toSellerUpdate(step, data);
      if (update && "move_in_date" in update && update.move_in_date && update.move_in_date <= todayIn()) {
        return errorState({ move_in_date: "Please choose a date after today." }, values);
      }
      const { error } = await supabase.from("seller_profiles").update(update).eq("user_id", user.id);
      if (error) return errorState({}, values, "We couldn't save that just now. Please try again.");
    }
  }

  const [{ data: profile }, settings] = await Promise.all([
    supabase.from("seller_profiles").select("sale_reason").eq("user_id", user.id).single(),
    getSettings(),
  ]);
  const next = nextOnboardingStep(step, {
    saleReason: profile?.sale_reason ?? null,
    conciergeEnabled: settings.conciergeEnabled,
  });

  revalidatePath("/seller", "layout");
  if (next) redirect(`/seller/onboarding/${next}`);

  await supabase
    .from("seller_profiles")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("onboarding_completed_at", null);
  redirect("/seller");
}

function toSellerUpdate(step: Exclude<OnboardingStep, "about-you">, d: Record<string, unknown>): SellerUpdate {
  switch (step) {
    case "reason":
      return { sale_reason: d.sale_reason as string, reason_other: d.reason_other as string | null };
    case "card": {
      const yes = d.care_card_opt_in === "yes";
      return {
        care_card_opt_in: yes,
        card_recipient_name: yes ? (d.card_recipient_name as string) : null,
        card_postal_address: yes
          ? { line1: d.line1, line2: d.line2, suburb: d.suburb, state: d.state, postcode: d.postcode }
          : null,
        loved_one_first_name: yes ? (d.loved_one_first_name as string | null) : null,
      } as SellerUpdate;
    }
    case "move-in":
      return { move_in_date: d.move_in_date as string };
    case "property":
      return { sale_suburb: d.sale_suburb as string | null, sale_postcode: d.sale_postcode as string | null };
    case "timing":
      return { sale_timing: d.sale_timing as string };
    case "helpers":
      return { helpers_expected: d.helpers_expected === "yes" };
    case "call":
      return {
        concierge_requested: d.concierge_requested === "yes",
        concierge_preferred_time:
          d.concierge_requested === "yes" ? (d.concierge_preferred_time as string | null) : null,
      };
  }
}

// --- Mobile verification (Supabase Auth phone change → SMS code) ---

export type MobileState = { status: "idle" | "sent" | "verified" } | { status: "error"; message: string };

export async function sendMobileCode(_prev: MobileState): Promise<MobileState> {
  const user = await requireUser("/seller/onboarding/about-you");
  const mobile = user.profile?.mobile;
  if (!mobile) return { status: "error", message: "Please save your mobile number first." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ phone: mobile });
  if (error) {
    return {
      status: "error",
      message:
        error.status === 429
          ? "We've sent a few codes already. Please wait a minute and try again."
          : "We couldn't send a code to that number. Please check it and try again.",
    };
  }
  return { status: "sent" };
}

export async function verifyMobileCode(_prev: MobileState, formData: FormData): Promise<MobileState> {
  const user = await requireUser("/seller/onboarding/about-you");
  const mobile = user.profile?.mobile;
  const token = String(formData.get("token") ?? "").trim();
  if (!mobile) return { status: "error", message: "Please save your mobile number first." };
  if (!/^\d{6}$/.test(token)) return { status: "error", message: "The code is the 6 numbers in the text message." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ phone: mobile, token, type: "phone_change" });
  // Only mark verified if Auth now holds exactly the number saved on the profile.
  if (error || !data.user?.phone || `+${data.user.phone.replace(/^\+/, "")}` !== mobile) {
    return { status: "error", message: "That code didn't work. It may have expired. You can ask for a new one." };
  }

  // mobile_verified is system-managed (users can't set it), so the server sets it after checking.
  const { error: updateError } = await createAdminClient()
    .from("profiles")
    .update({ mobile_verified: true })
    .eq("id", user.id)
    .eq("mobile", mobile);
  if (updateError) return { status: "error", message: "We couldn't save that just now. Please try again." };

  revalidatePath("/seller/onboarding/about-you");
  return { status: "verified" };
}
