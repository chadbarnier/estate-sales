import { todayIn } from "@/lib/time";

/** "Sunday 21 December 2026" for a moment, as a date in the launch city. `weekday: false` drops the day name. */
export function dayText(
  d: Date | null,
  tz: string,
  opts: { weekday?: "long" | "short" | false; year?: boolean } = {},
): string {
  if (!d) return "";
  const weekday = opts.weekday === undefined ? "long" : opts.weekday;
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    ...(weekday ? { weekday } : {}),
    day: "numeric",
    month: weekday === "short" ? "short" : "long",
    ...(opts.year === false ? {} : { year: "numeric" }),
  })
    .format(new Date(`${todayIn(tz, d)}T00:00:00Z`))
    .replace(",", "");
}

export function cardText(brand: string | null, last4: string | null): string {
  if (!last4) return "Not on file";
  const name = brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : "Card";
  return `${name} ending ${last4}`;
}
