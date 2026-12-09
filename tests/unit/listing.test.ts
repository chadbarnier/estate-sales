import { describe, expect, it } from "vitest";
import {
  basicsSchema,
  buyerInfoSchema,
  datesSchema,
  entrySchema,
  fieldErrors,
  locationSchema,
} from "@/lib/listing/schemas";
import { missingFields, type CompletenessInput } from "@/lib/listing/completeness";
import { WIZARD_STEPS, nextStep, previousStep } from "@/lib/listing/steps";
import { HALF_HOURS, SLOT_MINUTES } from "@/lib/listing/options";

const TODAY = "2026-12-06";

describe("basicsSchema", () => {
  const valid = {
    title: "Full house contents",
    sale_type: "estate",
    description: "Furniture, tools and china.",
    highlights: ["Teak sideboard", "", "  Makita tools "],
    categories: ["furniture"],
    display_name: "  ",
  };

  it("accepts a valid listing and tidies optional fields", () => {
    const r = basicsSchema.parse(valid);
    expect(r.highlights).toEqual(["Teak sideboard", "Makita tools"]);
    expect(r.display_name).toBeNull();
  });

  it("requires at least one category and a title", () => {
    const r = basicsSchema.safeParse({ ...valid, title: " ", categories: [] });
    expect(r.success).toBe(false);
    const errors = fieldErrors(r.error!);
    expect(errors.title).toMatch(/title/);
    expect(errors.categories).toMatch(/category/);
  });

  it("rejects unknown categories and long titles", () => {
    expect(basicsSchema.safeParse({ ...valid, categories: ["weapons"] }).success).toBe(false);
    expect(basicsSchema.safeParse({ ...valid, title: "x".repeat(81) }).success).toBe(false);
  });
});

describe("tidy times (131)", () => {
  it("offers opening times on the hour or half hour only", () => {
    expect(HALF_HOURS[0]).toBe("05:00");
    expect(HALF_HOURS).toContain("09:30");
    expect(HALF_HOURS.at(-1)).toBe("21:00");
    expect(HALF_HOURS.every((t) => /:(00|30)$/.test(t))).toBe(true);
    expect(SLOT_MINUTES).toEqual([15, 30]);
  });
});

describe("datesSchema", () => {
  const schema = datesSchema(TODAY);
  const day = (date: string, open = "08:00", close = "15:00") => ({ date, open, close, discount_pct: "0" });

  it("sorts days and accepts up to four", () => {
    const r = schema.parse({ days: [day("2026-12-13"), day("2026-12-12")] });
    expect(r.days.map((d) => d.date)).toEqual(["2026-12-12", "2026-12-13"]);
  });

  it.each([
    [{ days: [] }, "days"],
    [{ days: [1, 2, 3, 4, 5].map((n) => day(`2026-12-1${n}`)) }, "days"],
    [{ days: [day("2026-12-06")] }, "days.0.date"],
    [{ days: [day("2026-12-12", "15:00", "08:00")] }, "days.0.close"],
    [{ days: [day("2026-12-12"), day("2026-12-12")] }, "days"],
    [{ days: [day("2026-12-12", "09:25", "15:00")] }, "days.0.open"],
    [{ days: [day("2026-12-12", "09:00", "15:45")] }, "days.0.close"],
  ])("rejects invalid input %#", (input, field) => {
    const r = schema.safeParse(input);
    expect(r.success).toBe(false);
    expect(Object.keys(fieldErrors(r.error!))).toContain(field);
  });
});

describe("locationSchema", () => {
  it("accepts an Australian address", () => {
    const r = locationSchema.parse({
      street: "1 Test St",
      suburb: "Marrickville",
      state: "NSW",
      postcode: "2204",
      address_reveal_hours: "48",
    });
    expect(r.address_reveal_hours).toBe(48);
  });

  it("rejects bad postcodes, reveal times and coordinates outside Australia", () => {
    const base = { street: "1 Test St", suburb: "X", state: "NSW", postcode: "2204", address_reveal_hours: "48" };
    expect(locationSchema.safeParse({ ...base, postcode: "220" }).success).toBe(false);
    expect(locationSchema.safeParse({ ...base, address_reveal_hours: "12" }).success).toBe(false);
    expect(locationSchema.safeParse({ ...base, lat: "51.5", lng: "-0.1" }).success).toBe(false);
  });
});

describe("entrySchema", () => {
  it("enforces the spec's ranges", () => {
    const day = {
      date: "2026-12-12",
      slots_enabled: true,
      slot_minutes: "15",
      slot_capacity: "10",
      max_party: "2",
      booked: "120",
      walk_ins: true,
    };
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [day] }).success).toBe(true);
    expect(entrySchema.safeParse({ first_hour_minutes: "45", days: [day] }).success).toBe(false);
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [{ ...day, slot_capacity: "41" }] }).success).toBe(
      false,
    );
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [{ ...day, slot_minutes: "25" }] }).success).toBe(
      false,
    );
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [{ ...day, max_party: "5" }] }).success).toBe(false);
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [{ ...day, max_party: "3" }] }).success).toBe(false);
    expect(entrySchema.safeParse({ first_hour_minutes: "60", days: [{ ...day, slot_minutes: "20" }] }).success).toBe(
      false,
    );
  });
});

describe("buyerInfoSchema", () => {
  it("requires a payment method", () => {
    const r = buyerInfoSchema.safeParse({
      payment_methods: [],
      access_flags: [],
      trailer_needed: false,
      contact_preference: "in_app",
    });
    expect(r.success).toBe(false);
    expect(Object.keys(fieldErrors(r.error!))).toEqual(expect.arrayContaining(["payment_methods"]));
  });
});

describe("missingFields", () => {
  const complete: CompletenessInput = {
    title: "Sale",
    sale_type: "estate",
    description: "Things",
    categories: ["furniture"],
    days: [{ day_date: "2026-12-12" }],
    street: "1 Test St",
    suburb: "Marrickville",
    state: "NSW",
    postcode: "2204",
    hasLocation: true,
    photoCount: 5,
    photoRoomCount: 2,
    payment_methods: ["cash"],
    pricing_style: "priced",
    price_cap_cents: null,
  };

  it("is empty for a complete listing", () => {
    expect(missingFields(complete, TODAY)).toEqual([]);
  });

  it("points each gap at the step that fixes it", () => {
    const missing = missingFields(
      { ...complete, photoCount: 4, hasLocation: false, days: [{ day_date: "2026-12-01" }] },
      TODAY,
    );
    expect(missing.map((m) => [m.key, m.step])).toEqual([
      ["days_in_past", "dates"],
      ["address", "location"],
      ["photos", "rooms"],
    ]);
  });

  it("needs photos across two rooms and a cap for the price-cap style", () => {
    const missing = missingFields({ ...complete, photoRoomCount: 1, pricing_style: "price_cap" }, TODAY);
    expect(missing.map((m) => [m.key, m.step])).toEqual([
      ["photo_rooms", "rooms"],
      ["price_cap", "pricing"],
    ]);
  });
});

describe("wizard steps", () => {
  it("runs from basics to review", () => {
    expect(WIZARD_STEPS[0]!.slug).toBe("basics");
    expect(nextStep("basics")).toBe("dates");
    expect(nextStep("review")).toBeNull();
    expect(previousStep("basics")).toBeNull();
    expect(previousStep("rooms")).toBe("entry");
    expect(nextStep("rooms")).toBe("pricing");
  });
});
