// Browse filters. Parsed leniently from the URL (bad values are dropped, never an error),
// so every filtered view is a shareable link and the form works without JavaScript.
import { CATEGORIES, SALE_TYPES } from "@/lib/listing/options";
import { DEFAULT_TZ, todayIn } from "@/lib/time";

export const WHEN_OPTIONS = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "weekend", label: "This weekend" },
  { value: "week", label: "Next 7 days" },
  { value: "dates", label: "Pick dates" },
  { value: "now", label: "Open now" },
] as const;
export type When = (typeof WHEN_OPTIONS)[number]["value"];

export const RADIUS_OPTIONS = [5, 10, 25, 50] as const;
export type Radius = (typeof RADIUS_OPTIONS)[number];

export const SORT_OPTIONS = [
  { value: "soonest", label: "Soonest" },
  { value: "nearest", label: "Nearest" },
  { value: "newest", label: "Newest listed" },
  { value: "most_items", label: "Most standout items" },
] as const;
export type Sort = (typeof SORT_OPTIONS)[number]["value"];

export const PAYMENT_FILTERS = [
  { value: "card", label: "Card accepted" },
  { value: "payid", label: "PayID accepted" },
] as const;
export const ENTRY_FILTERS = [
  { value: "booked", label: "Times still free to book" },
  { value: "walk_ins", label: "Walk-ins welcome" },
] as const;
export const ACCESS_FILTERS = [
  { value: "single_level", label: "Single level" },
  { value: "wheelchair", label: "Wheelchair access" },
] as const;

export const ITEM_FILTERS = [{ value: "listed", label: "Standout items listed" }] as const;

export interface SaleFilters {
  q: string;
  when: When;
  from: string | null;
  to: string | null;
  near: string;
  lat: number | null;
  lng: number | null;
  radius: Radius | null;
  types: string[];
  categories: string[];
  payment: string[];
  entry: string[];
  access: string[];
  items: string[];
  sort: Sort;
  view: "list" | "map";
}

export const EMPTY_FILTERS: SaleFilters = {
  q: "",
  when: "any",
  from: null,
  to: null,
  near: "",
  lat: null,
  lng: null,
  radius: null,
  types: [],
  categories: [],
  payment: [],
  entry: [],
  access: [],
  items: [],
  sort: "soonest",
  view: "list",
};

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function all(params: Params, key: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key);
  const v = params[key];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}
const one = (params: Params, key: string) => all(params, key)[0] ?? "";

function pick<T extends string>(allowed: readonly { value: T }[], values: string[]): T[] {
  const ok = new Set(allowed.map((o) => o.value as string));
  return [...new Set(values.flatMap((v) => v.split(",")))].filter((v) => ok.has(v)) as T[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: string) => ISO_DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Rounds a coordinate to 2 decimal places (about 1 km), so a buyer's own location isn't kept precisely in links. */
export const roundCoord = (n: number) => Math.round(n * 100) / 100;

export function parseFilters(params: Params): SaleFilters {
  const when = (WHEN_OPTIONS.find((o) => o.value === one(params, "when"))?.value ?? "any") as When;
  let from = isDate(one(params, "from")) ? one(params, "from") : null;
  let to = isDate(one(params, "to")) ? one(params, "to") : null;
  if (from && to && to < from) [from, to] = [to, from];

  const lat = Number.parseFloat(one(params, "lat"));
  const lng = Number.parseFloat(one(params, "lng"));
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const radius = Number(one(params, "radius"));

  return {
    q: one(params, "q").trim().slice(0, 100),
    when,
    from: when === "dates" ? from : null,
    to: when === "dates" ? (to ?? from) : null,
    near: one(params, "near").trim().slice(0, 80),
    lat: hasPoint ? roundCoord(lat) : null,
    lng: hasPoint ? roundCoord(lng) : null,
    radius: (RADIUS_OPTIONS as readonly number[]).includes(radius) ? (radius as Radius) : null,
    types: pick(SALE_TYPES, all(params, "type")),
    categories: pick(CATEGORIES, all(params, "category")),
    payment: pick(PAYMENT_FILTERS, all(params, "payment")),
    entry: pick(ENTRY_FILTERS, all(params, "entry")),
    access: pick(ACCESS_FILTERS, all(params, "access")),
    items: pick(ITEM_FILTERS, all(params, "items")),
    sort: (SORT_OPTIONS.find((o) => o.value === one(params, "sort"))?.value ?? "soonest") as Sort,
    view: one(params, "view") === "map" ? "map" : "list",
  };
}

/** The URL query for a set of filters (defaults left out). */
export function toSearchParams(f: Partial<SaleFilters>): URLSearchParams {
  const p = new URLSearchParams();
  const full = { ...EMPTY_FILTERS, ...f };
  if (full.q) p.set("q", full.q);
  if (full.when !== "any") p.set("when", full.when);
  if (full.when === "dates" && full.from) p.set("from", full.from);
  if (full.when === "dates" && full.to) p.set("to", full.to);
  if (full.near) p.set("near", full.near);
  if (full.lat != null && full.lng != null) {
    p.set("lat", String(full.lat));
    p.set("lng", String(full.lng));
  }
  if (full.radius) p.set("radius", String(full.radius));
  for (const t of full.types) p.append("type", t);
  for (const c of full.categories) p.append("category", c);
  for (const x of full.payment) p.append("payment", x);
  for (const x of full.entry) p.append("entry", x);
  for (const x of full.access) p.append("access", x);
  for (const x of full.items) p.append("items", x);
  if (full.sort !== "soonest") p.set("sort", full.sort);
  if (full.view !== "list") p.set("view", full.view);
  return p;
}

export function filtersHref(f: Partial<SaleFilters>, path = "/sales"): string {
  const qs = toSearchParams(f).toString();
  return qs ? `${path}?${qs}` : path;
}

function addDays(isoDate: string, n: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Sale-local date range for a "when" choice. "This weekend" is the coming Saturday and Sunday
 * (just Sunday on a Sunday). Dates are in the launch city's timezone.
 */
export function dateRange(
  f: Pick<SaleFilters, "when" | "from" | "to">,
  now = new Date(),
  tz = DEFAULT_TZ,
): { from: string; to: string } | null {
  const today = todayIn(tz, now);
  switch (f.when) {
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: today, to: addDays(today, 6) };
    case "weekend": {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
      if (dow === 0) return { from: today, to: today };
      const sat = addDays(today, 6 - dow);
      return { from: sat, to: addDays(sat, 1) };
    }
    case "dates":
      return f.from ? { from: f.from, to: f.to ?? f.from } : null;
    default:
      return null;
  }
}

/** How many filters (beyond keyword and sort) are switched on, for the "Filters (3)" button. */
export function activeFilterCount(f: SaleFilters): number {
  return (
    (f.when !== "any" ? 1 : 0) +
    (f.radius ? 1 : 0) +
    f.types.length +
    f.categories.length +
    f.payment.length +
    f.entry.length +
    f.access.length +
    f.items.length
  );
}
