import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyDoorEvent,
  canReportNobody,
  canRunLate,
  currentSlotIndex,
  delayExplainer,
  doorStatus,
  earlyBirds,
  findBookings,
  houseInside,
  laterOutcome,
  MORE_ADULTS_NOTE,
  partyHint,
  slotInside,
  whoCame,
  mapsUrl,
  ordinal,
  ticketPhase,
  type DelayPreview,
  type DoorBooking,
  type DoorManifest,
  type MyBooking,
} from "@/lib/entry/format";
import { ENTRY_EMAIL_TYPES, entryEmail } from "@/lib/email/templates/entry";

// A fixed Saturday in Sydney: 8:00 to 2:00, 15-minute times from 8:00 (members' hour 8:00–9:00).
const TZ = "Australia/Sydney";
const at = (hhmm: string) => new Date(`2026-12-12T${hhmm}:00+11:00`);
const iso = (hhmm: string) => at(hhmm).toISOString();

function booking(over: Partial<MyBooking> = {}): MyBooking {
  return {
    id: "b1",
    sale_id: "s1",
    sale_title: "Smith family sale",
    sale_slug: "smith",
    display_name: "Smith family",
    suburb: "Marrickville",
    timezone: TZ,
    status: "booked",
    code: "PRX7",
    party_size: 2,
    cancel_reason: null,
    tentative_until: null,
    slot_id: "t830",
    starts_at: iso("08:30"),
    ends_at: iso("08:45"),
    members_only: true,
    previous_starts_at: null,
    sale_day_id: "d1",
    day_date: "2026-12-12",
    opens_at: iso("08:00"),
    closes_at: iso("14:00"),
    doors_open_at: null,
    delay_minutes: null,
    delay_mode: null,
    walk_ins_from: iso("10:00"),
    checkin_opens_at: iso("08:00"),
    checked_in_at: null,
    delay_notice_id: null,
    created_at: iso("07:00"),
    admitted_at: null,
    left_at: null,
    ...over,
  };
}

describe("ticket phases (fixed clock)", () => {
  it('opens "I\'m here" 30 minutes before the time', () => {
    expect(ticketPhase(booking(), at("07:59"))).toBe("upcoming");
    expect(ticketPhase(booking(), at("08:00"))).toBe("checkin");
    expect(ticketPhase(booking(), at("08:44"))).toBe("checkin");
  });
  it("offers the three choices once the time has passed, until the day ends", () => {
    expect(ticketPhase(booking(), at("08:45"))).toBe("passed");
    expect(ticketPhase(booking({ status: "missed" }), at("09:30"))).toBe("passed");
    expect(ticketPhase(booking({ status: "missed" }), at("14:00"))).toBe("ended");
  });
  it("shows absent during the time, then the choices", () => {
    expect(ticketPhase(booking({ status: "absent" }), at("08:40"))).toBe("absent");
    expect(ticketPhase(booking({ status: "absent" }), at("08:50"))).toBe("passed");
  });
  it("maps the other statuses", () => {
    expect(ticketPhase(booking({ status: "checked_in" }), at("08:31"))).toBe("here");
    expect(ticketPhase(booking({ status: "admitted" }), at("08:31"))).toBe("inside");
    expect(ticketPhase(booking({ status: "tentative" }), at("08:31"))).toBe("tentative");
    expect(ticketPhase(booking({ status: "cancelled" }), at("08:31"))).toBe("cancelled");
  });
  it('only offers "Nobody\'s here yet?" during their own time', () => {
    expect(canReportNobody(booking(), at("08:29"))).toBe(false);
    expect(canReportNobody(booking(), at("08:30"))).toBe(true);
    expect(canReportNobody(booking(), at("08:45"))).toBe(false);
    expect(canReportNobody(booking({ status: "admitted" }), at("08:35"))).toBe(false);
  });
  it("offers Running late? until the time ends", () => {
    expect(canRunLate(booking(), at("08:44"))).toBe(true);
    expect(canRunLate(booking(), at("08:45"))).toBe(false);
    expect(canRunLate(booking({ status: "checked_in" }), at("08:35"))).toBe(false);
  });
});

describe("How long will you be?", () => {
  const ctx = { party: 2, tz: TZ, walkInsFrom: iso("10:00"), now: at("08:20") };
  it("shows the time it would give", () => {
    expect(laterOutcome({ minutes: 30, slot_id: "t900", starts_at: iso("09:00") }, ctx)).toBe("9:00am · room for 2");
  });
  it("points to walk-ins when they'd arrive after booked times, else the waitlist", () => {
    expect(laterOutcome({ minutes: 120, slot_id: null, starts_at: null }, ctx)).toBe("Walk in from 10:00am");
    expect(laterOutcome({ minutes: 15, slot_id: null, starts_at: null }, ctx)).toBe("Join the waitlist");
  });
});

describe("small helpers", () => {
  it("ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "103rd",
    ]);
  });
  it("directions open Apple Maps on Apple devices, Google Maps elsewhere", () => {
    expect(mapsUrl("5 Bilby St", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)")).toMatch(/^https:\/\/maps\.apple\.com\//);
    expect(mapsUrl("5 Bilby St", "Mozilla/5.0 (Linux; Android 15)")).toMatch(
      /^https:\/\/www\.google\.com\/maps\/dir\//,
    );
  });
  it("explains a delay plainly", () => {
    const p: DelayPreview = {
      allowed: true,
      reason: null,
      mode: "catch_up",
      people_waiting: 18,
      catch_up_limit: 20,
      opens_at: iso("07:00"),
      new_opens_at: iso("07:30"),
      max_minutes: 30,
      available_until: iso("07:30"),
    };
    expect(delayExplainer(p, TZ)).toBe(
      "18 people booked before 7:30am will all go in together at 7:30am, members first in booking order. Later times stay as they are.",
    );
    expect(delayExplainer({ ...p, mode: "move_back" }, TZ)).toMatch(/^Every booked time moves back/);
  });
});

// ---------------------------------------------------------------------------
// Door mode: roll call and the offline list
// ---------------------------------------------------------------------------
const slot = (id: string, hhmm: string, end: string, members = false, capacity = 4) => ({
  id,
  starts_at: iso(hhmm),
  ends_at: iso(end),
  capacity,
  members_only: members,
});
const door = (over: Partial<DoorBooking> & Pick<DoorBooking, "id" | "slot_id">): DoorBooking => ({
  code: "AAAA",
  name: "Sam R.",
  party_size: 1,
  status: "booked",
  member: false,
  checked_in_at: null,
  previous_slot_id: null,
  ...over,
});
function manifest(bookings: DoorBooking[], members = false): DoorManifest {
  return {
    generated_at: iso("08:00"),
    sale_id: "s1",
    sale_title: "Smith family sale",
    sale_day_id: "d1",
    day_date: "2026-12-12",
    timezone: TZ,
    opens_at: iso("08:00"),
    closes_at: iso("14:00"),
    doors_open_at: null,
    booked_entry_until: iso("10:00"),
    walk_ins: true,
    walk_in_count: 0,
    checkin_open_minutes: 30,
    slots: [slot("a", "08:30", "08:45", members), slot("b", "08:45", "09:00", members), slot("c", "09:00", "09:15")],
    bookings,
  };
}

describe("roll call early birds", () => {
  it("offers none when the time is full", () => {
    const m = manifest([
      door({ id: "1", slot_id: "a", party_size: 4, status: "checked_in" }),
      door({ id: "2", slot_id: "b", status: "checked_in", checked_in_at: iso("08:20") }),
    ]);
    expect(earlyBirds(m, "a")).toEqual([]);
  });
  it("offers those here early, in booking-time order, while there's room", () => {
    const m = manifest([
      door({ id: "1", slot_id: "a", party_size: 2, status: "absent" }),
      door({ id: "2", slot_id: "a", party_size: 2, status: "admitted" }),
      door({ id: "late", slot_id: "c", status: "checked_in", checked_in_at: iso("08:10") }),
      door({ id: "early", slot_id: "b", status: "checked_in", checked_in_at: iso("08:25") }),
      door({ id: "big", slot_id: "b", party_size: 4, status: "checked_in", checked_in_at: iso("08:15") }),
      door({ id: "notyet", slot_id: "b", status: "booked" }),
    ]);
    // Room for 2 (the absent party doesn't count): "big" doesn't fit, then 8:45 before 9:00.
    expect(earlyBirds(m, "a").map((b) => b.id)).toEqual(["early", "late"]);
  });
  it("offers only members during members' hour", () => {
    const m = manifest(
      [
        door({ id: "free", slot_id: "b", status: "checked_in", checked_in_at: iso("08:10") }),
        door({ id: "member", slot_id: "c", status: "checked_in", member: true, checked_in_at: iso("08:20") }),
      ],
      true,
    );
    expect(earlyBirds(m, "a").map((b) => b.id)).toEqual(["member"]);
  });
});

describe("leaving and who came (133, 134)", () => {
  it("shows Left once someone has left, and the ticket says so", () => {
    const s = slot("a", "08:30", "08:45");
    expect(doorStatus(door({ id: "1", slot_id: "a", status: "admitted", left_at: iso("09:10") }), s, at("09:20"))).toBe(
      "left",
    );
    expect(ticketPhase(booking({ status: "admitted", admitted_at: iso("08:31") }), at("08:50"))).toBe("inside");
    expect(
      ticketPhase(booking({ status: "admitted", admitted_at: iso("08:31"), left_at: iso("09:00") }), at("09:05")),
    ).toBe("left");
  });
  it("records who came at the door, and the first leave wins", () => {
    let m = manifest([door({ id: "1", slot_id: "a", party_size: 2 }), door({ id: "2", slot_id: "a" })]);
    m = applyDoorEvent(m, { id: "e1", kind: "admit", booking_id: "1", adults: 1, kids: 3, at: iso("08:31") });
    m = applyDoorEvent(m, { id: "e2", kind: "admit", booking_id: "2", at: iso("08:32") });
    expect(m.bookings[0]).toMatchObject({ arrived_adults: 1, arrived_kids: 3 });
    expect(m.bookings[1]).toMatchObject({ arrived_adults: 1, arrived_kids: 0 });
    expect(slotInside(m.bookings, "a")).toBe(2);
    expect(houseInside(m.bookings)).toEqual({ adults: 2, kids: 3 });
    m = applyDoorEvent(m, { id: "e3", kind: "leave", booking_id: "1", at: iso("09:00") });
    m = applyDoorEvent(m, { id: "e4", kind: "leave", booking_id: "1", at: iso("09:30") });
    expect(m.bookings[0]!.left_at).toBe(iso("09:00"));
    expect(slotInside(m.bookings, "a")).toBe(1);
    expect(houseInside(m.bookings)).toEqual({ adults: 1, kids: 0 });
    // Leaving before being let in does nothing.
    m = applyDoorEvent(manifest([door({ id: "3", slot_id: "a" })]), {
      id: "e5",
      kind: "leave",
      booking_id: "3",
      at: iso("08:40"),
    });
    expect(m.bookings[0]!.left_at).toBeUndefined();
  });
  it("talks about adults, with children welcome", () => {
    expect(partyHint(2)).toBe("Up to 2 adults per booking. Children are welcome and don't need a place.");
    expect(partyHint(1)).toBe("1 adult per booking. Children are welcome and don't need a place.");
    expect(MORE_ADULTS_NOTE).toBe("Bringing more adults? Ask them to book their own time on the app.");
    expect(whoCame(2, 0)).toBe("2 adults");
    expect(whoCame(1, 3)).toBe("1 adult and 3 children");
  });
});

describe("door statuses and the offline list", () => {
  it("names the four statuses, plus time passed", () => {
    const s = slot("a", "08:30", "08:45");
    expect(doorStatus(door({ id: "1", slot_id: "a" }), s, at("08:31"))).toBe("not_here");
    expect(doorStatus(door({ id: "1", slot_id: "a", status: "checked_in" }), s, at("08:31"))).toBe("here");
    expect(doorStatus(door({ id: "1", slot_id: "a", status: "admitted" }), s, at("08:50"))).toBe("inside");
    expect(doorStatus(door({ id: "1", slot_id: "a", status: "absent" }), s, at("08:31"))).toBe("absent");
    expect(doorStatus(door({ id: "1", slot_id: "a" }), s, at("08:45"))).toBe("passed");
  });
  it("finds the current time", () => {
    const m = manifest([]);
    expect(currentSlotIndex(m.slots, at("08:00"))).toBe(0);
    expect(currentSlotIndex(m.slots, at("08:50"))).toBe(1);
    expect(currentSlotIndex(m.slots, at("11:00"))).toBe(2);
  });
  it("applies taps the way the server does: first one wins", () => {
    let m = manifest([door({ id: "1", slot_id: "a" }), door({ id: "2", slot_id: "c", status: "checked_in" })]);
    m = applyDoorEvent(m, { id: "e1", kind: "check_in", booking_id: "1", at: iso("08:31") });
    m = applyDoorEvent(m, { id: "e2", kind: "check_in", booking_id: "1", at: iso("08:33") });
    expect(m.bookings[0]).toMatchObject({ status: "checked_in", checked_in_at: iso("08:31") });
    m = applyDoorEvent(m, { id: "e3", kind: "admit", booking_id: "2", slot_id: "a", at: iso("08:35") });
    expect(m.bookings[1]).toMatchObject({ status: "admitted", slot_id: "a", previous_slot_id: "c" });
    m = applyDoorEvent(m, { id: "e4", kind: "walk_in", delta: 1, at: iso("10:01") });
    m = applyDoorEvent(m, { id: "e5", kind: "walk_in", delta: -3, at: iso("10:02") });
    expect(m.walk_in_count).toBe(0);
  });
  it("finds a name or a code across the day", () => {
    const list = [
      door({ id: "1", slot_id: "a", name: "Robyn T.", code: "MSZ4" }),
      door({ id: "2", slot_id: "c", name: "Rob M." }),
    ];
    expect(findBookings(list, "rob").map((b) => b.id)).toEqual(["1", "2"]);
    expect(findBookings(list, "msz4").map((b) => b.id)).toEqual(["1"]);
    expect(findBookings(list, "  ")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Copy (acceptance: no buyer-facing copy says "strike" or "penalty"; no urgency or exclamation marks)
// ---------------------------------------------------------------------------
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
}

describe("buyer copy", () => {
  const buyerSources = [
    ...files("src/components/entry"),
    ...files("src/app/me/bookings"),
    "src/app/guide/buying/page.tsx",
    "src/app/bookings/actions.ts",
    "src/lib/email/templates/entry.tsx",
    "src/app/help/page.tsx",
    "src/components/help/help-form.tsx",
  ];

  it("never offers a phone number to call (132)", () => {
    for (const f of [...files("src/app"), ...files("src/components")]) {
      const text = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(text, f).not.toMatch(/href=\{?[`"']tel:|\bCall us\b|1800\s?\d{3}/);
    }
  });

  it("never says strike or penalty", () => {
    for (const f of buyerSources) {
      // Comments may name the internal table; only the words people read matter.
      const text = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(text, f).not.toMatch(/\bstrikes?\b|\bpenalt(y|ies)\b/i);
    }
  });

  it("emails are plain: no exclamation marks, strikes or penalties", () => {
    const payload = {
      sale_title: "Smith family sale",
      sale_id: "s1",
      booking_id: "b1",
      starts_at: iso("08:30"),
      expires_at: iso("07:52"),
      new_time: iso("09:00"),
      until: iso("08:00"),
      reply_by: iso("08:00"),
      code: "PRX7",
      party_size: 2,
      minutes: 30,
      reports: 3,
      from: "Jane",
      excerpt: "The gate is locked.",
    };
    for (const type of ENTRY_EMAIL_TYPES) {
      const c = entryEmail(type, payload, TZ);
      expect(c, type).not.toBeNull();
      const all = [c!.subject, c!.preview, ...c!.lines].join(" ");
      expect(all, type).not.toMatch(/!|\bstrike|\bpenalt|hurry|don't miss|last chance/i);
    }
    expect(entryEmail("help_request", { ...payload, sale_day: true }, TZ)!.subject).toBe(
      "Sale day: Help message from Jane",
    );
    expect(entryEmail("booking_confirmed", payload, TZ)!.subject).toBe(
      "You're booked: Smith family sale, Sat 12 Dec at 8:30am",
    );
  });
});
