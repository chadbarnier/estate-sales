import type { Plan } from "./types";

export interface PlanPrices {
  monthlyCents: number;
  annualCents: number;
  gstRegistered: boolean;
}

/** "A$8" or "A$79" or "A$73.40": whole dollars when there are no cents. */
export function aud(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `A$${dollars}` : `A$${dollars.toFixed(2)}`;
}

/** Decision 61: "incl. GST" only once registered for GST. */
export function gstSuffix(p: Pick<PlanPrices, "gstRegistered">): string {
  return p.gstRegistered ? " incl. GST" : "";
}

export function planPrice(plan: Plan, p: PlanPrices): number {
  return plan === "annual" ? p.annualCents : p.monthlyCents;
}

/** "A$79 a year" / "A$8 a month", plus GST wording when registered. */
export function planPriceText(plan: Plan, p: PlanPrices): string {
  return `${aud(planPrice(plan, p))} ${plan === "annual" ? "a year" : "a month"}${gstSuffix(p)}`;
}

export function planName(plan: Plan | null): string {
  return plan === "annual" ? "Yearly" : plan === "monthly" ? "Monthly" : "Membership";
}

/** How much a year costs on monthly, minus the yearly price, in whole dollars. */
export function annualSavingCents(p: PlanPrices): number {
  return Math.max(0, p.monthlyCents * 12 - p.annualCents);
}

/** "about A$6.60 a month" for the yearly plan. */
export function annualPerMonthText(p: PlanPrices): string {
  return `about ${aud(Math.round(p.annualCents / 12 / 10) * 10)} a month`;
}

export function isPlan(v: unknown): v is Plan {
  return v === "monthly" || v === "annual";
}

/** Adds calendar months the way Stripe does: the same day of month, clamped to the month's last day. */
export function addMonths(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

export function addPlanPeriod(d: Date, plan: Plan): Date {
  return addMonths(d, plan === "annual" ? 12 : 1);
}
