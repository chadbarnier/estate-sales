import { expect, test } from "@playwright/test";
import {
  SKIP_REASON,
  accessTokenFor,
  adminClient,
  deleteUsers,
  signInAs,
  supabaseEnabled,
  uniqueEmail,
} from "./supabase";
import { addWalkthrough, deleteSales, makePublishedSale, makeSeller, phonePhoto } from "./fixtures";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const HOUR = 3600_000;
const MINUTE = 60_000;

const token = () => Math.random().toString(36).slice(2, 8);

async function newSeller(tag: string) {
  const { data } = await adminClient().auth.admin.createUser({ email: uniqueEmail(tag), email_confirm: true });
  await makeSeller(data.user!.id);
  return data.user!.id;
}

test.describe("room walkthrough", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const users: string[] = [];
  const sales: string[] = [];
  test.afterAll(async () => {
    await deleteSales(sales);
    await deleteUsers(users);
  });

  // Acceptance (M4): keep items never appear to anyone but the seller and helpers.
  test("not-for-sale notes and photos never reach guests or other members", async ({
    page,
    browser,
    playwright,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "server responses are the same on every device");
    const t = token();
    const sellerId = await newSeller(`keep-${t}`);
    users.push(sellerId);
    // Opens in 24 h: inside the free members' 48 h window, so standout items show and the page is "full".
    const sale = await makePublishedSale(sellerId, {
      title: `Keepcheck ${t} house`,
      street: `3 Wombat${t} Road`,
      opensInMs: 24 * HOUR,
    });
    sales.push(sale.id);
    const note = `Going to Aunty Rose ${t}`;
    const label = `Sewing machine ${t}`;
    const w = await addWalkthrough(sale.id, { label, note });
    // The keep item's id is in the URLs we ask for, so it isn't a secret here; its note and photo are.
    const secrets = [note, w.keepPhotoPath];

    const scan = (body: string, where: string) => {
      for (const s of secrets) expect(body, `${where} contains "${s}"`).not.toContain(s);
    };
    const paths = [
      `/sales/${sale.slug}`,
      `/sales/${sale.slug}/items/${w.itemId}`,
      `/sales/${sale.slug}/items/${w.keepId}`,
    ];

    // A signed-in member who isn't family: sees the public label and the standout item, never the note.
    const memberEmail = uniqueEmail(`keep-member-${t}`);
    const memberContext = await browser.newContext();
    const member = await memberContext.newPage();
    users.push(await signInAs(member, memberEmail, `/sales/${sale.slug}`));
    const lounge = member.getByTestId("public-room").filter({ hasText: "Lounge" });
    await expect(lounge).toContainText(`Everything in the lounge is for sale except: ${label}.`);
    await expect(lounge.getByTestId("public-item")).toContainText("Rosewood bureau");
    for (const path of paths) {
      for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
        const res = await member.request.get(path, { headers });
        scan(await res.text(), `${path} as member${"RSC" in headers ? " (RSC)" : ""}`);
      }
    }
    expect((await member.request.get(`/sales/${sale.slug}/items/${w.keepId}`)).status()).toBe(404);
    await memberContext.close();

    // Guests: the label is public, the note and photos are not. Items are members-only.
    const guest = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
    for (const path of paths) {
      for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
        const res = await guest.get(path, { headers, maxRedirects: 0 });
        scan((await res.body()).toString("latin1"), `${path} as guest`);
      }
    }
    await page.goto(`/sales/${sale.slug}`);
    await expect(page.getByTestId("public-room").filter({ hasText: "Lounge" })).toContainText(label);
    await expect(page.getByTestId("public-item")).toHaveCount(0);
    await expect(page.getByTestId("catalogue-locked")).toContainText("1 standout item");

    // Straight to the API, as a guest and as the member.
    const memberToken = await accessTokenFor(memberEmail);
    for (const [who, bearer] of [
      ["guest", ANON_KEY],
      ["member", memberToken],
    ] as const) {
      const api = await playwright.request.newContext({
        baseURL: SUPABASE_URL,
        extraHTTPHeaders: { apikey: ANON_KEY, Authorization: `Bearer ${bearer}` },
      });
      const calls = [
        api.get(`/rest/v1/items?select=*&sale_id=eq.${sale.id}`),
        api.get(`/rest/v1/item_photos?select=*`),
        api.get(`/rest/v1/sale_rooms?select=*&sale_id=eq.${sale.id}`),
        api.get(`/rest/v1/sale_helpers?select=*`),
        api.get(`/rest/v1/public_items?select=*&sale_id=eq.${sale.id}`),
        api.post(`/rest/v1/rpc/public_rooms`, { data: { p_sale_id: sale.id } }),
        api.post(`/rest/v1/rpc/public_item_photos`, { data: { p_item_id: w.keepId } }),
        api.post(`/rest/v1/rpc/public_catalogue_summary`, { data: { p_sale_id: sale.id } }),
        api.post(`/rest/v1/rpc/search_items`, { data: { p_q: label } }),
      ];
      for (const res of await Promise.all(calls)) scan(await res.text(), `${res.url()} as ${who}`);
      // The keep photo itself can't be fetched from the private bucket.
      const file = await api.get(`/storage/v1/object/sale-photos/${w.keepPhotoPath}.jpg`);
      expect(file.status(), `keep photo as ${who}`).toBeGreaterThanOrEqual(400);
      // The label is the one thing that's public.
      const rooms = await (await api.post(`/rest/v1/rpc/public_rooms`, { data: { p_sale_id: sale.id } })).json();
      expect(rooms[0].not_for_sale).toEqual([label]);
      await api.dispose();
    }
  });

  // Acceptance (M4): paid vs free catalogue windows are enforced server-side. Free members see standout
  // items from opening − 48 h. Sale times are set relative to the real clock (the server's clock can't
  // be faked from the browser); the exact boundaries are tested in supabase/tests/40_walkthrough.sql.
  test("free members see standout items only from 48 hours before opening", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "one phone project is enough");
    const t = token();
    const sellerId = await newSeller(`window-${t}`);
    users.push(sellerId);
    const before = await makePublishedSale(sellerId, {
      title: `Window before ${t}`,
      street: `5 Bilby${t} Street`,
      opensInMs: 48 * HOUR + 10 * MINUTE,
    });
    const after = await makePublishedSale(sellerId, {
      title: `Window after ${t}`,
      street: `6 Bilby${t} Street`,
      opensInMs: 48 * HOUR - 10 * MINUTE,
    });
    sales.push(before.id, after.id);
    await addWalkthrough(before.id, { label: "Piano", note: "Keep" });
    await addWalkthrough(after.id, { label: "Piano", note: "Keep" });

    users.push(await signInAs(page, uniqueEmail(`window-free-${t}`), `/sales/${before.slug}`));
    await expect(page.getByTestId("catalogue-locked")).toContainText("You'll see the standout items from");
    await expect(page.getByTestId("public-item")).toHaveCount(0);
    expect(await page.content()).not.toContain("Rosewood bureau");

    await page.goto(`/sales/${after.slug}`);
    await expect(page.getByTestId("public-item")).toContainText("Rosewood bureau");
    await expect(page.getByTestId("public-item")).toContainText("$250");
    await expect(page.getByTestId("catalogue-locked")).toHaveCount(0);
    await page.getByTestId("public-item").click();
    await expect(page.getByRole("heading", { name: "Rosewood bureau" })).toBeVisible();
    await expect(page.getByText("Lounge")).toBeVisible();
  });

  test("an invited helper can accept and add a room photo, but not submit", async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "one phone project is enough");
    const t = token();
    const ownerEmail = uniqueEmail(`owner-${t}`);
    const ownerId = await signInAs(page, ownerEmail, "/seller");
    users.push(ownerId);
    await makeSeller(ownerId, { sale_reason: "loss" });
    const db = adminClient();
    const { data: sale } = await db
      .from("sales")
      .insert({ owner_id: ownerId, title: `Mum's house ${t}` })
      .select("id")
      .single();
    sales.push(sale!.id);
    const { data: room } = await db
      .from("sale_rooms")
      .insert({ sale_id: sale!.id, kind: "living", name: "Lounge", sort: 10 })
      .select("id")
      .single();

    // The owner invites by email from the helpers page.
    const helperEmail = uniqueEmail(`helper-${t}`);
    await page.goto(`/seller/sales/${sale!.id}/helpers`);
    await page.getByLabel("Their email address").fill(helperEmail);
    await page.getByRole("button", { name: "Send invite" }).click();
    await expect(page.getByText("Invite sent.")).toBeVisible();
    await expect(page.getByTestId("helper")).toContainText("Invited");

    // The emailed link carries a random token that is only stored hashed, so renew the invite with a known
    // token as the owner (the same function the page calls) to follow the link.
    const inviteToken = `t${t}`.padEnd(43, "x");
    const owner = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${await accessTokenFor(ownerEmail)}` } },
      auth: { persistSession: false },
    });
    const { error } = await owner.rpc("invite_helper", {
      p_sale_id: sale!.id,
      p_email: helperEmail,
      p_token: inviteToken,
    });
    expect(error).toBeNull();

    const helperContext = await browser.newContext({ ...testInfo.project.use });
    const helper = await helperContext.newPage();
    // Someone else signed in can't take the invite.
    users.push(await signInAs(helper, uniqueEmail(`stranger-${t}`), `/invite/${inviteToken}`));
    await helper.getByRole("button", { name: "Start helping" }).click();
    await expect(helper.getByRole("main").getByRole("alert")).toContainText("different email address");
    await helperContext.clearCookies();

    users.push(await signInAs(helper, helperEmail, `/invite/${inviteToken}`));
    await expect(helper.getByRole("heading", { name: `Help with Mum's house ${t}` })).toBeVisible();
    await helper.getByRole("button", { name: "Start helping" }).click();
    await expect(helper).toHaveURL(new RegExp(`/seller/sales/${sale!.id}/edit/rooms$`));

    await helper.goto(`/seller/sales/${sale!.id}/rooms/${room!.id}`);
    await helper.getByLabel("Wide photo").setInputFiles({
      name: "IMG_1.jpg",
      mimeType: "image/jpeg",
      buffer: await phonePhoto(1),
    });
    await expect(helper.getByTestId("sale-photo")).toHaveCount(1, { timeout: 30_000 });
    const { data: photos } = await db.from("sale_photos").select("room_id").eq("sale_id", sale!.id);
    expect(photos).toEqual([{ room_id: room!.id }]);

    // Helpers can't send the listing for review, and their dashboard lists the sale.
    await helper.goto(`/seller/sales/${sale!.id}/edit/review`);
    await expect(helper.getByRole("button", { name: "Send for review" })).toHaveCount(0);
    await helper.goto("/seller");
    await expect(helper.getByTestId("helping-sale")).toContainText(`Mum's house ${t}`);

    // The owner sees them as helping, and can remove them; then the sale is gone for them.
    await page.reload();
    await expect(page.getByTestId("helper")).toContainText("Helping");
    await page.getByRole("button", { name: `Remove ${helperEmail}` }).click();
    await expect(page.getByTestId("helper")).toHaveCount(0);
    const res = await helper.goto(`/seller/sales/${sale!.id}/edit/rooms`);
    expect(res?.status()).toBe(404);
    await helperContext.close();
  });
});
