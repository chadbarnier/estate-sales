import { expect, test, type Page } from "@playwright/test";
import { SKIP_REASON, adminClient, deleteUsers, signInAs, supabaseEnabled, uniqueEmail } from "./supabase";

/**
 * Milestone 5 acceptance, with the built-in fake billing provider (decision 60):
 * - tier changes from billing events show in the app within a minute;
 * - cancelling takes no more than 2 clicks from /me;
 * - a failed payment shows the grace banner, and the account goes free when retries run out;
 * - monthly → yearly with proration.
 * Exact time boundaries (grace end, cancel at period end) are in supabase/tests/50_memberships.sql.
 */

test.describe("memberships", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const users: string[] = [];
  test.afterAll(async () => deleteUsers(users));

  /** A different valid test card per checkout, so the one-trial-per-card rule doesn't link tests together. */
  function uniqueCard(): string {
    const body = `4${String(Date.now()).slice(-9)}${Math.floor(Math.random() * 1e5)
      .toString()
      .padStart(5, "0")}`;
    for (let check = 0; check < 10; check++) {
      const digits = body + check;
      let sum = 0;
      for (let i = 0; i < digits.length; i++) {
        let d = Number(digits[digits.length - 1 - i]);
        if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
        sum += d;
      }
      if (sum % 10 === 0) return digits;
    }
    throw new Error("unreachable");
  }

  /** Runs a test-portal tool and waits for it to finish. */
  async function tool(page: Page, name: string) {
    await page.getByTestId(`tool-${name}`).click();
    await expect(page).toHaveURL(new RegExp(`/billing/test/portal\\?(done=${name}|error=)`));
    // WebKit reports the new URL before the redirected page has rendered; navigating away then
    // interrupts it. Wait for the page itself.
    if (page.url().includes("done=")) await expect(page.getByTestId("tool-done")).toBeVisible();
    await page.waitForLoadState("load");
  }

  async function subscribe(page: Page, plan: "annual" | "monthly", promo?: string) {
    await page.goto(`/membership?plan=${plan}`);
    if (promo) {
      await page.getByText("Have a code?").click();
      await page.getByLabel("Promo code").fill(promo);
    }
    await page.getByTestId("start-membership").click();
    await expect(page).toHaveURL(/\/billing\/test\/checkout\//);
    await expect(page.getByTestId("test-mode")).toBeVisible();
    await page.getByLabel("Card number").fill(uniqueCard());
    await page.getByTestId("pay").click();
    await expect(page).toHaveURL(/\/membership\/welcome/);
  }

  test("guests see plans, the sign-up terms and the refund policy", async ({ page }) => {
    await page.goto("/membership");
    await expect(page.getByRole("heading", { name: "Membership" })).toBeVisible();
    await expect(page.getByTestId("start-membership")).toHaveText("Start 14-day free trial");
    await expect(page.getByTestId("membership-terms")).toContainText(
      "then A$79 a year. Renews each year until you cancel.",
    );
    await page.getByText("Monthly").first().click();
    await expect(page.getByTestId("membership-terms")).toContainText("then A$8 a month. Renews each month");
    await expect(page.getByTestId("membership-terms")).not.toContainText("GST"); // decision 61
    await page.goto("/refunds");
    await expect(page.getByRole("heading", { name: "Refunds if you change your mind" })).toBeVisible();
    await expect(page.getByText("within 14 days of being charged")).toBeVisible();
  });

  test("the webhook refuses unsigned events", async ({ request }) => {
    const res = await request.post("/api/stripe/webhook", {
      data: { id: "evt_forged", object: "event", type: "customer.subscription.created", data: { object: {} } },
      headers: { "stripe-signature": "t=1,v1=forged" },
    });
    expect(res.status()).toBe(400);
  });

  test("subscribing turns paid features on within a minute, and cancelling takes two clicks", async ({ page }) => {
    users.push(await signInAs(page, uniqueEmail("member-sub"), "/me"));
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "none");
    await page.goto("/sales?q=chair");
    await expect(page.getByTestId("item-search-upsell")).toBeVisible(); // free: upgrade prompt

    const started = Date.now();
    await subscribe(page, "annual");
    await expect(page.getByTestId("welcome-trial")).toContainText("Your free trial runs until");
    await page.goto("/me");
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "trialing");
    await page.goto("/sales?q=chair");
    await expect(page.getByTestId("item-search-upsell")).toHaveCount(0); // paid: no prompt
    expect(Date.now() - started).toBeLessThan(60_000);

    // Click 1: Manage membership. Click 2: Cancel membership.
    await page.goto("/me");
    await page.getByTestId("manage-membership").click();
    await expect(page).toHaveURL(/\/billing\/test\/portal/);
    await page.getByTestId("cancel-membership").click();
    await expect(page).toHaveURL(/\/me\/membership\/cancelled/);
    await expect(page.getByRole("heading", { name: "Your membership is cancelled" })).toBeVisible();
    await expect(page.getByTestId("features-until")).toContainText("You keep member features until");

    // Undo with one tap.
    await page.getByTestId("keep-membership").click();
    await expect(page).toHaveURL(/\/me\?kept=1/);
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "trialing");

    // The direct "Cancel membership" link is also two clicks.
    await page.getByTestId("cancel-membership-link").click();
    await expect(page.getByTestId("confirm-cancel")).toBeVisible();
    await page.getByTestId("confirm-cancel").getByTestId("cancel-membership").click();
    await expect(page).toHaveURL(/\/me\/membership\/cancelled/);

    // The trial runs out while cancelled: the membership ends without a charge.
    await page.goto("/billing/test/portal");
    await tool(page, "renew");
    await page.goto("/me");
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "ended");
  });

  test("a failed payment shows the grace banner; when retries run out the account is free", async ({ page }) => {
    users.push(await signInAs(page, uniqueEmail("member-fail"), "/me"));
    await subscribe(page, "annual");
    await page.goto("/billing/test/portal");
    await tool(page, "end_trial");
    await expect(page.getByTestId("portal-status")).toHaveText("Active");
    await expect(page.getByTestId("receipts")).toContainText("A$79");

    await tool(page, "payment_fails");
    await page.goto("/me");
    await expect(page.getByTestId("payment-problem")).toContainText("We couldn't take your payment");
    await expect(page.getByTestId("payment-banner")).toBeVisible();
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "past_due");
    await page.goto("/sales?q=chair");
    await expect(page.getByTestId("item-search-upsell")).toHaveCount(0); // still paid in the grace period

    await page.goto("/billing/test/portal");
    await tool(page, "retries_run_out");
    await page.goto("/me");
    await expect(page.getByTestId("membership-card")).toHaveAttribute("data-state", "ended");
    await expect(page.getByTestId("payment-banner")).toHaveCount(0);
    await page.goto("/sales?q=chair");
    await expect(page.getByTestId("item-search-upsell")).toBeVisible();
  });

  test("a new card ends the grace period", async ({ page }) => {
    users.push(await signInAs(page, uniqueEmail("member-card"), "/me"));
    await subscribe(page, "monthly");
    await page.goto("/billing/test/portal");
    await tool(page, "end_trial");
    await tool(page, "payment_fails");
    await expect(page.getByTestId("portal-status")).toContainText("Payment due");
    await page.getByTestId("update-card").click();
    await expect(page.getByTestId("tool-done")).toHaveText("Card updated.");
    await expect(page.getByTestId("portal-status")).toHaveText("Active");
  });

  test("monthly members can switch to yearly, paying the rest of the year after a credit", async ({ page }) => {
    users.push(await signInAs(page, uniqueEmail("member-switch"), "/me"));
    await subscribe(page, "monthly");
    await page.goto("/billing/test/portal");
    await tool(page, "end_trial");
    await page.getByTestId("switch-yearly").click();
    await expect(page).toHaveURL(/\/me\/membership\/switch/);
    await expect(page.getByTestId("test-mode")).toBeVisible();
    // Switching straight after paying: the whole month is credited (A$8), so A$71 is due.
    await expect(page.getByTestId("due-today")).toHaveText("A$71");
    await page.getByTestId("confirm-switch").click();
    await expect(page).toHaveURL(/\/me\?switched=1/);
    await expect(page.getByTestId("membership-card")).toContainText("Yearly");
    await page.goto("/billing/test/portal");
    await expect(page.getByTestId("switch-yearly")).toHaveCount(0); // no yearly → monthly
  });

  test("a promo code replaces the trial; one code per account", async ({ page }, testInfo) => {
    const code = `E2E${testInfo.project.name.slice(0, 3).toUpperCase()}${Date.now().toString(36).toUpperCase()}`.slice(
      0,
      30,
    );
    const { error } = await adminClient()
      .from("promo_codes")
      .insert({ code, kind: "goodwill", free_months: 3, expires_on: "2099-01-01", max_uses: 5 });
    expect(error).toBeNull();
    users.push(await signInAs(page, uniqueEmail("member-promo"), "/me"));

    await page.goto("/membership");
    await page.getByText("Have a code?").click();
    await page.getByLabel("Promo code").fill("NOT-A-CODE");
    await page.getByTestId("start-membership").click();
    await expect(page.getByRole("alert").filter({ hasText: "That code isn't valid" })).toBeVisible();

    await subscribe(page, "annual", code.toLowerCase());
    const { data } = await adminClient().from("promo_codes").select("uses").eq("code", code).single();
    expect(data?.uses).toBe(1);
    await adminClient().from("promo_codes").delete().eq("code", code);
  });
});
