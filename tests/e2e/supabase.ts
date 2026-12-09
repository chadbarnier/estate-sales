import { expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Helpers for tests that need a real Supabase stack (`npx supabase start`).
 * The service-role key is used only to read emailed codes/links (instead of an inbox),
 * to set up fixtures and to clean up.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const supabaseEnabled = process.env.E2E_AUTH === "1" && Boolean(url && serviceKey);
export const SKIP_REASON = "Set E2E_AUTH=1 with a running Supabase stack to run these tests";

let client: SupabaseClient | undefined;
export function adminClient(): SupabaseClient {
  client ??= createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/** Equivalent of the emailed link/code. Creates the user if needed. */
export async function generateLink(email: string) {
  // Auth rate-limits repeat emails to the same address; wait out the local 1s window.
  await new Promise((r) => setTimeout(r, 1_100));
  const { data, error } = await adminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  return { userId: data.user.id, ...data.properties };
}

/** Signs in through the same /auth/confirm route the email links use. Returns the user id. */
export async function signInAs(page: Page, email: string, next = "/me"): Promise<string> {
  const { hashed_token, userId } = await generateLink(email);
  await page.goto(`/auth/confirm?token_hash=${hashed_token}&type=email&next=${encodeURIComponent(next)}`);
  await expect(page).not.toHaveURL(/\/auth\/error/);
  return userId;
}

export async function deleteUsers(ids: string[]) {
  for (const id of ids) await adminClient().auth.admin.deleteUser(id);
}

/** An access token for a user, for calling the API directly as them (like the browser would). */
export async function accessTokenFor(email: string): Promise<string> {
  const { email_otp } = await generateLink(email);
  const anon = createClient(url!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await anon.auth.verifyOtp({ email, token: email_otp, type: "email" });
  if (error || !data.session) throw error ?? new Error("no session");
  return data.session.access_token;
}
