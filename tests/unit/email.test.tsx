import { describe, expect, it } from "vitest";
import { render } from "@react-email/render";
import { ListingReviewEmail, listingReviewSubject, type ReviewOutcome } from "@/lib/email/templates/listing-review";
import { URGENCY_PATTERNS } from "@/lib/seller/copy";

const base = {
  appName: "Estate Sales",
  firstName: "Jane",
  saleTitle: "Full house contents",
  message: "Please remove the photo of the letters on the bench.",
  dashboardUrl: "https://example.com.au/seller",
  revealHours: 48,
};

describe("listing review emails", () => {
  it.each<ReviewOutcome>(["approve", "request_changes", "reject"])(
    "%s renders with the admin's message",
    async (outcome) => {
      const text = await render(<ListingReviewEmail {...base} outcome={outcome} />, { plainText: true });
      expect(text).toContain("Hi Jane,");
      expect(text).toContain("Full house contents");
      expect(text).toContain("letters on the bench");
      expect(text).toContain("https://example.com.au/seller");
    },
  );

  it("approval explains when the address is shown", async () => {
    const text = await render(<ListingReviewEmail {...base} outcome="approve" message={null} />, { plainText: true });
    expect(text).toMatch(/48 hours before the sale opens/);
  });

  it.each<ReviewOutcome>(["approve", "request_changes", "reject"])("%s follows the tone rules", async (outcome) => {
    const text = await render(<ListingReviewEmail {...base} outcome={outcome} message={null} />, { plainText: true });
    const subject = listingReviewSubject(outcome, base.saleTitle);
    for (const pattern of URGENCY_PATTERNS) {
      expect(text).not.toMatch(pattern);
      expect(subject).not.toMatch(pattern);
    }
    expect(text).not.toMatch(/inventory/i);
  });
});
