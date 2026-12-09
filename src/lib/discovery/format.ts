// Display helpers for public sales. Pure functions (the clock is a parameter) so they can be tested.
import type { Database } from "@/lib/supabase/database.types";
import { displayDate, displayDateTime, displayTime, todayIn } from "@/lib/time";

export type PublicSale = Database["public"]["Views"]["public_sales"]["Row"];

export interface PublicSaleDay {
  date: string;
  opens_at: string;
  closes_at: string;
  discount_pct: number;
  slots_enabled: boolean;
  booked_entry_until: string | null;
  walk_ins: boolean;
}

export function saleDays(sale: Pick<PublicSale, "days">): PublicSaleDay[] {
  return Array.isArray(sale.days) ? (sale.days as unknown as PublicSaleDay[]) : [];
}

/** "Sat 12 Dec" or "Sat 12 – Sun 13 Dec" (or across months: "Sat 31 Jan – Sun 1 Feb"). */
export function dateSpan(first: string | null, last: string | null): string {
  if (!first) return "";
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...o }).format(new Date(`${iso}T00:00:00Z`)).replace(",", "");
  if (!last || last === first) return fmt(first, { weekday: "short", day: "numeric", month: "short" });
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  const start = sameMonth
    ? fmt(first, { weekday: "short", day: "numeric" })
    : fmt(first, { weekday: "short", day: "numeric", month: "short" });
  return `${start} – ${fmt(last, { weekday: "short", day: "numeric", month: "short" })}`;
}

/** "Saturday 12 December, 8:00am – 2:00pm" for one day. */
export function dayLine(day: PublicSaleDay, tz: string): string {
  return `${displayDate(day.date)}, ${displayTime(day.opens_at, tz)} – ${displayTime(day.closes_at, tz)}`;
}

/** Short status line for cards and the sale page. */
export function phaseLabel(sale: Pick<PublicSale, "phase" | "first_day" | "timezone">, now = new Date()): string {
  switch (sale.phase) {
    case "open":
      return "Open now";
    case "ended":
      return "This sale has finished";
    case "between":
      return "On again soon";
    default: {
      if (sale.first_day && sale.first_day === todayIn(sale.timezone, now)) return "Opens today";
      return "";
    }
  }
}

export type AddressState =
  { kind: "shown" } | { kind: "guest"; hours: number } | { kind: "later"; at: string } | { kind: "ended" };

/** What to say about the address for this viewer. The street itself only ever comes from the server. */
export function addressState(
  sale: Pick<PublicSale, "address_revealed" | "phase" | "reveal_at" | "address_reveal_hours">,
  signedIn: boolean,
): AddressState {
  if (sale.address_revealed) return { kind: "shown" };
  if (sale.phase === "ended") return { kind: "ended" };
  if (!signedIn) return { kind: "guest", hours: sale.address_reveal_hours };
  return { kind: "later", at: sale.reveal_at ?? "" };
}

export function addressMessage(state: AddressState, tz: string): string {
  switch (state.kind) {
    case "shown":
      return "";
    case "ended":
      return "This sale has finished, so the address is no longer shown.";
    case "guest":
      return `Sign in to see the address. It appears ${state.hours} hours before the sale opens.`;
    case "later":
      return `The address appears here on ${displayDateTime(state.at, tz)}.`;
  }
}

/** Distance is measured to the sale's public (fuzzed) point, so it's always approximate. */
export function distanceLabel(km: number | null | undefined): string {
  if (km == null) return "";
  if (km < 1) return "Under 1 km away";
  return `About ${km} km away`;
}

/** Sales with this many listed standout items get the "Full catalogue" badge. */
export const FULL_CATALOGUE_ITEMS = 20;

export function badges(
  sale: Pick<PublicSale, "members_hour" | "trailer_needed" | "first_hour_minutes"> &
    Partial<Pick<PublicSale, "item_count">>,
): string[] {
  const out: string[] = [];
  if ((sale.item_count ?? 0) >= FULL_CATALOGUE_ITEMS) out.push("Full catalogue");
  if (sale.members_hour) out.push("Members' hour");
  if (sale.trailer_needed) out.push("Trailer needed");
  return out;
}

/** Group items by sale-local date, in date order. */
export function groupByDay<T>(items: T[], daysOf: (item: T) => string[]): { date: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    for (const d of daysOf(item)) {
      map.set(d, [...(map.get(d) ?? []), item]);
    }
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, items: list }));
}
