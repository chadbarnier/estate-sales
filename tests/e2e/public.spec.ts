import { expect, test } from "@playwright/test";
import { isMobile, mainNav } from "./helpers";

test.describe("public pages", () => {
  test("home page renders with the main navigation", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const nav = mainNav(page, testInfo);
    await expect(nav).toBeVisible();
    for (const label of ["Home", "Browse", "Sell", "Account"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  });

  test("navigation moves between sections", async ({ page }, testInfo) => {
    await page.goto("/");
    const nav = mainNav(page, testInfo);
    await nav.getByRole("link", { name: "Browse" }).click();
    await expect(page).toHaveURL(/\/sales$/);
    await expect(page.getByRole("heading", { name: "Browse sales" })).toBeVisible();
    await nav.getByRole("link", { name: "Sell" }).click();
    await expect(page.getByRole("heading", { name: "List your sale free" })).toBeVisible();
  });

  test("pages fit the screen without sideways scrolling", async ({ page }) => {
    for (const path of ["/", "/sales", "/sell", "/login", "/signup"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} overflows horizontally`).toBeLessThanOrEqual(0);
    }
  });

  test("touch targets are at least 44px and body text at least 16px", async ({ page }, testInfo) => {
    test.skip(!isMobile(testInfo), "touch targets are a phone concern");
    await page.goto("/login");
    const targets = page.locator("main a, main button, main input, nav a");
    const count = await targets.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const el = targets.nth(i);
      if (!(await el.isVisible())) continue;
      const box = await el.boundingBox();
      const text = (await el.textContent())?.trim() || (await el.getAttribute("name"));
      // Inline text links inside sentences are exempt (WCAG 2.5.8 inline exception).
      const inline = await el.evaluate((node) => getComputedStyle(node).display === "inline");
      if (inline) continue;
      expect(box?.height ?? 0, `"${text}" is too short`).toBeGreaterThanOrEqual(44);
    }
    const fontSize = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);
  });

  test("web app manifest and service worker assets are served", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
    for (const icon of manifest.icons) {
      expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
    }
    expect((await request.get("/sw.js")).ok()).toBe(true);
  });
});

test.describe("signed-out access", () => {
  for (const path of ["/me", "/me/weekend", "/seller", "/admin"]) {
    test(`${path} sends guests to sign in and back`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    });
  }

  test("login form explains an invalid email", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill("not-an-email");
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("valid email");
  });

  test("login and signup link to each other and keep the destination", async ({ page }) => {
    await page.goto("/login?next=%2Fsales");
    await page.getByRole("link", { name: "Create a free account" }).click();
    await expect(page).toHaveURL(/\/signup\?next=%2Fsales$/);
    await expect(page.getByRole("heading", { name: "Create your free account" })).toBeVisible();
    await page.getByRole("link", { name: "Sign in" }).last().click();
    await expect(page).toHaveURL(/\/login\?next=%2Fsales$/);
  });

  test("an expired or bad email link explains what to do", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=nope&type=email");
    await expect(page).toHaveURL(/\/auth\/error/);
    await expect(page.getByRole("link", { name: "Get a new sign-in link" })).toBeVisible();
  });
});
