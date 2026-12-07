import { expect, test, type Page } from "@playwright/test";
import { isMobile } from "./helpers";
import {
  SKIP_REASON,
  adminClient,
  deleteUsers,
  generateLink,
  signInAs,
  supabaseEnabled,
  uniqueEmail,
} from "./supabase";

// Acceptance (M1): "A user can sign up, sign in and out on mobile and desktop".
test.describe("authentication", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);

  const created: string[] = [];
  test.afterAll(() => deleteUsers(created));

  async function signOut(page: Page, mobile: boolean) {
    if (mobile) {
      await page.getByRole("link", { name: "Account" }).click();
      await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
    } else {
      await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
    }
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  }

  test("sign up with an emailed code, sign out, then sign in with an emailed link", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo.project.name);

    // Sign up
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText(email);

    const { email_otp, userId } = await generateLink(email);
    created.push(userId);
    await page.getByLabel("6-digit code").fill(email_otp);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/me$/);
    await expect(page.getByTestId("account-email")).toHaveText(email);

    // A profile row was created for the new user.
    const { data: profile } = await adminClient().from("profiles").select("role").eq("id", userId).single();
    expect(profile?.role).toBe("user");

    // Sign out
    await signOut(page, isMobile(testInfo));
    await page.goto("/me");
    await expect(page).toHaveURL(/\/login\?next=%2Fme$/);

    // Sign in again with the link from the email, returning to where they were going.
    const { hashed_token } = await generateLink(email);
    await page.goto(`/auth/confirm?token_hash=${hashed_token}&type=email&next=${encodeURIComponent("/sales")}`);
    await expect(page).toHaveURL(/\/sales$/);
    await page.goto("/me");
    await expect(page.getByTestId("account-email")).toHaveText(email);

    // A used link can't be used again.
    await signOut(page, isMobile(testInfo));
    await page.goto(`/auth/confirm?token_hash=${hashed_token}&type=email`);
    await expect(page).toHaveURL(/\/auth\/error/);
  });

  test("admin area is hidden from ordinary users and open to admins", async ({ page }, testInfo) => {
    const userId = await signInAs(page, uniqueEmail(`${testInfo.project.name}-admin`));
    created.push(userId);

    const res = await page.goto("/admin");
    expect(res?.status()).toBe(404);

    await adminClient().from("profiles").update({ role: "admin" }).eq("id", userId);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin", exact: true })).toBeVisible();
  });
});
