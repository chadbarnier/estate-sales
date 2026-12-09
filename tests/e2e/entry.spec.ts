import { expect, test, type Page } from "@playwright/test";
import { SKIP_REASON, adminClient, deleteUsers, signInAs, supabaseEnabled, uniqueEmail } from "./supabase";
import { deleteSales, makeAdmin, makePublishedSale, makeSeller } from "./fixtures";

/**
 * Milestone 6 acceptance (the 50-concurrent-bookings check is in supabase/tests/concurrency.sh):
 * - door mode lets 20 people in offline and syncs with no duplicates, even when sent twice;
 * - a buyer can check in, move to a later time with room, or cancel, and the door list updates
 *   within 10 seconds;
 * - roll call offers early birds only when the time has room (rules in tests/unit/entry.test.ts);
 * - no buyer copy says "strike" or "penalty" (tests/unit/entry.test.ts).
 */

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = (i: number) =>
  `E${CODE_CHARS[Math.floor(i / CODE_CHARS.length) % CODE_CHARS.length]}${CODE_CHARS[i % CODE_CHARS.length]}${CODE_CHARS[(i * 7) % CODE_CHARS.length]}`;

async function newUser(tag: string, name: string) {
  const { data, error } = await adminClient().auth.admin.createUser({ email: uniqueEmail(tag), email_confirm: true });
  if (error) throw error;
  await adminClient().from("profiles").update({ display_name: name }).eq("id", data.user.id);
  return data.user.id;
}

/** A public sale with booked times; returns the day and its times in order. */
async function entrySale(ownerId: string, title: string, opensInMs: number, day: Record<string, unknown> = {}) {
  const sale = await makePublishedSale(ownerId, {
    title,
    street: `${Math.floor(Math.random() * 90) + 10} Quoll Street`,
    opensInMs,
    // Sales opening a day ahead get tidy times; door tests need an opening exactly a few minutes ago.
    tidy: opensInMs > 3600_000,
  });
  const db = adminClient();
  const { data: d } = await db.from("sale_days").select("id, opens_at").eq("sale_id", sale.id).single();
  await db
    .from("sale_days")
    .update({
      booked_entry_until: new Date(new Date(d!.opens_at).getTime() + 2 * 3600_000).toISOString(),
      walk_ins: true,
      ...day,
    })
    .eq("id", d!.id);
  const { error } = await db.rpc("generate_slots", { p_sale_day_id: d!.id });
  if (error) throw error;
  const { data: slots } = await db
    .from("slots")
    .select("id, starts_at, capacity")
    .eq("sale_day_id", d!.id)
    .order("starts_at");
  return { sale, dayId: d!.id as string, slots: slots! };
}

async function addBooking(saleId: string, slotId: string, userId: string, i: number, status = "booked") {
  const { data, error } = await adminClient()
    .from("bookings")
    .insert({ sale_id: saleId, slot_id: slotId, user_id: userId, party_size: 1, code: code(i), status })
    .select("id, code")
    .single();
  if (error) throw error;
  return data;
}

test.describe("entry queue", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const users: string[] = [];
  const sales: string[] = [];
  test.afterAll(async () => {
    await deleteSales(sales);
    await deleteUsers(users);
  });

  test("a buyer books a time, moves it later, and cancels", async ({ page }) => {
    const seller = await newUser("seller6", "Seller");
    users.push(seller);
    await makeSeller(seller);
    // Opens in 20 h: booking is open to free accounts and members' hour has been released.
    const { sale, slots } = await entrySale(seller, "Booking flow sale", 20 * 3600_000);
    sales.push(sale.id);

    const buyer = await signInAs(page, uniqueEmail("buyer6"), `/sales/${sale.slug}`);
    users.push(buyer);
    const pick = page.getByTestId("pick-time");
    await expect(pick.getByRole("heading", { name: /Pick a time/ })).toBeVisible();
    await expect(pick.getByText("Yellow times are members' hour.")).toBeVisible();

    // Adults book; children come free. Asking for more than 2 explains the rule (133).
    await expect(
      pick.getByText("Up to 2 adults per booking. Children are welcome and don't need a place."),
    ).toBeVisible();
    await pick.getByRole("button", { name: "3+", exact: true }).click();
    await expect(pick.getByRole("alert")).toContainText("Ask them to book their own time on the app.");
    await pick.getByRole("button", { name: "2", exact: true }).click();
    await expect(pick.getByTestId("more-adults")).toContainText("Bringing more adults?");
    await pick
      .getByRole("button", { name: /places left/ })
      .nth(1)
      .click();
    await pick.getByRole("button", { name: /^Book .* for 2 adults$/ }).click();

    await expect(page).toHaveURL(/\/me\/bookings\//);
    await expect(page.getByTestId("ticket")).toContainText("Admit 2 adults");
    await expect(page.getByTestId("ticket")).toContainText("Children welcome");
    await expect(page.getByTestId("booking-code")).toHaveText(/^[A-Z2-9]{4}$/);
    await expect(page.getByText("Show this at the door")).toBeVisible();
    await expect(page.getByRole("link", { name: "How estate sales work" })).toBeVisible();
    await expect(page.getByRole("button", { name: "I'm here" })).toHaveCount(0);

    // Running late: About 30 minutes → the first time with room after arriving.
    await page.getByRole("link", { name: "Running late?" }).click();
    await expect(page.getByRole("heading", { name: "How long will you be?" })).toBeVisible();
    await page.getByRole("button", { name: /About 30 minutes/ }).click();
    await page.getByRole("button", { name: /^Move me to / }).click();
    await expect(page).toHaveURL(/\/me\/bookings\/[^/?]+$/);
    const { data: moved } = await adminClient()
      .from("bookings")
      .select("slot_id, status")
      .eq("user_id", buyer)
      .eq("sale_id", sale.id)
      .single();
    expect(moved!.status).toBe("booked");
    expect(slots.findIndex((s) => s.id === moved!.slot_id)).toBeGreaterThan(1);

    // Cancel: never counts.
    await page.getByRole("button", { name: "Can't make it?" }).click();
    await page.getByRole("button", { name: "Cancel my booking" }).click();
    await expect(page.getByRole("heading", { name: "This booking is cancelled" })).toBeVisible();
    const { count } = await adminClient()
      .from("strikes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", buyer);
    expect(count).toBe(0);
  });

  test("a full day offers the waitlist, and a freed place comes as a blocking offer", async ({ page }) => {
    const seller = await newUser("seller6w", "Seller");
    users.push(seller);
    await makeSeller(seller);
    const { sale, dayId, slots } = await entrySale(seller, "Waitlist sale", 20 * 3600_000, {
      booked_entry_until: null,
    });
    sales.push(sale.id);
    // Two times, both full.
    const db = adminClient();
    await db.from("slots").delete().eq("sale_day_id", dayId).not("id", "in", `(${slots[0]!.id},${slots[1]!.id})`);
    await db.from("slots").update({ capacity: 1 }).eq("sale_day_id", dayId);
    const a = await newUser("full-a", "Ann");
    const b = await newUser("full-b", "Bo");
    users.push(a, b);
    const freed = await addBooking(sale.id, slots[0]!.id, a, 1);
    await addBooking(sale.id, slots[1]!.id, b, 2);

    const buyer = await signInAs(page, uniqueEmail("wait6"), `/sales/${sale.slug}`);
    users.push(buyer);
    await page.getByTestId("pick-time").getByRole("button", { name: "1", exact: true }).click();
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByTestId("on-waitlist")).toContainText("1st in line");

    // Ann can't come: her place is offered to the line.
    await db
      .from("bookings")
      .update({ status: "cancelled", cancel_reason: "buyer", cancelled_at: new Date().toISOString() })
      .eq("id", freed.id);
    const { error } = await db.rpc("offer_freed_places", { p_slot_id: slots[0]!.id });
    expect(error).toBeNull();

    await page.goto("/me/bookings");
    const dialog = page.getByTestId("offer-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "A place came up" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /^Take / }).click();
    await expect(page).toHaveURL(/\/me\/bookings\/[^/]+$/);
    await expect(page.getByTestId("ticket")).toBeVisible();
  });

  test("door mode lets 20 people in offline and syncs with no duplicates", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "One browser is enough for the offline door check");
    test.setTimeout(120_000);
    const seller = await newUser("door6", "Seller");
    users.push(seller);
    await makeSeller(seller);
    // Open now: the first time started 5 minutes ago and holds 40.
    const { sale, dayId, slots } = await entrySale(seller, "Door sale", -5 * 60_000, { slot_capacity: 40 });
    sales.push(sale.id);
    await adminClient().from("slots").update({ capacity: 40, members_only: false }).eq("sale_day_id", dayId);
    const codes: string[] = [];
    for (let i = 0; i < 20; i++) {
      const u = await newUser(`guest${i}`, `Guest ${String(i).padStart(2, "0")}`);
      users.push(u);
      codes.push((await addBooking(sale.id, slots[0]!.id, u, 100 + i)).code);
    }

    const { data: sellerUser } = await adminClient().auth.admin.getUserById(seller);
    await signInAs(page, sellerUser.user!.email!, `/seller/sales/${sale.id}/door/${dayId}`);
    await expect(page.getByTestId("door-row")).toHaveCount(20);

    const sent: unknown[] = [];
    page.on("request", (r) => {
      if (r.url().includes(`/api/door/${dayId}/sync`) && r.method() === "POST") sent.push(r.postDataJSON());
    });

    await context.setOffline(true);
    await expect(page.getByTestId("offline-banner")).toBeVisible({ timeout: 15_000 });
    for (const c of codes) {
      const row = page.locator(`[data-testid="door-row"][data-code="${c}"]`);
      await row.getByRole("button").first().click();
      await row.getByRole("button", { name: "It matches · let them in" }).click();
      await expect(row.getByText("Inside")).toBeVisible();
    }
    await expect(page.getByTestId("offline-banner")).toContainText("20 taps saved on this phone");

    await context.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toBeHidden({ timeout: 20_000 });
    await expect(page.getByText("waiting to send")).toHaveCount(0, { timeout: 20_000 });

    const db = adminClient();
    const admitted = await db
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .eq("sale_id", sale.id)
      .eq("status", "admitted");
    expect(admitted.count).toBe(20);
    const events = await db.from("door_events").select("*", { count: "exact", head: true }).eq("sale_day_id", dayId);
    expect(events.count).toBe(20);

    // The same taps sent again (a retry after a dropped reply) change nothing.
    const body = sent.find((x) => (x as { events: unknown[] }).events.length === 20);
    expect(body).toBeTruthy();
    const again = await page.request.post(`/api/door/${dayId}/sync`, { data: body });
    expect(again.ok()).toBeTruthy();
    const after = await db.from("door_events").select("*", { count: "exact", head: true }).eq("sale_day_id", dayId);
    expect(after.count).toBe(20);
    const stillAdmitted = await db
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .eq("sale_id", sale.id)
      .eq("status", "admitted");
    expect(stillAdmitted.count).toBe(20);
  });

  test("the door list shows a buyer's \"I'm here\" within 10 seconds, with early birds", async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "One browser is enough for the live door check");
    test.setTimeout(90_000);
    const seller = await newUser("door6b", "Seller");
    users.push(seller);
    await makeSeller(seller);
    const { sale, dayId, slots } = await entrySale(seller, "Live door sale", -5 * 60_000);
    sales.push(sale.id);
    await adminClient().from("slots").update({ members_only: false }).eq("sale_day_id", dayId);

    const doorPage: Page = await (await browser.newContext()).newPage();
    const { data: sellerUser } = await adminClient().auth.admin.getUserById(seller);
    await signInAs(doorPage, sellerUser.user!.email!, `/seller/sales/${sale.id}/door/${dayId}`);

    // A buyer booked for the next time arrives early and taps "I'm here" on their phone.
    const buyerPage: Page = await (await browser.newContext()).newPage();
    const buyerEmail = uniqueEmail("early6");
    const buyer = await signInAs(buyerPage, buyerEmail, "/me");
    users.push(buyer);
    const bk = await addBooking(sale.id, slots[1]!.id, buyer, 300);
    await adminClient().from("profiles").update({ display_name: "Kim Lee" }).eq("id", buyer);
    await buyerPage.goto(`/me/bookings/${bk.id}`);
    await buyerPage.getByRole("button", { name: "I'm here" }).click();
    await expect(buyerPage.locator(".status-pill", { hasText: "Here" })).toBeVisible();

    // The current time has room, so the family sees them as an early bird within 10 seconds.
    const birds = doorPage.getByTestId("early-birds");
    await expect(birds).toContainText("Kim", { timeout: 10_000 });
    await birds.getByRole("button", { name: "Let in now" }).click();
    await expect(birds).toBeHidden();
    await expect
      .poll(
        async () => (await adminClient().from("bookings").select("status, slot_id").eq("id", bk.id).single()).data,
        {
          timeout: 15_000,
        },
      )
      .toEqual({ status: "admitted", slot_id: slots[0]!.id });
  });
});

/**
 * Milestone 6 follow-ups: leaving and who came (133, 134), "Ask for help" instead of phone numbers (132),
 * "After your sale" and Insights (136).
 */
test.describe("entry follow-ups", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const users: string[] = [];
  const sales: string[] = [];
  test.afterAll(async () => {
    await deleteSales(sales);
    await deleteUsers(users);
  });

  test("the door records who came and who left; a buyer can say they've left", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "One browser is enough for the door");
    test.setTimeout(90_000);
    const seller = await newUser("door6l", "Seller");
    users.push(seller);
    await makeSeller(seller);
    const { sale, dayId, slots } = await entrySale(seller, "Leaving sale", -5 * 60_000);
    sales.push(sale.id);
    await adminClient().from("slots").update({ members_only: false }).eq("sale_day_id", dayId);

    const family = await newUser("fam6l", "Pat Family");
    users.push(family);
    const fam = await addBooking(sale.id, slots[0]!.id, family, 400);
    await adminClient().from("bookings").update({ party_size: 2 }).eq("id", fam.id);

    const doorPage = await (await browser.newContext()).newPage();
    const { data: sellerUser } = await adminClient().auth.admin.getUserById(seller);
    await signInAs(doorPage, sellerUser.user!.email!, `/seller/sales/${sale.id}/door/${dayId}`);
    const row = doorPage.locator(`[data-testid="door-row"][data-code="${fam.code}"]`);
    await row.getByRole("button").first().click();
    await expect(row.getByRole("group", { name: "Adults" })).toContainText("2");
    await row.getByRole("button", { name: "More children" }).click();
    await row.getByRole("button", { name: "More children" }).click();
    await row.getByRole("button", { name: "It matches · let them in" }).click();
    await expect(doorPage.getByText("waiting to send")).toHaveCount(0, { timeout: 20_000 });
    await expect(doorPage.getByTestId("house-inside")).toContainText("2 adults and 2 children");
    await row.getByRole("button", { name: "They've left" }).click();
    await expect(row.locator(".status-pill")).toHaveText("Left");
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("bookings")
              .select("arrived_adults, arrived_kids, left_at")
              .eq("id", fam.id)
              .single()
          ).data,
        { timeout: 15_000 },
      )
      .toMatchObject({ arrived_adults: 2, arrived_kids: 2, left_at: expect.any(String) });
    await expect(doorPage.getByTestId("house-inside")).toContainText("0 adults", { timeout: 15_000 });

    // A buyer who's been let in taps "I've left" on their ticket.
    const buyerPage = await (await browser.newContext()).newPage();
    const buyer = await signInAs(buyerPage, uniqueEmail("left6"), "/me");
    users.push(buyer);
    const bk = await addBooking(sale.id, slots[0]!.id, buyer, 401);
    await adminClient()
      .from("bookings")
      .update({ status: "admitted", admitted_at: new Date().toISOString() })
      .eq("id", bk.id);
    await buyerPage.goto("/me/bookings");
    await expect(buyerPage.getByTestId("my-bookings")).toContainText("inside now");
    await buyerPage.goto(`/me/bookings/${bk.id}`);
    await buyerPage.getByRole("button", { name: "I've left" }).click();
    await expect(buyerPage.getByTestId("left-note")).toContainText("Thanks for coming");
    const { data: left } = await adminClient().from("bookings").select("left_at").eq("id", bk.id).single();
    expect(left!.left_at).toBeTruthy();
  });

  test("ask for help in the app, and our reply arrives there", async ({ page, browser }) => {
    test.setTimeout(60_000);
    const person = await signInAs(page, uniqueEmail("help6"), "/help");
    users.push(person);
    const note = `The gate is padlocked ${Math.random().toString(36).slice(2, 8)}`;
    await page.getByLabel("What's happening?").fill(note);
    await page.getByRole("button", { name: "Send to our team" }).click();
    await expect(page.getByTestId("help-sent")).toContainText("We've got your message");
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);

    const adminPage = await (await browser.newContext()).newPage();
    const admin = await signInAs(adminPage, uniqueEmail("help6-admin"), "/me");
    users.push(admin);
    await makeAdmin(admin);
    await adminPage.goto("/admin/help");
    const thread = adminPage.getByTestId("admin-help-thread").filter({ hasText: note });
    await thread.getByLabel("Reply in the app").fill("We've let the family know. They're on their way to the gate.");
    await thread.getByRole("button", { name: "Send reply" }).click();
    // Answered messages leave the waiting list.
    await expect(thread).toHaveCount(0);

    await page.reload();
    const mine = page.getByTestId("help-thread").filter({ hasText: note });
    await expect(mine).toContainText("Our team");
    await expect(mine).toContainText("We've replied");
    const { count } = await adminClient()
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", person)
      .eq("type", "help_reply")
      .eq("channel", "in_app");
    expect(count).toBe(1);
  });

  test("after the sale: the family's summary and our Insights", async ({ page, browser }) => {
    test.setTimeout(60_000);
    const seller = await newUser("after6", "Seller");
    users.push(seller);
    await makeSeller(seller);
    // Opened 8 hours ago and closed 2 hours ago.
    const { sale, slots } = await entrySale(seller, "Finished sale", -8 * 3600_000);
    sales.push(sale.id);
    const opened = new Date(slots[0]!.starts_at).getTime();
    for (let i = 0; i < 3; i++) {
      const u = await newUser(`after6b${i}`, `Guest ${i}`);
      users.push(u);
      const b = await addBooking(sale.id, slots[i]!.id, u, 500 + i);
      if (i < 2) {
        await adminClient()
          .from("bookings")
          .update({
            status: "admitted",
            admitted_at: new Date(opened + i * 900_000).toISOString(),
            left_at: new Date(opened + i * 900_000 + 30 * 60_000).toISOString(),
            arrived_adults: 1,
            arrived_kids: i,
          })
          .eq("id", b.id);
      } else {
        await adminClient()
          .from("bookings")
          .update({ status: "missed", missed_at: new Date().toISOString() })
          .eq("id", b.id);
      }
    }

    const { data: sellerUser } = await adminClient().auth.admin.getUserById(seller);
    await signInAs(page, sellerUser.user!.email!, `/seller/sales/${sale.id}/entry`);
    const summary = page.getByTestId("after-sale");
    await expect(summary).toContainText("After your sale");
    await expect(summary).toContainText("Booked3");
    await expect(summary).toContainText("Came2 (2 adults, 1 child)");
    await expect(summary).toContainText("Didn't come1");
    await expect(summary).toContainText("Average time inside30 minutes");

    const adminPage = await (await browser.newContext()).newPage();
    const admin = await signInAs(adminPage, uniqueEmail("insights6-admin"), "/me");
    users.push(admin);
    await makeAdmin(admin);
    await adminPage.goto("/admin/insights");
    await expect(adminPage.getByRole("heading", { name: "Insights" })).toBeVisible();
    await expect(adminPage.getByTestId("insights-bookings")).toContainText("Came");
    await expect(adminPage.getByTestId("insights-party")).toContainText("Children came");
    await adminPage.goto("/admin/insights?state=VIC&suburb=Nowhere");
    await expect(adminPage.getByTestId("insights-sales")).toContainText("0 sale days");
  });
});
