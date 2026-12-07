import { displayDateTime } from "@/lib/time";
import { dollars } from "@/lib/listing/pricing";

/** Standout items (the "catalogue") are seen early by founding members, then by free members, never by guests. */
export interface CatalogueWindowInput {
  tier: "guest" | "free" | "paid";
  firstOpensAt: string;
  publicHours: number;
  paidDays: number;
  timezone: string;
  now?: Date;
}

export function catalogueTimes(firstOpensAt: string, publicHours: number, paidDays: number) {
  const opens = new Date(firstOpensAt).getTime();
  return {
    freeFrom: new Date(opens - publicHours * 3600_000),
    paidFrom: new Date(opens - paidDays * 86_400_000),
  };
}

/** A plain note for when the viewer can't see the items yet, or null when they can. */
export function catalogueNotice(i: CatalogueWindowInput): string | null {
  const now = (i.now ?? new Date()).getTime();
  const { freeFrom, paidFrom } = catalogueTimes(i.firstOpensAt, i.publicHours, i.paidDays);
  const at = (d: Date) => displayDateTime(d.toISOString(), i.timezone);
  switch (i.tier) {
    case "guest":
      return `Members can see the standout items from ${at(freeFrom)}.`;
    case "free":
      if (now >= freeFrom.getTime()) return null;
      return now >= paidFrom.getTime()
        ? `You'll see the standout items from ${at(freeFrom)}. Founding members can see them now.`
        : `You'll see the standout items from ${at(freeFrom)}. Founding members see them from ${at(paidFrom)}.`;
    case "paid":
      return now >= paidFrom.getTime() ? null : `You'll see the standout items from ${at(paidFrom)}.`;
  }
}

export function itemPrice(item: { price_cents: number | null; make_offer: boolean | null }): string {
  if (item.make_offer) return "Make an offer";
  if (item.price_cents != null) return dollars(item.price_cents);
  return "Priced on the day";
}
