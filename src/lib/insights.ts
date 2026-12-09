/** Shapes returned by admin_insights() and sale_summary() (decision 136). */
export interface Insights {
  from: string;
  to: string;
  sales: number;
  sale_days: number;
  by_area: { suburb: string | null; state: string | null; sales: number }[];
  by_month: { month: string; days: number }[];
  by_weekday: { weekday: number; days: number }[];
  photos_per_sale: number | null;
  items_per_sale: number | null;
  bookings: {
    booked: number;
    adults_booked: number;
    came: number;
    did_not_come: number;
    cancelled: number;
    walk_ins: number;
  };
  popular_times: { time: string; bookings: number }[];
  arrival: {
    tapped_here: number;
    median_minutes: number | null;
    early_15_plus: number;
    early_0_15: number;
    late_0_15: number;
    late_15_plus: number;
  };
  let_in: { count: number; median_minutes: number | null; average_minutes: number | null };
  stay: { count: number; median_minutes: number | null; average_minutes: number | null };
  party: {
    recorded: number;
    adults_booked: number;
    adults_came: number;
    children_came: number;
    with_children: number;
    booked_2_came_1: number;
    booked_1_came_2: number;
  };
  searches: { query: string; count: number }[];
  places_searched: { place: string; count: number }[];
  searches_with_no_results: number;
}

export interface DaySummary {
  sale_day_id: string;
  day_date: string;
  slots_enabled: boolean;
  booked: number;
  came: number;
  did_not_come: number;
  cancelled: number;
  adults_came: number;
  children_came: number;
  walk_ins: number;
  average_stay_minutes: number | null;
  stays_recorded: number;
  busiest: { starts_at: string; adults: number }[];
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** "2026-12" → "Dec 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y!, m! - 1, 1)),
  );
}

/** "14:30" → "2:30pm". */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h! % 12 === 0 ? 12 : h! % 12;
  return `${hour}:${String(m).padStart(2, "0")}${h! < 12 ? "am" : "pm"}`;
}

/** Share as a whole percent, or a dash when there's nothing to divide by. */
export function pct(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}
