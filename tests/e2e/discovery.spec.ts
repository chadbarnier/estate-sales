import { expect, test, type APIRequestContext } from "@playwright/test";
import sharp from "sharp";
import { SKIP_REASON, adminClient, deleteUsers, signInAs, supabaseEnabled, uniqueEmail } from "./supabase";
import { deleteSales, makePublishedSale, makeSaleInReview, makeSeller } from "./fixtures";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const HOUR = 3600_000;

function token() {
  return Math.random().toString(36).slice(2, 8);
}

async function newSeller(tag: string) {
  const { data } = await adminClient().auth.admin.createUser({ email: uniqueEmail(tag), email_confirm: true });
  await makeSeller(data.user!.id);
  return data.user!.id;
}

/** Everything a response could leak: street, street name, exact coordinates, private photo paths, signed URLs. */
function expectNoLeak(body: string, where: string, secrets: string[]) {
  for (const s of secrets) expect(body, `${where} contains "${s}"`).not.toContain(s);
  expect(body, `${where} contains a signed Storage URL`).not.toContain("/object/sign/");
}

async function guestGet(request: APIRequestContext, path: string, headers: Record<string, string> = {}) {
  const res = await request.get(path, { headers, maxRedirects: 0 });
  return { status: res.status(), body: (await res.body()).toString("latin1") };
}

test.describe("discovery", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const users: string[] = [];
  const sales: string[] = [];
  test.afterAll(async () => {
    await deleteSales(sales);
    await deleteUsers(users);
  });

  // Acceptance (M3): Guests never receive the street address or unblurred photos in any HTML or API response.
  test("guests never receive the street address or unblurred photos", async ({
    page,
    browser,
    playwright,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "server responses are the same on every device");
    const t = token();
    const sellerId = await newSeller(`leak-${t}`);
    users.push(sellerId);
    // Opens in 2 h: the address is already revealed to signed-in members, so it's there to leak.
    const sale = await makePublishedSale(sellerId, {
      title: `Leakcheck ${t} furniture`,
      street: `17 Quokka${t} Lane`,
      opensInMs: 2 * HOUR,
    });
    sales.push(sale.id);
    const draftId = await makeSaleInReview(sellerId, `Unpublished ${t}`);
    sales.push(draftId);
    const secrets = [`Quokka${t}`, "151.15523", "-33.91187", `${sale.id}/fixture`, "The Fixture family"];

    // Sanity check: a signed-in member does see the street, so the guest checks below aren't vacuous.
    const memberContext = await browser.newContext();
    const member = await memberContext.newPage();
    users.push(await signInAs(member, uniqueEmail(`leak-member-${t}`), `/sales/${sale.slug}`));
    await expect(member.getByTestId("street-address")).toContainText(`17 Quokka${t} Lane`);
    await memberContext.close();

    const guest = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
    const pages = [
      "/",
      "/sales",
      "/sales?view=map",
      `/sales?q=Leakcheck+${t}`,
      `/sales/${sale.slug}`,
      `/search?q=Leakcheck+${t}`,
      "/sitemap.xml",
      `/sales/${sale.slug}/opengraph-image`,
      `/sales/${sale.slug}/twitter-image`,
      `/api/calendar/${sale.id}.ics`,
    ];
    for (const path of pages) {
      const html = await guestGet(guest, path);
      expectNoLeak(html.body, path, secrets);
      // The React Server Components payload, which client navigation fetches instead of HTML.
      const rsc = await guestGet(guest, path, { RSC: "1" });
      expectNoLeak(rsc.body, `${path} (RSC)`, secrets);
    }
    expect((await guestGet(guest, `/api/calendar/${sale.id}.ics`)).status).toBe(401);
    // Searching for the street finds nothing (the page only echoes the guest's own words back).
    await page.goto(`/sales?q=Quokka${t}`);
    await expect(page.getByTestId("result-count")).toHaveText(`0 sales for “Quokka${t}”`);

    // The sale page renders for guests with suburb and dates, and OG/Twitter/JSON-LD tags without the street.
    const salePage = (await guestGet(guest, `/sales/${sale.slug}`)).body;
    expect(salePage).toContain(`Leakcheck ${t} furniture`);
    expect(salePage).toContain("Marrickville");
    expect(salePage).toMatch(/<meta property="og:title" content="[^"]*Leakcheck/);
    expect(salePage).toMatch(/<meta property="og:image" content="[^"]*\/sales\/[^"]+\/opengraph-image/);
    expect(salePage).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(salePage).toContain('"@type":"Event"');

    // Every image a guest is given is the server-blurred thumbnail: tiny, whatever the CSS says.
    await page.goto(`/sales/${sale.slug}`);
    await expect(page.getByTestId("address-notice")).toContainText("Sign in to see the address");
    await page.goto(`/sales?q=Leakcheck+${t}`);
    await expect(page.getByTestId("sale-card")).toHaveCount(1);
    for (const path of [`/sales/${sale.slug}`, `/sales?q=Leakcheck+${t}`]) {
      await page.goto(path);
      const srcs = await page.locator("main img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
      expect(srcs.length, `${path} shows a cover`).toBeGreaterThan(0);
      for (const src of srcs) {
        expect(new URL(src).pathname).toBe(`/api/sales/${sale.id}/cover`);
        const res = await guest.get(src);
        expect(res.headers()["content-type"]).toBe("image/jpeg");
        const meta = await sharp(await res.body()).metadata();
        expect(meta.width, "blurred cover is tiny").toBeLessThanOrEqual(48);
        expect(meta.exif, "no metadata").toBeUndefined();
      }
    }
    // No blurred cover for a sale that isn't public.
    expect((await guest.get(`/api/sales/${draftId}/cover`)).status()).toBe(404);

    // The OG image is a generated card, not the photo.
    const og = await guest.get(`/sales/${sale.slug}/opengraph-image`);
    expect(og.headers()["content-type"]).toBe("image/png");
    expect((await sharp(await og.body()).metadata()).width).toBe(1200);

    // Straight to the API with the public (anon) key, as anyone could.
    const api = await playwright.request.newContext({
      baseURL: SUPABASE_URL,
      extraHTTPHeaders: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    });
    const calls = [
      api.get(`/rest/v1/public_sales?select=*&id=eq.${sale.id}`),
      api.get(`/rest/v1/public_sales?select=*`),
      api.get(`/rest/v1/sales?select=*`),
      api.get(`/rest/v1/sale_photos?select=*`),
      api.get(`/rest/v1/sale_days?select=*`),
      api.post(`/rest/v1/rpc/search_sales`, { data: { p_q: `Leakcheck ${t}` } }),
      api.post(`/rest/v1/rpc/public_sale_photos`, { data: { p_sale_id: sale.id } }),
      api.post(`/rest/v1/rpc/sale_coordinates`, { data: { p_sale_id: sale.id } }),
      api.get(`/storage/v1/object/public/sale-photos/${sale.photoPaths[0]}`),
      api.get(`/storage/v1/object/sale-photos/${sale.photoPaths[0]}`),
      api.post(`/storage/v1/object/list/sale-photos`, { data: { prefix: sale.id } }),
    ];
    const publicRow = await (await calls[0]!).json();
    expect(publicRow).toHaveLength(1);
    expect(publicRow[0]).toMatchObject({ street: null, lat: null, lng: null, fuzzed_lat: null, cover_path: null });
    for (const call of calls) {
      const res = await call;
      const body = (await res.body()).toString("latin1");
      expectNoLeak(body, res.url(), [`Quokka${t}`, "151.15523", "-33.91187", "The Fixture family"]);
      // Storage: downloads are refused; listing the folder returns nothing.
      if (res.url().includes("/object/list/")) expect(await res.json()).toEqual([]);
      else if (res.url().includes("/storage/")) expect(res.status(), res.url()).toBeGreaterThanOrEqual(400);
      // JPEG magic number: no photo bytes at all.
      expect(body.startsWith("\xff\xd8"), `${res.url()} returned a photo`).toBe(false);
    }
    await api.dispose();
    await guest.dispose();
  });

  // Acceptance (M3): Address appears for signed-in users exactly at reveal time.
  test("address appears for signed-in users exactly at reveal time", async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "timing test runs once, on a phone");
    test.setTimeout(90_000);
    const t = token();
    const sellerId = await newSeller(`reveal-${t}`);
    users.push(sellerId);
    // The buyer is a free account: the address appears 2 hours before opening, so ~20 s from now.
    // (Paid members' earlier reveal time is checked exactly in supabase/tests/30_discovery.sql.)
    const sale = await makePublishedSale(sellerId, {
      title: `Revealtest ${t} china`,
      street: `5 Bilby${t} Street`,
      opensInMs: 2 * HOUR + 20_000,
    });
    sales.push(sale.id);
    const { data: row } = await adminClient().from("public_sales").select("free_reveal_at").eq("id", sale.id).single();
    const revealAt = new Date(row!.free_reveal_at!).getTime();

    users.push(await signInAs(page, uniqueEmail(`reveal-buyer-${t}`), `/sales/${sale.slug}`));
    await expect(page.getByTestId("address-notice")).toContainText("The address appears here on");
    await expect(page.getByTestId("street-address")).toHaveCount(0);
    expect(await page.content()).not.toContain(`Bilby${t}`);

    // Reload once a second across the reveal time. Before it: never shown. After it: shown on the next load.
    let firstShownAt: number | null = null;
    while (firstShownAt === null && Date.now() < revealAt + 10_000) {
      const started = Date.now();
      await page.reload();
      const shown = (await page.getByTestId("street-address").count()) > 0;
      const finished = Date.now();
      if (shown) {
        expect(finished, "address shown before reveal time").toBeGreaterThanOrEqual(revealAt);
        await expect(page.getByTestId("street-address")).toContainText(`5 Bilby${t} Street`);
        firstShownAt = finished;
      } else {
        expect(started, "address still hidden after reveal time").toBeLessThan(revealAt + 1_000);
        await page.waitForTimeout(Math.min(1_000, Math.max(100, revealAt - Date.now())));
      }
    }
    expect(firstShownAt, "address never appeared").not.toBeNull();
    expect(firstShownAt! - revealAt).toBeLessThan(3_000);
    // Directions are offered once the address is shown.
    await expect(page.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", /destination=-33\.91187/);

    // Guests still don't get it.
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await guest.goto(`/sales/${sale.slug}`);
    await expect(guest.getByTestId("address-notice")).toContainText("Sign in to see the address");
    expect(await guest.content()).not.toContain(`Bilby${t}`);
    await guestContext.close();
  });

  test("browse, filter, search, save to My weekend and add to calendar", async ({ page }, testInfo) => {
    const t = token();
    const sellerId = await newSeller(`browse-${t}`);
    users.push(sellerId);
    const sale = await makePublishedSale(sellerId, {
      title: `Browsetest ${t} sideboards`,
      street: `9 Wombat${t} Road`,
      // Free accounts see the address 2 hours before opening (decision 81); this one opens in 1.
      opensInMs: 1 * HOUR,
    });
    const other = await makePublishedSale(sellerId, {
      title: `Browsetest ${t} garden`,
      street: `11 Wombat${t} Road`,
      opensInMs: 72 * HOUR,
      extra: { access_flags: ["stairs"], sale_type: "downsizing" },
    });
    sales.push(sale.id, other.id);

    // Guests: the heart asks them to sign in; the map asks them to join.
    await page.goto(`/sales?q=Browsetest+${t}`);
    await expect(page.getByTestId("sale-card")).toHaveCount(2);
    await expect(page.getByRole("link", { name: `Sign in to save Browsetest ${t} sideboards` })).toBeVisible();
    await page.goto(`/sales?q=Browsetest+${t}&view=map`);
    await expect(page.getByTestId("map-signin")).toBeVisible();

    users.push(await signInAs(page, uniqueEmail(`browse-buyer-${t}`), `/sales?q=Browsetest+${t}`));
    await expect(page.getByTestId("sale-card")).toHaveCount(2);
    await expect(page.getByTestId("result-count")).toHaveText(`2 sales for “Browsetest ${t}”`);

    // Typos still find it.
    await page.goto(`/sales?q=Browsetest+${t}+sidebords`);
    await expect(page.getByTestId("sale-card").first()).toContainText("sideboards");

    // Filters through the form: wheelchair access leaves only the first sale.
    await page.goto(`/sales?q=Browsetest+${t}`);
    await page.getByText("Filters", { exact: true }).click();
    await page.getByLabel("Wheelchair access").check();
    await page.getByRole("button", { name: "Show sales" }).click();
    await expect(page).toHaveURL(/access=wheelchair/);
    await expect(page.getByTestId("sale-card")).toHaveCount(1);
    await expect(page.getByTestId("sale-card")).toContainText("sideboards");
    // ...and a sale type filter from the URL.
    await page.goto(`/sales?q=Browsetest+${t}&type=downsizing`);
    await expect(page.getByTestId("sale-card")).toHaveCount(1);
    await expect(page.getByTestId("sale-card")).toContainText("garden");
    // Distance from a suburb (the fake geocoder puts it in Marrickville).
    await page.goto(`/sales?q=Browsetest+${t}&near=Marrickville&radius=5&sort=nearest`);
    await expect(page.getByTestId("sale-card")).toHaveCount(2);
    await expect(page.getByTestId("sale-card").first()).toContainText(/Under 1 km away|About \d+ km away/);

    // Save from the card, find it in My weekend.
    await page.goto(`/sales?q=Browsetest+${t}`);
    const save = page.getByRole("button", { name: `Save Browsetest ${t} sideboards` });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Saved to My weekend")).toBeVisible();
    await page.goto("/me/weekend");
    await expect(page.getByTestId("sale-card")).toHaveCount(1);
    await expect(page.getByTestId("sale-card")).toContainText("sideboards");
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();

    // The sale page: photos for members, saved state, calendar with the (revealed) address.
    await page.getByRole("link", { name: `Browsetest ${t} sideboards` }).click();
    await expect(page).toHaveURL(new RegExp(`/sales/${sale.slug}$`));
    await expect(page.getByTestId("gallery").locator("img")).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Saved" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("street-address")).toContainText(`9 Wombat${t} Road`);
    const ics = await page.request.get(`/api/calendar/${sale.id}.ics`);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    const icsText = (await ics.text()).replace(/\r\n /g, "");
    expect(icsText).toContain(`SUMMARY:Browsetest ${t} sideboards`);
    expect(icsText).toContain(`LOCATION:9 Wombat${t} Road\\, Marrickville NSW 2204`);
    await expect(page.getByRole("link", { name: /Google Calendar/ })).toHaveAttribute(
      "href",
      /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/,
    );

    // Not yet revealed for the other sale (72 h away): no street in the calendar either.
    const otherIcs = (await (await page.request.get(`/api/calendar/${other.id}.ics`)).text()).replace(/\r\n /g, "");
    expect(otherIcs).toContain("LOCATION:Marrickville NSW 2204");
    expect(otherIcs).not.toContain(`Wombat${t}`);

    // Un-save.
    await page.getByRole("button", { name: "Saved" }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveAttribute("aria-pressed", "false");
    await page.goto("/me/weekend");
    await expect(page.getByTestId("sale-card")).toHaveCount(0);

    // Phones: nothing overflows sideways.
    if (testInfo.project.name !== "desktop") {
      for (const path of [`/sales?q=Browsetest+${t}`, `/sales/${sale.slug}`, "/me/weekend"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} overflows`).toBeLessThanOrEqual(0);
      }
    }
  });
});
