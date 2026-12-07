import { expect, test } from "@playwright/test";
import { SKIP_REASON, adminClient, deleteUsers, signInAs, supabaseEnabled, uniqueEmail } from "./supabase";
import { makeAdmin, makeSaleInReview, makeSeller } from "./fixtures";

// Acceptance (M2): Admin can approve, request changes or reject; seller is emailed.
test.describe("admin review", () => {
  test.skip(!supabaseEnabled, SKIP_REASON);
  const created: string[] = [];
  test.afterAll(() => deleteUsers(created));

  test("approve, request changes and reject, each emailing the seller", async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "admin console is used on desktop");
    const db = adminClient();
    const sellerId = (await db.auth.admin.createUser({ email: uniqueEmail("review-seller"), email_confirm: true })).data
      .user!.id;
    created.push(sellerId);
    await db.from("profiles").update({ display_name: "Pat Seller" }).eq("id", sellerId);
    await makeSeller(sellerId);
    const approveId = await makeSaleInReview(sellerId, "Sale to approve");
    const changesId = await makeSaleInReview(sellerId, "Sale needing changes");
    const rejectId = await makeSaleInReview(sellerId, "Sale to reject");

    const adminId = await signInAs(page, uniqueEmail("reviewer"));
    created.push(adminId);
    await makeAdmin(adminId);

    // Approve: the checklist must be complete.
    await page.goto("/admin/review");
    await page.getByTestId("review-item").filter({ hasText: "Sale to approve" }).click();
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Tick every checklist item");
    for (const box of await page.getByRole("group", { name: "Checklist" }).getByRole("checkbox").all())
      await box.check();
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("status")).toContainText("Approved.");
    await expect(page.getByRole("status")).toContainText(/emailed|Email logged/);

    // Request changes: needs a message.
    await page.goto(`/admin/review/${changesId}`);
    await page.getByRole("button", { name: "Request changes" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("write a message");
    await page.getByLabel("Message to the seller").fill("Please remove the photo showing letters on the bench.");
    await page.getByRole("button", { name: "Request changes" }).click();
    await expect(page.getByRole("status")).toContainText("Changes requested.");

    // Reject
    await page.goto(`/admin/review/${rejectId}`);
    await page.getByLabel("Message to the seller").fill("This looks like a retail shop clearance rather than a home.");
    await page.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByRole("status")).toContainText("Rejected.");
    await expect(page.getByTestId("review-item")).toHaveCount(0);

    const { data: sales } = await db
      .from("sales")
      .select("id, status, slug, review_message")
      .in("id", [approveId, changesId, rejectId]);
    const byId = new Map(sales!.map((s) => [s.id, s]));
    expect(byId.get(approveId)).toMatchObject({ status: "scheduled" });
    expect(byId.get(approveId)!.slug).toMatch(/^sale-to-approve-marrickville-/);
    expect(byId.get(changesId)).toMatchObject({ status: "draft", review_message: expect.stringContaining("letters") });
    expect(byId.get(rejectId)).toMatchObject({ status: "rejected" });

    // One email per decision, recorded against the seller.
    const { data: notes } = await db
      .from("notifications")
      .select("type, channel, status, payload")
      .eq("user_id", sellerId);
    expect(notes!.map((n) => n.type).sort()).toEqual([
      "listing_approved",
      "listing_changes_requested",
      "listing_rejected",
    ]);
    for (const n of notes!) {
      expect(n.channel).toBe("email");
      expect(["sent", "logged"]).toContain(n.status);
    }

    // The seller sees the requested change on their dashboard.
    const sellerContext = await browser.newContext();
    const sellerPage = await sellerContext.newPage();
    const { data: u } = await db.auth.admin.getUserById(sellerId);
    await signInAs(sellerPage, u.user!.email!, "/seller");
    await expect(sellerPage.getByTestId("seller-sale").filter({ hasText: "Sale needing changes" })).toContainText(
      "letters on the bench",
    );
    // The approved sale links to its public page, which tells the seller it's the buyers' view.
    await sellerPage
      .getByTestId("seller-sale")
      .filter({ hasText: "Sale to approve" })
      .getByRole("link", { name: "See your public page" })
      .click();
    await expect(sellerPage).toHaveURL(/\/sales\/sale-to-approve-marrickville-/);
    await expect(sellerPage.getByText("This is how buyers see your sale.")).toBeVisible();
    await sellerContext.close();
  });
});
