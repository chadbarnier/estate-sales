import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeFilterCount,
  dateRange,
  filtersHref,
  parseFilters,
  toSearchParams,
  EMPTY_FILTERS,
} from "@/lib/discovery/filters";
import { addressMessage, addressState, dateSpan, distanceLabel, groupByDay, phaseLabel } from "@/lib/discovery/format";
import { buildIcs, escapeIcs, foldLine, googleCalendarUrl, type CalendarSale } from "@/lib/discovery/calendar";
import { shareLinks, withRef } from "@/lib/discovery/share";

afterEach(() => vi.useRealTimers());

describe("filter parsing", () => {
  it("keeps valid values and drops the rest", () => {
    const f = parseFilters({
      q: "  teak sideboard ",
      when: "weekend",
      type: ["estate", "garage"],
      category: "furniture,nope,books",
      payment: ["card", "cheque"],
      entry: "walk_ins",
      access: "wheelchair",
      radius: "7",
      sort: "cheapest",
      view: "map",
    });
    expect(f).toMatchObject({
      q: "teak sideboard",
      when: "weekend",
      types: ["estate"],
      categories: ["furniture", "books"],
      payment: ["card"],
      entry: ["walk_ins"],
      access: ["wheelchair"],
      radius: null,
      sort: "soonest",
      view: "map",
    });
    expect(activeFilterCount(f)).toBe(7);
  });

  it("rounds the buyer's location to about a kilometre", () => {
    const f = parseFilters({ lat: "-33.912345", lng: "151.156789", radius: "10" });
    expect(f).toMatchObject({ lat: -33.91, lng: 151.16, radius: 10 });
    expect(parseFilters({ lat: "999", lng: "151" }).lat).toBeNull();
  });

  it("only uses picked dates with 'Pick dates', and orders them", () => {
    expect(parseFilters({ when: "dates", from: "2026-12-20", to: "2026-12-12" })).toMatchObject({
      from: "2026-12-12",
      to: "2026-12-20",
    });
    expect(parseFilters({ when: "today", from: "2026-12-12" }).from).toBeNull();
    expect(parseFilters({ when: "dates", from: "12/12/2026" }).from).toBeNull();
  });

  it("round-trips through the URL, leaving defaults out", () => {
    const f = parseFilters({ q: "vinyl", when: "week", category: ["books", "vinyl_music"], sort: "newest" });
    expect(parseFilters(toSearchParams(f))).toEqual(f);
    expect(filtersHref(EMPTY_FILTERS)).toBe("/sales");
    expect(filtersHref({ q: "lamps" })).toBe("/sales?q=lamps");
  });
});

describe("date ranges in Sydney time (fake clock)", () => {
  // 2026-12-09 is a Wednesday.
  it("this weekend from a weekday is the coming Saturday and Sunday", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T01:00:00Z")); // Wed 12pm in Sydney
    expect(dateRange({ when: "weekend", from: null, to: null })).toEqual({ from: "2026-12-12", to: "2026-12-13" });
    expect(dateRange({ when: "today", from: null, to: null })).toEqual({ from: "2026-12-09", to: "2026-12-09" });
    expect(dateRange({ when: "week", from: null, to: null })).toEqual({ from: "2026-12-09", to: "2026-12-15" });
    expect(dateRange({ when: "any", from: null, to: null })).toBeNull();
  });

  it("uses the Sydney date, not UTC, near midnight", () => {
    // Friday 2pm UTC = Saturday 1am in Sydney (AEDT).
    const now = new Date("2026-12-11T14:00:00Z");
    expect(dateRange({ when: "weekend", from: null, to: null }, now)).toEqual({ from: "2026-12-12", to: "2026-12-13" });
    expect(dateRange({ when: "today", from: null, to: null }, now)).toEqual({ from: "2026-12-12", to: "2026-12-12" });
  });

  it("on a Sunday, this weekend is just today", () => {
    expect(dateRange({ when: "weekend", from: null, to: null }, new Date("2026-12-13T00:00:00Z"))).toEqual({
      from: "2026-12-13",
      to: "2026-12-13",
    });
  });
});

describe("sale formatting", () => {
  it("formats date spans", () => {
    expect(dateSpan("2026-12-12", "2026-12-12")).toBe("Sat 12 Dec");
    expect(dateSpan("2026-12-12", "2026-12-13")).toBe("Sat 12 – Sun 13 Dec");
    expect(dateSpan("2027-01-31", "2027-02-01")).toBe("Sun 31 Jan – Mon 1 Feb");
  });

  it("explains when the address appears, by viewer", () => {
    const sale = {
      address_revealed: false,
      phase: "upcoming",
      reveal_at: "2026-12-10T21:00:00Z",
      address_reveal_hours: 48,
    };
    expect(addressMessage(addressState(sale, false), "Australia/Sydney")).toBe(
      "Sign in to see the address. It appears 48 hours before the sale opens.",
    );
    expect(addressMessage(addressState(sale, true), "Australia/Sydney")).toMatch(
      /^The address appears here on Fri,? 11 Dec/,
    );
    expect(addressState({ ...sale, address_revealed: true }, true)).toEqual({ kind: "shown" });
    expect(addressState({ ...sale, phase: "ended" }, true)).toEqual({ kind: "ended" });
  });

  it("labels phases and distance", () => {
    const now = new Date("2026-12-11T22:00:00Z"); // Sat 9am Sydney
    expect(phaseLabel({ phase: "upcoming", first_day: "2026-12-12", timezone: "Australia/Sydney" }, now)).toBe(
      "Opens today",
    );
    expect(phaseLabel({ phase: "open", first_day: "2026-12-12", timezone: "Australia/Sydney" }, now)).toBe("Open now");
    expect(distanceLabel(0)).toBe("Under 1 km away");
    expect(distanceLabel(12)).toBe("About 12 km away");
    expect(distanceLabel(null)).toBe("");
  });

  it("groups saved sales by day", () => {
    const groups = groupByDay(
      [
        { id: "a", days: ["2026-12-13", "2026-12-12"] },
        { id: "b", days: ["2026-12-12"] },
      ],
      (x) => x.days,
    );
    expect(groups.map((g) => [g.date, g.items.map((i) => i.id)])).toEqual([
      ["2026-12-12", ["a", "b"]],
      ["2026-12-13", ["a"]],
    ]);
  });
});

describe("add to calendar", () => {
  const sale: CalendarSale = {
    id: "abc",
    title: "Tools, china; and more",
    url: "https://example.com/sales/tools-abc",
    suburb: "Marrickville",
    state: "NSW",
    postcode: "2204",
    street: null,
    revealAt: "2026-12-10T21:00:00Z",
    days: [
      { date: "2026-12-12", opens_at: "2026-12-11T21:00:00Z", closes_at: "2026-12-12T03:00:00Z" },
      { date: "2026-12-13", opens_at: "2026-12-12T22:00:00Z", closes_at: "2026-12-13T03:00:00Z" },
    ],
  };

  it("builds one event per day in UTC, with no street before reveal", () => {
    const ics = buildIcs(sale, new Date("2026-12-01T00:00:00Z"));
    const unfolded = ics.replace(/\r\n /g, "");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTART:20261211T210000Z");
    expect(ics).toContain("DTEND:20261213T030000Z");
    expect(ics).toContain("SUMMARY:Tools\\, china\\; and more");
    expect(ics).toContain("LOCATION:Marrickville NSW 2204");
    expect(unfolded).toContain("full address appears on the sale page");
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it("includes the street once revealed", () => {
    const ics = buildIcs({ ...sale, street: "17 Quokka Lane" });
    expect(ics).toContain("LOCATION:17 Quokka Lane\\, Marrickville NSW 2204");
    expect(ics).not.toContain("full address appears");
  });

  it("escapes and folds", () => {
    expect(escapeIcs("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne");
    const folded = foldLine(`DESCRIPTION:${"x".repeat(200)}`);
    expect(folded.split("\r\n ").join("")).toBe(`DESCRIPTION:${"x".repeat(200)}`);
  });

  it("makes a Google Calendar link per day", () => {
    const u = new URL(googleCalendarUrl(sale, sale.days[0]!));
    expect(u.searchParams.get("dates")).toBe("20261211T210000Z/20261212T030000Z");
    expect(u.searchParams.get("location")).toBe("Marrickville NSW 2204");
  });
});

describe("share links", () => {
  it("tag every link with its channel", () => {
    expect(withRef("https://example.com/sales/x?a=1", "copy")).toBe("https://example.com/sales/x?a=1&ref=copy");
    for (const link of shareLinks("https://example.com/sales/x", "Estate sale")) {
      expect(decodeURIComponent(link.href)).toContain(`ref=${link.channel}`);
    }
  });
});
