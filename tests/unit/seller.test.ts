import { describe, expect, it } from "vitest";
import { addDays, suggestCareMoveDates } from "@/lib/seller/dates";
import {
  applicableSteps,
  nextOnboardingStep,
  normaliseAuMobile,
  onboardingProgress,
  previousOnboardingStep,
} from "@/lib/seller/onboarding";
import { URGENCY_PATTERNS, allBereavementCopy, sellerCopy } from "@/lib/seller/copy";

describe("care move date suggestions", () => {
  it("suggests the last weekend finishing at least 5 days before move-in", () => {
    // Move in Friday 2027-02-19 → must finish by Sunday 2027-02-14.
    expect(suggestCareMoveDates("2027-02-19", "2026-12-06")).toEqual(["2027-02-13", "2027-02-14"]);
    // Move in Monday 2027-02-15 → last allowed day is Wed 2027-02-10 → weekend of 6–7 Feb.
    expect(suggestCareMoveDates("2027-02-15", "2026-12-06")).toEqual(["2027-02-06", "2027-02-07"]);
  });

  it("every suggested day is at least 5 days before move-in", () => {
    for (let i = 10; i < 60; i++) {
      const moveIn = addDays("2027-01-01", i);
      const days = suggestCareMoveDates(moveIn, "2026-12-06")!;
      for (const d of days) expect(addDays(d, 5) <= moveIn).toBe(true);
    }
  });

  it("returns null when there's no weekend left", () => {
    expect(suggestCareMoveDates("2026-12-10", "2026-12-06")).toBeNull();
  });

  it("offers just the Sunday when the Saturday is today", () => {
    // today Sat 2026-12-12; move-in Fri 2026-12-18 → last allowed Sun 2026-12-13
    expect(suggestCareMoveDates("2026-12-18", "2026-12-12")).toEqual(["2026-12-13"]);
  });
});

describe("onboarding flow", () => {
  const ctx = (saleReason: string | null, conciergeEnabled = true) => ({ saleReason, conciergeEnabled });

  it("asks about a card only after a loss, and the move-in date only for care", () => {
    expect(applicableSteps(ctx("loss"))).toContain("card");
    expect(applicableSteps(ctx("loss"))).not.toContain("move-in");
    expect(applicableSteps(ctx("care"))).toContain("move-in");
    expect(applicableSteps(ctx("downsizing"))).not.toContain("card");
    expect(applicableSteps(ctx(null))).toHaveLength(6);
  });

  it("moves forward and back through the applicable steps", () => {
    expect(nextOnboardingStep("reason", ctx("loss"))).toBe("card");
    expect(nextOnboardingStep("reason", ctx("care"))).toBe("move-in");
    expect(nextOnboardingStep("reason", ctx(null))).toBe("property");
    expect(nextOnboardingStep("helpers", ctx(null, false))).toBeNull();
    expect(nextOnboardingStep("call", ctx(null))).toBeNull();
    expect(previousOnboardingStep("property", ctx("loss"))).toBe("card");
  });

  it("continues sensibly if a skipped step stops applying", () => {
    // They were on "card" but changed their reason to downsizing.
    expect(nextOnboardingStep("card", ctx("downsizing"))).toBe("property");
  });

  it("counts progress among applicable steps", () => {
    expect(onboardingProgress("property", ctx("loss"))).toEqual({ index: 4, total: 7 });
  });
});

describe("normaliseAuMobile", () => {
  it.each([
    ["0412 345 678", "+61412345678"],
    ["+61 412 345 678", "+61412345678"],
    ["61412345678", "+61412345678"],
    ["(04) 1234-5678", "+61412345678"],
  ])("%s → %s", (input, out) => {
    expect(normaliseAuMobile(input)).toBe(out);
  });

  it.each(["02 9999 9999", "0512345678", "12345", "+44 7700 900123"])("rejects %s", (input) => {
    expect(normaliseAuMobile(input)).toBeNull();
  });
});

describe("seller copy tone", () => {
  it("bereavement copy has no urgency language or exclamation marks", () => {
    for (const text of allBereavementCopy()) {
      for (const pattern of URGENCY_PATTERNS) expect(text, text).not.toMatch(pattern);
    }
  });

  it("falls back to standard copy", () => {
    expect(sellerCopy("dashboardTitle", null)).toBe("Your sales");
    expect(sellerCopy("dashboardTitle", "bereavement")).toBe("Your sale");
  });
});
