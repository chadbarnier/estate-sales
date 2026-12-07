"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { postAuthPath } from "@/lib/safe-redirect";
import { emailSchema, otpSchema } from "@/lib/validation/auth";

export type AuthFormState =
  { status: "idle" } | { status: "sent"; email: string } | { status: "error"; message: string; email?: string };

function nextPathFrom(formData: FormData) {
  return postAuthPath(formData.get("next")?.toString(), publicEnv().NEXT_PUBLIC_SITE_URL);
}

/** Step 1: email a sign-in link (and 6-digit code). Creates the account if it doesn't exist yet. */
export async function requestMagicLink(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Please check your email address." };
  }

  const site = publicEnv().NEXT_PUBLIC_SITE_URL;
  // The email template appends this as `next`; keep it a plain path with no query string.
  const next = nextPathFrom(formData).split(/[?#]/)[0];

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { shouldCreateUser: true, emailRedirectTo: `${site}${next}` },
  });

  if (error) {
    const message =
      error.status === 429
        ? "We've sent a few links already. Please wait a minute and try again."
        : "We couldn't send the email just now. Please try again.";
    return { status: "error", message, email: parsed.data };
  }

  return { status: "sent", email: parsed.data };
}

/** Step 2 (optional): type the code instead of tapping the link, e.g. when email opens in another browser. */
export async function verifyEmailCode(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const token = otpSchema.safeParse(formData.get("token"));
  if (!email.success) return { status: "error", message: "Please start again with your email address." };
  if (!token.success) {
    return { status: "error", message: token.error.issues[0]?.message ?? "Check the code.", email: email.data };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token: token.data, type: "email" });
  if (error) {
    return {
      status: "error",
      message: "That code didn't work. It may have expired. You can ask for a new one.",
      email: email.data,
    };
  }

  revalidatePath("/", "layout");
  redirect(nextPathFrom(formData));
}

export async function signInWithGoogle(formData: FormData) {
  const site = publicEnv().NEXT_PUBLIC_SITE_URL;
  const next = nextPathFrom(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${site}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/auth/error?reason=oauth");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
