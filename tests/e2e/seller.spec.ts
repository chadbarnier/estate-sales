import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { isMobile } from "./helpers";
import { SKIP_REASON, adminClient, deleteUsers, signInAs, supabaseEnabled, uniqueEmail } from "./supabase";
import { isoDateFromToday, makeAdmin, makeSeller, phonePhoto } from "./fixtures";

test.describe("seller onboarding and listing", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const created: string[] = [];
  test.afterAll(() => deleteUsers(created));

  // Acceptance (M2): Choosing "loss of a loved one" + card creates a care task visible in /admin/care.
  test("bereavement onboarding creates a condolence card task for the admin", async ({ page, browser }, testInfo) => {
    const tag = testInfo.project.name;
    const sellerId = await signInAs(page, uniqueEmail(`${tag}-bereaved`), "/seller");
    created.push(sellerId);
    await expect(page).toHaveURL(/\/seller\/onboarding\/about-you$/);

    await page.getByLabel("Your name").fill(`Jane ${tag}`);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "What's prompting your sale?" })).toBeVisible();
    await expect(page.getByText("This is never shown publicly.")).toBeVisible();
    await page.getByLabel("Loss of a loved one").check();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Would you like us to send a card?" })).toBeVisible();
    await page.getByLabel("Yes").check();
    // Saying yes without an address explains what's needed and keeps the answer.
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("Yes")).toBeChecked();

    await page.getByLabel("Name to address it to").fill(`Jane ${tag} and family`);
    await page.getByLabel("Street address").fill("12 Example Road");
    await page.getByLabel("Suburb").fill("Dulwich Hill");
    await page.getByLabel("Postcode").fill("2203");
    await page.getByLabel("Your loved one's first name").fill("Margaret");
    await page.getByRole("button", { name: "Continue" }).click();

    // Remaining questions can all be skipped.
    for (const heading of ["Where is the sale?", "Roughly when would you like", "Is anyone else helping you?"]) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await page.getByRole("button", { name: "Skip this question" }).click();
    }
    await expect(page.getByRole("heading", { name: "Would you like a hand" })).toBeVisible();
    await page.getByLabel("Yes").check();
    await page.getByRole("button", { name: "Finish" }).click();

    // Bereavement mode: gentle copy and help from a person (in the app, no phone numbers) on seller screens.
    await expect(page).toHaveURL(/\/seller$/);
    await expect(page.getByText("We're sorry for your loss.")).toBeVisible();
    const helpBar = page.getByRole("complementary", { name: "Help from a person" });
    await expect(helpBar.getByRole("link", { name: "Ask for help" })).toHaveAttribute("href", "/help");
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText("!");

    // Admin sees the card and the request for a hand in /admin/care.
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminId = await signInAs(adminPage, uniqueEmail(`${tag}-admin`));
    created.push(adminId);
    await makeAdmin(adminId);
    await adminPage.goto("/admin/care");
    const card = adminPage.getByTestId("care-task").filter({ hasText: `Jane ${tag} and family` });
    await expect(card).toContainText("Condolence card");
    await expect(card).toContainText("12 Example Road, Dulwich Hill NSW 2203");
    await expect(card).toContainText("Margaret");
    const hand = adminPage
      .getByTestId("care-task")
      .filter({ hasText: "Set-up help" })
      .filter({ hasText: `Jane ${tag}` });
    await expect(hand).toBeVisible();
    // The team offers help with a message in the app; it arrives on the seller's help page.
    await hand.getByLabel("Message them in the app").fill(`Hello Jane, we're here when you're ready. ${tag}`);
    await hand.getByRole("button", { name: "Send message" }).click();
    await expect(hand).toHaveCount(0);
    await page.goto("/help");
    await expect(page.getByTestId("help-thread").filter({ hasText: tag })).toContainText("Our team");

    // Marking the card done records it.
    await adminPage.reload();
    await card.getByLabel("Cost (A$)").fill("6.50");
    await card.getByRole("button", { name: "Mark done" }).click();
    await expect(adminPage.getByTestId("care-task").filter({ hasText: `Jane ${tag} and family` })).toHaveCount(0);
    const { data: task } = await adminClient()
      .from("care_tasks")
      .select("status, cost_cents, done_by, done_at")
      .eq("seller_id", sellerId)
      .eq("type", "condolence_card")
      .single();
    expect(task).toMatchObject({ status: "done", cost_cents: 650, done_by: adminId });
    await adminContext.close();
  });

  // Acceptance (M2): A seller can create, save, resume and submit a full listing on a phone.
  test("create, save, resume and submit a full listing", async ({ page }, testInfo) => {
    test.skip(!isMobile(testInfo), "phone viewports");
    const sellerId = await signInAs(page, uniqueEmail(`${testInfo.project.name}-lister`), "/seller");
    created.push(sellerId);
    await makeSeller(sellerId);
    await page.goto("/seller");
    await page.getByRole("button", { name: "Start a new sale" }).click();

    // Basics: an empty save explains what's missing.
    await expect(page.getByRole("heading", { name: "Basics" })).toBeVisible();
    await page.getByLabel("Sale title").fill("");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Please check the highlighted answers");
    await expect(page.getByLabel("Sale title")).toHaveAccessibleDescription(/give your sale a title/);

    await page.getByLabel("Sale title").fill("Full house contents: teak furniture and tools");
    await page.getByLabel("Estate sale").check();
    await page.getByLabel("Description").fill("Mid-century teak furniture, a full workshop of tools and kitchenware.");
    await page.getByLabel("Highlight 1").fill("Teak sideboard");
    await page.getByLabel("Furniture").check();
    await page.getByLabel("Tools & workshop").check();
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Dates (discounts are chosen later, in Pricing)
    await expect(page.getByRole("heading", { name: "Dates and hours" })).toBeVisible();
    await page.getByLabel("Date").first().fill(isoDateFromToday(14));
    await page.getByRole("button", { name: "Add another day" }).click();
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Location, then stop for now.
    await expect(page.getByRole("heading", { name: "Location" })).toBeVisible();
    await page.getByLabel("Street address").fill("1 Test Street");
    await page.getByLabel("Suburb").fill("Marrickville");
    await page.getByLabel("Postcode").fill("2204");
    await page.getByRole("button", { name: "Save and finish later" }).click();

    // Resume from the dashboard: it picks up at the first unfinished step (rooms and photos).
    await expect(page).toHaveURL(/\/seller$/);
    const card = page.getByTestId("seller-sale");
    await expect(card).toContainText("Draft");
    await card.getByRole("link", { name: "Continue setting up" }).click();
    await expect(page).toHaveURL(/\/edit\/rooms$/);

    // Which rooms? Two bedrooms, and no garden, makes the checklist.
    await page.getByRole("button", { name: "Fewer bedrooms" }).click();
    await page.getByLabel("Garden or patio").uncheck();
    await page.getByRole("button", { name: /Make my checklist \(\d+ rooms\)/ }).click();
    await expect(page.getByRole("heading", { name: "Photos that bring people in" })).toBeVisible();
    await page.getByRole("link", { name: "Start with the first room" }).click();

    // Lounge: the everything-is-for-sale reminder, three wide photos with GPS data and a standout item.
    await expect(page.getByRole("heading", { name: "Lounge", level: 1 })).toBeVisible();
    await expect(page.getByTestId("all-for-sale-note")).toContainText("Everything in the room is for sale");
    await expect(page.getByText(/not for sale/i)).toHaveCount(0);
    const photo = async (n: number) => ({ name: `IMG_${n}.jpg`, mimeType: "image/jpeg", buffer: await phonePhoto(n) });
    await page.getByLabel("Wide photo").setInputFiles(await Promise.all([1, 2, 3].map(photo)));
    await expect(page.getByTestId("sale-photo")).toHaveCount(3, { timeout: 30_000 });

    await page.getByLabel("Item photo").setInputFiles(await photo(6));
    await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.getByRole("button", { name: "Sideboard", exact: true }).click();
    await expect(page.getByLabel("What is it?")).toHaveValue("Sideboard");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("standout-item")).toContainText("Sideboard");

    await page.getByRole("button", { name: /^Lounge done · next: Dining room/ }).click();

    // Dining room: two more photos makes five across two rooms.
    await expect(page.getByRole("heading", { name: "Dining room", level: 1 })).toBeVisible();
    await page.getByLabel("Wide photo").setInputFiles(await Promise.all([4, 5].map(photo)));
    await expect(page.getByTestId("sale-photo")).toHaveCount(2, { timeout: 30_000 });
    await page.getByRole("button", { name: /^Dining room done/ }).click();
    // The kitchen isn't part of the sale: leave it out, and it's gone from the checklist.
    await expect(page.getByRole("heading", { name: "Kitchen", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Leave this room out of the sale" }).click();
    await expect(page).toHaveURL(/\/edit\/rooms$/);
    await expect(page.getByTestId("room-row").filter({ hasText: "Kitchen" })).toHaveCount(0);
    await expect(page.getByText(/2 of \d+ rooms done · 5 photos so far/)).toBeVisible();
    await page.getByRole("link", { name: "Go on to pricing" }).click();

    // Pricing: the usual discount plan is filled in.
    await expect(page.getByRole("heading", { name: "Pricing", level: 1 })).toBeVisible();
    await page.getByLabel(/Priced, getting cheaper/).check();
    await expect(page.locator("select[name='day.1.discount_pct']")).toHaveValue("25");
    await page.getByRole("checkbox", { name: /Offers welcome/ }).check();
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Entry times were defaulted; check the step saves as is.
    await expect(page.getByRole("heading", { name: "Buyer information" })).toBeVisible();
    await page.goto(page.url().replace("/buyer-info", "/entry"));
    await expect(page.getByRole("heading", { name: "Entry times" })).toBeVisible();
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page).toHaveURL(/\/edit\/rooms$/);
    await page.goto(page.url().replace("/rooms", "/buyer-info"));

    // Buyer information
    await expect(page.getByRole("heading", { name: "Buyer information" })).toBeVisible();
    await page.getByLabel("Cash").check();
    await page.getByLabel("PayID").check();
    await page.getByLabel("Parking").fill("Street parking only, please don't block driveways");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Review and submit
    await expect(page.getByRole("heading", { name: "Review and submit" })).toBeVisible();
    await expect(page.getByText("1 Test Street, Marrickville NSW 2204")).toBeVisible();
    await expect(page.getByText("5 photos across 2 rooms, 1 standout item.")).toBeVisible();
    await expect(page.getByText("Priced, offers welcome.")).toBeVisible();
    await page.getByRole("button", { name: "Send for review" }).click();
    await expect(page).toHaveURL(/\/seller\?submitted=/);
    await expect(page.getByTestId("seller-sale")).toContainText("Being reviewed");

    // Stored state
    const db = adminClient();
    const { data: sale } = await db.from("sales").select("id, status, fuzzed_center").eq("owner_id", sellerId).single();
    expect(sale?.status).toBe("in_review");
    expect(sale?.fuzzed_center).toBeTruthy();
    const { data: days } = await db
      .from("sale_days")
      .select("discount_pct, slots_enabled")
      .eq("sale_id", sale!.id)
      .order("day_date");
    expect(days).toEqual([
      { discount_pct: 0, slots_enabled: true },
      { discount_pct: 25, slots_enabled: false },
    ]);

    // Uploaded photos were re-encoded: no EXIF/GPS survives.
    const { data: photos } = await db.from("sale_photos").select("storage_path, width").eq("sale_id", sale!.id);
    expect(photos).toHaveLength(5);
    const { data: blob } = await db.storage.from("sale-photos").download(photos![0]!.storage_path);
    const meta = await sharp(Buffer.from(await blob!.arrayBuffer())).metadata();
    expect(meta.exif).toBeUndefined();
  });

  test("mobile number is confirmed by SMS code", async ({ page }, testInfo) => {
    // Uses the single test number configured in supabase/config.jsonc, so run it on one project only.
    test.skip(testInfo.project.name !== "android", "one project only (shared test phone number)");
    const sellerId = await signInAs(page, uniqueEmail("sms"), "/seller/onboarding/about-you");
    created.push(sellerId);
    await page.getByLabel("Mobile number").fill("0491 570 006");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/seller\/onboarding\/reason$/);
    await page.goto("/seller/onboarding/about-you");
    await page.getByRole("button", { name: "Text me a code" }).click();
    await page.getByLabel("Code from the text message").fill("123456");
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Your mobile number is confirmed.")).toBeVisible();
    const { data } = await adminClient().from("profiles").select("mobile, mobile_verified").eq("id", sellerId).single();
    expect(data).toEqual({ mobile: "+61491570006", mobile_verified: true });
  });
});
