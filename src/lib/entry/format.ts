/**
 * Entry queue rules the screens need, kept pure so Vitest can check them with a fixed clock.
 * The database is the authority: these only decide what to show.
 */
import { displayTime } from "@/lib/time";

export type BookingStatus = "booked" | "checked_in" | "absent" | "admitted" | "tentative" | "cancelled" | "missed";

export interface MyBooking {
  id: string;
  sale_id: string;
  sale_title: string | null;
  sale_slug: string | null;
  display_name: string | null;
  suburb: string | null;
  timezone: string;
  status: string;
  code: string;
  party_size: number;
  cancel_reason: string | null;
  tentative_until: string | null;
  slot_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  members_only: boolean | null;
  previous_starts_at: string | null;
  sale_day_id: string | null;
  day_date: string | null;
  opens_at: string | null;
  closes_at: string | null;
  doors_open_at: string | null;
  delay_minutes: number | null;
  delay_mode: string | null;
  walk_ins_from: string | null;
  checkin_opens_at: string | null;
  checked_in_at: string | null;
  delay_notice_id: string | null;
  created_at: string;
  admitted_at: string | null;
  left_at: string | null;
}

/** What the ticket shows. */
export type TicketPhase =
  | "upcoming" // booked, "I'm here" not open yet
  | "checkin" // booked, "I'm here" open
  | "here" // checked in
  | "inside" // let in
  | "left" // let in, and has left (134)
  | "absent" // marked absent at roll call
  | "passed" // time passed with no word (or already a missed booking), still today
  | "ended" // the day is over, or a missed booking from an earlier day
  | "tentative"
  | "cancelled";

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);

export function ticketPhase(b: MyBooking, now: Date): TicketPhase {
  const t = now.getTime();
  const dayOver = t >= ms(b.closes_at);
  switch (b.status) {
    case "cancelled":
      return "cancelled";
    case "admitted":
      return b.left_at ? "left" : "inside";
    case "tentative":
      return "tentative";
    case "checked_in":
      return "here";
    case "absent":
      return t >= ms(b.ends_at) ? (dayOver ? "ended" : "passed") : "absent";
    case "missed":
      return dayOver ? "ended" : "passed";
    default:
      if (t >= ms(b.ends_at)) return dayOver ? "ended" : "passed";
      return t >= ms(b.checkin_opens_at) ? "checkin" : "upcoming";
  }
}

/** Live bookings are the ones a buyer can still act on. */
export function isLive(b: Pick<MyBooking, "status">): boolean {
  return ["booked", "checked_in", "absent", "tentative"].includes(b.status);
}

/** "Nobody's here yet?" is only offered during the person's own time (117). */
export function canReportNobody(b: MyBooking, now: Date): boolean {
  const t = now.getTime();
  return ["booked", "checked_in", "absent"].includes(b.status) && t >= ms(b.starts_at) && t < ms(b.ends_at);
}

/** "Running late?" is for a booking whose time hasn't finished. */
export function canRunLate(b: MyBooking, now: Date): boolean {
  return ["booked", "absent"].includes(b.status) && now.getTime() < ms(b.ends_at);
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10];
  return `${n}${s ?? "th"}`;
}

export function people(n: number): string {
  return n === 1 ? "1 person" : `${n} people`;
}

/** Bookings are for adults; children come free (133). */
export function adults(n: number): string {
  return n === 1 ? "1 adult" : `${n} adults`;
}

export function children(n: number): string {
  return n === 1 ? "1 child" : `${n} children`;
}

export function partyHint(maxParty: number): string {
  return `${maxParty === 1 ? "1 adult per booking" : `Up to ${maxParty} adults per booking`}. Children are welcome and don't need a place.`;
}

export const MORE_ADULTS_NOTE = "Bringing more adults? Ask them to book their own time on the app.";

/** Who came, as the door recorded it (133): "2 adults and 3 children". */
export function whoCame(adultsCame: number, kids: number): string {
  return kids > 0 ? `${adults(adultsCame)} and ${children(kids)}` : adults(adultsCame);
}

/** Directions open Apple Maps on Apple devices and Google Maps everywhere else (120). */
export function mapsUrl(address: string, userAgent: string): string {
  const q = encodeURIComponent(address);
  return /iPhone|iPad|iPod|Macintosh/i.test(userAgent)
    ? `https://maps.apple.com/?daddr=${q}`
    : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

/** "How long will you be?" choices (112). */
export const LATER_MINUTES = [15, 30, 60] as const;
export function laterLabel(minutes: number): string {
  return minutes === 60 ? "About an hour" : `About ${minutes} minutes`;
}

export interface LaterChoice {
  minutes: number;
  slot_id: string | null;
  starts_at: string | null;
}

/** The line under each choice: the time they'd get, or what happens with no time. */
export function laterOutcome(
  c: LaterChoice,
  ctx: { party: number; tz: string; walkInsFrom: string | null; now: Date },
): string {
  if (c.starts_at) return `${displayTime(c.starts_at, ctx.tz)} · room for ${ctx.party}`;
  const arrive = ctx.now.getTime() + c.minutes * 60_000;
  if (ctx.walkInsFrom && arrive >= ms(ctx.walkInsFrom)) return `Walk in from ${displayTime(ctx.walkInsFrom, ctx.tz)}`;
  return "Join the waitlist";
}

// ---------------------------------------------------------------------------
// Door mode
// ---------------------------------------------------------------------------

export interface DoorSlot {
  id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  members_only: boolean;
}

export interface DoorBooking {
  id: string;
  slot_id: string;
  code: string;
  name: string;
  party_size: number;
  status: string;
  member: boolean;
  checked_in_at: string | null;
  previous_slot_id: string | null;
  /** Set when they leave: by the door ("They've left") or by them ("I've left"), whichever is first (134). */
  left_at?: string | null;
  /** Who actually came, recorded when let in (133). */
  arrived_adults?: number | null;
  arrived_kids?: number | null;
}

export interface DoorManifest {
  generated_at: string;
  sale_id: string;
  sale_title: string;
  sale_day_id: string;
  day_date: string;
  timezone: string;
  opens_at: string;
  closes_at: string;
  doors_open_at: string | null;
  booked_entry_until: string | null;
  walk_ins: boolean;
  walk_in_count: number;
  checkin_open_minutes: number;
  slots: DoorSlot[];
  bookings: DoorBooking[];
}

export type DoorEventKind = "check_in" | "absent" | "admit" | "leave" | "walk_in";
export interface DoorEvent {
  id: string;
  kind: DoorEventKind;
  booking_id?: string;
  slot_id?: string;
  delta?: number;
  /** admit: who came (133). */
  adults?: number;
  kids?: number;
  at: string;
}

/** The statuses the family sees (104, 107, 134), plus "Time passed" for anyone whose time ended. */
export type DoorStatus = "not_here" | "here" | "inside" | "left" | "absent" | "passed";

export const DOOR_STATUS_LABEL: Record<DoorStatus, string> = {
  not_here: "Not here yet",
  here: "Here",
  inside: "Inside",
  left: "Left",
  absent: "Absent",
  passed: "Time passed",
};

export function doorStatus(b: DoorBooking, slot: DoorSlot | undefined, now: Date): DoorStatus {
  if (b.status === "admitted") return b.left_at ? "left" : "inside";
  if (b.status === "checked_in") return "here";
  if (b.status === "missed") return "passed";
  if (slot && now.getTime() >= ms(slot.ends_at)) return "passed";
  return b.status === "absent" ? "absent" : "not_here";
}

/** The time whose line is at the door now: the latest one that has started, else the first. */
export function currentSlotIndex(slots: DoorSlot[], now: Date): number {
  let idx = 0;
  slots.forEach((s, i) => {
    if (ms(s.starts_at) <= now.getTime()) idx = i;
  });
  return idx;
}

/** People counted against a time's places: everyone not marked absent. */
export function slotPeople(bookings: DoorBooking[], slotId: string): number {
  return bookings
    .filter((b) => b.slot_id === slotId && ["booked", "checked_in", "admitted"].includes(b.status))
    .reduce((n, b) => n + b.party_size, 0);
}

/** Adults from this time who are inside now: let in and not left (134). */
export function slotInside(bookings: DoorBooking[], slotId: string): number {
  return bookings
    .filter((b) => b.slot_id === slotId && b.status === "admitted" && !b.left_at)
    .reduce((n, b) => n + (b.arrived_adults ?? b.party_size), 0);
}

/** Everyone with a booking who is in the house now (walk-ins aren't tracked in or out). */
export function houseInside(bookings: DoorBooking[]): { adults: number; kids: number } {
  return bookings
    .filter((b) => b.status === "admitted" && !b.left_at)
    .reduce(
      (n, b) => ({ adults: n.adults + (b.arrived_adults ?? b.party_size), kids: n.kids + (b.arrived_kids ?? 0) }),
      { adults: 0, kids: 0 },
    );
}

/**
 * Roll call early birds: people booked for a later time who have tapped "I'm here". Offered only
 * while this time has room, in booking-time order, and only members during members' hour.
 */
export function earlyBirds(m: Pick<DoorManifest, "slots" | "bookings">, slotId: string): DoorBooking[] {
  const slot = m.slots.find((s) => s.id === slotId);
  if (!slot) return [];
  let room = slot.capacity - slotPeople(m.bookings, slotId);
  if (room <= 0) return [];
  const later = new Map(m.slots.filter((s) => ms(s.starts_at) > ms(slot.starts_at)).map((s) => [s.id, s.starts_at]));
  const out: DoorBooking[] = [];
  const waiting = m.bookings
    .filter((b) => b.status === "checked_in" && later.has(b.slot_id) && (!slot.members_only || b.member))
    .sort((a, b) => ms(later.get(a.slot_id)!) - ms(later.get(b.slot_id)!) || ms(a.checked_in_at) - ms(b.checked_in_at));
  for (const b of waiting) {
    if (b.party_size > room) continue;
    out.push(b);
    room -= b.party_size;
    if (room <= 0) break;
  }
  return out;
}

/** Apply a tap to the saved list straight away, the same way the server will (first one wins). */
export function applyDoorEvent(m: DoorManifest, e: DoorEvent): DoorManifest {
  if (e.kind === "walk_in") return { ...m, walk_in_count: Math.max(0, m.walk_in_count + (e.delta ?? 1)) };
  const bookings = m.bookings.map((b) => {
    if (b.id !== e.booking_id) return b;
    if (e.kind === "check_in" && ["booked", "absent", "missed"].includes(b.status))
      return { ...b, status: "checked_in", checked_in_at: e.at };
    if (e.kind === "absent" && b.status === "checked_in") return { ...b, status: "absent", checked_in_at: null };
    if (e.kind === "leave" && b.status === "admitted" && !b.left_at) return { ...b, left_at: e.at };
    if (e.kind === "admit" && ["booked", "checked_in", "absent", "missed"].includes(b.status)) {
      const moved = e.slot_id && e.slot_id !== b.slot_id;
      return {
        ...b,
        status: "admitted",
        arrived_adults: e.adults ?? b.party_size,
        arrived_kids: e.kids ?? 0,
        checked_in_at: b.checked_in_at ?? e.at,
        previous_slot_id: moved ? b.slot_id : b.previous_slot_id,
        slot_id: e.slot_id ?? b.slot_id,
      };
    }
    return b;
  });
  return { ...m, bookings };
}

/** Find a name across the whole day (109): first name or surname initial, or the code. */
export function findBookings(bookings: DoorBooking[], query: string): DoorBooking[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return bookings.filter((b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase() === q);
}

// ---------------------------------------------------------------------------
// "Not ready to open?" (118)
// ---------------------------------------------------------------------------
export interface DelayPreview {
  allowed: boolean;
  reason: string | null;
  mode: "catch_up" | "move_back";
  people_waiting: number;
  catch_up_limit: number;
  opens_at: string;
  new_opens_at: string;
  max_minutes: number;
  available_until: string;
}

export function delayExplainer(p: DelayPreview, tz: string): string {
  const at = displayTime(p.new_opens_at, tz);
  if (p.mode === "catch_up") {
    return p.people_waiting === 0
      ? `Nobody is booked before ${at}, so the times stay as they are.`
      : `${people(p.people_waiting)} booked before ${at} will all go in together at ${at}, members first in booking order. Later times stay as they are.`;
  }
  return `Every booked time moves back to keep the order, starting at ${at}. Members still go first.`;
}
