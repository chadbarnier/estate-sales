import { displayTime } from "@/lib/time";

/**
 * The pricing questionnaire (decision 50): four styles, a suggested discount plan and optional extras.
 * Common practice: full price on day 1, about 25% off on day 2 and 50% on the last day.
 */
export const PRICING_STYLES = [
  {
    value: "priced",
    label: "Priced, getting cheaper",
    badge: "Most common",
    hint: "Price tags on things, full price at first, lower on later days. Offers welcome if you like.",
  },
  {
    value: "everything_must_go",
    label: "Everything must go",
    hint: "Low prices and happy to deal. Best when the house must be empty by a set date.",
  },
  {
    value: "price_cap",
    label: "Nothing over a set price",
    hint: "One simple cap, like “nothing over $50”. Price a few special things separately.",
  },
  {
    value: "make_offer",
    label: "Make an offer",
    hint: "No price tags. Buyers make an offer and you decide.",
  },
] as const;

export type PricingStyle = (typeof PRICING_STYLES)[number]["value"];

export const DISCOUNT_CHOICES = [0, 10, 20, 25, 30, 40, 50, 75] as const;

export function discountLabel(pct: number): string {
  return pct === 0 ? "Full price" : `${pct}% off`;
}

/** Day 1 full price; later days 25% off; with three or more days, the last day 50% off. */
export function suggestDiscounts(dayCount: number): number[] {
  return Array.from({ length: dayCount }, (_, i) => {
    if (i === 0) return 0;
    if (dayCount >= 3 && i === dayCount - 1) return 50;
    return 25;
  });
}

export interface PricingInput {
  pricing_style: string | null;
  offers_welcome: boolean;
  price_cap_cents: number | null;
  bundle_deals: boolean;
  last_hour_discount_pct: number;
  fill_a_bag_cents: number | null;
  timezone: string;
  days: { date: string; closes_at: string; discount_pct: number }[];
}

export function dollars(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

const weekday = (isoDate: string) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long" }).format(new Date(`${isoDate}T00:00:00Z`));

/** Plain sentences for the sale page, e.g. ["Priced. Offers welcome.", "Sunday 25% off.", …]. */
export function pricingSummary(p: PricingInput): string[] {
  const out: string[] = [];
  switch (p.pricing_style) {
    case "priced":
      out.push(p.offers_welcome ? "Priced, offers welcome." : "Priced.");
      break;
    case "everything_must_go":
      out.push("Everything must go: low prices, happy to deal.");
      break;
    case "price_cap":
      out.push(
        p.price_cap_cents
          ? `Nothing over ${dollars(p.price_cap_cents)} (a few special things priced separately).`
          : "Low prices.",
      );
      break;
    case "make_offer":
      out.push("No price tags: make an offer.");
      break;
    default:
      return out;
  }

  const days = [...p.days].sort((a, b) => a.date.localeCompare(b.date));
  if (p.pricing_style !== "make_offer") {
    const multiDay = days.length > 1;
    for (const d of days) {
      if (d.discount_pct > 0) out.push(`${multiDay ? weekday(d.date) : "On the day"}: ${d.discount_pct}% off.`);
    }
    const last = days[days.length - 1];
    if (last && p.last_hour_discount_pct > 0) {
      const from = new Date(new Date(last.closes_at).getTime() - 60 * 60 * 1000).toISOString();
      const amount = p.last_hour_discount_pct === 50 ? "Half price" : `${p.last_hour_discount_pct}% off`;
      out.push(`${amount} from ${displayTime(from, p.timezone)}${multiDay ? ` on ${weekday(last.date)}` : ""}.`);
    }
  }
  if (p.bundle_deals) out.push("Bundle deals welcome.");
  if (p.fill_a_bag_cents) out.push(`Fill a bag for ${dollars(p.fill_a_bag_cents)} in the last hour.`);
  return out;
}
