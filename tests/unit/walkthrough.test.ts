import { describe, expect, it } from "vitest";
import { buildRooms, nextRoom, notForSaleSentence, PHOTO_TIPS, roomsDone, ROOM_KINDS } from "@/lib/walkthrough/rooms";
import { defaultCategoryForRoom, findTag, tagsForRoom, TAGS } from "@/lib/walkthrough/tags";
import { CATEGORIES } from "@/lib/listing/options";
import { dollars, PRICING_STYLES, pricingSummary, suggestDiscounts, type PricingInput } from "@/lib/listing/pricing";
import { fieldErrors, pricingSchema } from "@/lib/listing/schemas";
import { catalogueNotice, catalogueTimes, itemPrice } from "@/lib/discovery/catalogue-window";
import { badges } from "@/lib/discovery/format";
import { helperInviteSubject } from "@/lib/email/templates/helper-invite";
import { URGENCY_PATTERNS } from "@/lib/seller/copy";

describe("room checklist", () => {
  it("builds rooms in walking order, numbering only repeated rooms", () => {
    const rooms = buildRooms({ bedroom: 2, living: 1, dining: 0 }, ["kitchen", "garage", "outdoor"]);
    expect(rooms.map((r) => r.name)).toEqual([
      "Lounge",
      "Kitchen",
      "Bedroom 1",
      "Bedroom 2",
      "Garage",
      "Garden or patio",
    ]);
    expect(rooms.map((r) => r.sort)).toEqual([10, 20, 30, 40, 50, 60]);
  });

  it("clamps counts and ignores unknown rooms", () => {
    const rooms = buildRooms({ bedroom: 99, living: -1 }, ["ballroom"]);
    expect(rooms).toHaveLength(8);
    expect(rooms.every((r) => r.kind === "bedroom")).toBe(true);
    expect(buildRooms({}, [])).toEqual([]);
  });

  it("finds the next room to do, wrapping round", () => {
    const rooms = [
      { id: "a", status: "done", sort: 10 },
      { id: "b", status: "todo", sort: 20 },
      { id: "c", status: "nothing_for_sale", sort: 30 },
      { id: "d", status: "todo", sort: 40 },
    ];
    expect(nextRoom(rooms)?.id).toBe("b");
    expect(nextRoom(rooms, "b")?.id).toBe("d");
    expect(nextRoom(rooms, "d")?.id).toBe("b");
    expect(nextRoom(rooms.map((r) => ({ ...r, status: "done" })))).toBeNull();
    expect(roomsDone(rooms)).toBe(2);
  });

  it("writes the buyer's not-for-sale sentence", () => {
    expect(notForSaleSentence("Lounge", ["Sewing machine", "Piano"])).toBe(
      "Everything in the lounge is for sale except: Sewing machine, Piano.",
    );
    expect(notForSaleSentence("Lounge", [])).toBeNull();
  });
});

describe("item tags", () => {
  const categories = new Set<string>(CATEGORIES.map((c) => c.value));

  it("every tag has a real category and known rooms", () => {
    for (const t of TAGS) {
      expect(categories.has(t.category), t.label).toBe(true);
      for (const r of t.rooms) expect(ROOM_KINDS).toContain(r);
    }
    expect(new Set(TAGS.map((t) => t.label.toLowerCase())).size).toBe(TAGS.length);
  });

  it("puts the room's common things first, then the rest A–Z", () => {
    const { common, other } = tagsForRoom("kitchen");
    expect(common.map((t) => t.label)).toContain("Fridge");
    expect(common.map((t) => t.label)).not.toContain("Lawn mower");
    expect(other.map((t) => t.label)).toEqual([...other.map((t) => t.label)].sort((a, b) => a.localeCompare(b)));
    expect(common.length + other.length).toBe(TAGS.length);
  });

  it("filters by what's typed", () => {
    const { common, other } = tagsForRoom("garage", "mow");
    expect([...common, ...other].map((t) => t.label)).toEqual(["Lawn mower", "Ride-on mower"]);
    expect(findTag(" sideboard ")?.category).toBe("furniture");
    expect(defaultCategoryForRoom("shed")).toBe("tools_workshop");
  });
});

describe("pricing", () => {
  it("suggests the usual discount plan", () => {
    expect(suggestDiscounts(1)).toEqual([0]);
    expect(suggestDiscounts(2)).toEqual([0, 25]);
    expect(suggestDiscounts(3)).toEqual([0, 25, 50]);
    expect(suggestDiscounts(4)).toEqual([0, 25, 25, 50]);
  });

  const base: PricingInput = {
    pricing_style: "priced",
    offers_welcome: true,
    price_cap_cents: null,
    bundle_deals: true,
    last_hour_discount_pct: 50,
    fill_a_bag_cents: 1000,
    timezone: "Australia/Sydney",
    days: [
      { date: "2026-12-12", closes_at: "2026-12-12T04:00:00Z", discount_pct: 0 },
      { date: "2026-12-13", closes_at: "2026-12-13T03:00:00Z", discount_pct: 25 },
    ],
  };

  it("describes the plan in plain sentences", () => {
    expect(pricingSummary(base)).toEqual([
      "Priced, offers welcome.",
      "Sunday: 25% off.",
      "Half price from 1:00pm on Sunday.",
      "Bundle deals welcome.",
      "Fill a bag for $10 in the last hour.",
    ]);
    expect(
      pricingSummary({ ...base, pricing_style: "make_offer", bundle_deals: false, fill_a_bag_cents: null }),
    ).toEqual(["No price tags: make an offer."]);
    expect(pricingSummary({ ...base, pricing_style: "price_cap", price_cap_cents: 5000 })[0]).toBe(
      "Nothing over $50 (a few special things priced separately).",
    );
    expect(pricingSummary({ ...base, pricing_style: null })).toEqual([]);
    expect(dollars(1250)).toBe("$12.50");
  });

  it("checks the questionnaire", () => {
    const input = {
      pricing_style: "price_cap",
      offers_welcome: true,
      price_cap: "$50",
      bundle_deals: false,
      last_hour: true,
      fill_a_bag: false,
      discounts: [{ date: "2026-12-12", discount_pct: "25" }],
    };
    const ok = pricingSchema.parse(input);
    expect(ok.sale).toMatchObject({ price_cap_cents: 5000, offers_welcome: false, last_hour_discount_pct: 50 });
    expect(ok.discounts).toEqual([{ date: "2026-12-12", discount_pct: 25 }]);

    const noCap = pricingSchema.safeParse({ ...input, price_cap: "" });
    expect(Object.keys(fieldErrors(noCap.error!))).toEqual(["price_cap"]);
    const noBag = pricingSchema.safeParse({ ...input, fill_a_bag: true, fill_a_bag_amount: "ten" });
    expect(Object.keys(fieldErrors(noBag.error!))).toEqual(["fill_a_bag_amount"]);
    expect(pricingSchema.safeParse({ ...input, discounts: [{ date: "2026-12-12", discount_pct: "33" }] }).success).toBe(
      false,
    );
    // Make an offer: no discounts or last-hour price cut.
    const offer = pricingSchema.parse({ ...input, pricing_style: "make_offer" });
    expect(offer.discounts[0]!.discount_pct).toBe(0);
    expect(offer.sale.last_hour_discount_pct).toBe(0);
    expect(pricingSchema.safeParse({ ...input, pricing_style: "auction" }).success).toBe(false);
  });
});

describe("standout item windows", () => {
  const opens = "2026-12-12T21:00:00Z"; // Sunday 8am in Sydney
  const at = (iso: string) => new Date(iso);
  const input = { firstOpensAt: opens, publicHours: 48, paidDays: 7, timezone: "Australia/Sydney" };

  it("computes when each tier sees items", () => {
    const { freeFrom, paidFrom } = catalogueTimes(opens, 48, 7);
    expect(freeFrom.toISOString()).toBe("2026-12-10T21:00:00.000Z");
    expect(paidFrom.toISOString()).toBe("2026-12-05T21:00:00.000Z");
  });

  it("explains a locked catalogue, and says nothing once it's open", () => {
    expect(catalogueNotice({ ...input, tier: "guest", now: at("2026-12-12T00:00:00Z") })).toMatch(/^Members can see/);
    expect(catalogueNotice({ ...input, tier: "free", now: at("2026-12-04T00:00:00Z") })).toMatch(
      /Founding members see them from/,
    );
    expect(catalogueNotice({ ...input, tier: "free", now: at("2026-12-08T00:00:00Z") })).toMatch(
      /Founding members can see them now/,
    );
    expect(catalogueNotice({ ...input, tier: "free", now: at("2026-12-10T21:00:00Z") })).toBeNull();
    expect(catalogueNotice({ ...input, tier: "paid", now: at("2026-12-05T20:59:59Z") })).toMatch(/You'll see/);
    expect(catalogueNotice({ ...input, tier: "paid", now: at("2026-12-05T21:00:00Z") })).toBeNull();
  });

  it("labels prices and the full catalogue badge", () => {
    expect(itemPrice({ price_cents: 25000, make_offer: false })).toBe("$250");
    expect(itemPrice({ price_cents: null, make_offer: true })).toBe("Make an offer");
    expect(itemPrice({ price_cents: null, make_offer: false })).toBe("Priced on the day");
    const sale = { members_hour: false, trailer_needed: false, first_hour_minutes: 60 };
    expect(badges({ ...sale, item_count: 20 })).toContain("Full catalogue");
    expect(badges({ ...sale, item_count: 19 })).not.toContain("Full catalogue");
  });
});

describe("walkthrough copy tone", () => {
  // Shown to every seller, bereaved families included: no urgency or exclamation marks.
  it("has no urgency", () => {
    const texts = [
      ...PHOTO_TIPS.flatMap((t) => [t.head, t.body]),
      ...PRICING_STYLES.flatMap((s) => [s.label, s.hint]),
      notForSaleSentence("Lounge", ["Piano"])!,
      helperInviteSubject("Jane", "Mum's house"),
    ];
    for (const text of texts) for (const p of URGENCY_PATTERNS) expect(text, text).not.toMatch(p);
  });
});
