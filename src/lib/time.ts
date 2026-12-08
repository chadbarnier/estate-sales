/** Formatting in a sale's own timezone (spec: display in the sale's local time). */
export const DEFAULT_TZ = "Australia/Sydney";

export function todayIn(tz = DEFAULT_TZ, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    now,
  );
}

/** "HH:MM" for a timestamp in the given timezone. */
export function localTime(iso: string, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(iso),
  );
}

/** "9:30am" style, for reading. */
export function displayTime(iso: string, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .replace(/\s/g, "")
    .toLowerCase();
}

/** "Saturday 12 December" for an ISO calendar date. */
export function displayDate(isoDate: string, opts: { weekday?: "long" | "short"; year?: boolean } = {}): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    weekday: opts.weekday ?? "long",
    day: "numeric",
    month: "long",
    ...(opts.year ? { year: "numeric" } : {}),
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

export function displayDateTime(iso: string, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "Sat 13 Dec" for an ISO calendar date. */
export function shortDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(`${isoDate}T00:00:00Z`))
    .replace(",", "");
}
