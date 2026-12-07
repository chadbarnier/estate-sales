import { describe, expect, it } from "vitest";
import { displayDate, displayTime, localTime, todayIn } from "@/lib/time";

describe("time formatting in the sale's timezone", () => {
  it("formats across daylight saving", () => {
    // 2027-01-08T21:00Z is 8am AEDT; 2027-04-03T22:00Z is 8am AEST.
    expect(localTime("2027-01-08T21:00:00Z")).toBe("08:00");
    expect(localTime("2027-04-03T22:00:00Z")).toBe("08:00");
    expect(displayTime("2027-01-08T21:30:00Z")).toBe("8:30am");
  });

  it("knows Sydney's date when UTC is still yesterday", () => {
    expect(todayIn("Australia/Sydney", new Date("2026-12-05T20:00:00Z"))).toBe("2026-12-06");
  });

  it("formats calendar dates without shifting the day", () => {
    expect(displayDate("2026-12-12")).toBe("Saturday 12 December");
  });
});
