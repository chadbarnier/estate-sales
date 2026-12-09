import { addPlanPeriod } from "./plans";
import type { SwitchPreview } from "./types";

const DAY = 86_400_000;

/**
 * Monthly → yearly (decision 64), using Stripe's own formula so the fake provider charges what Stripe would:
 * credit = monthly price × unused time ÷ period length (to the second), rounded to the cent;
 * charged now = yearly price − credit; the year starts now.
 * During a free trial there's nothing to credit or charge: the plan changes and the trial carries on.
 */
export function previewSwitchToYearly(input: {
  now: Date;
  periodStart: Date;
  periodEnd: Date;
  monthlyCents: number;
  annualCents: number;
  trialing: boolean;
  trialEnd?: Date | null;
}): SwitchPreview {
  const { now, periodStart, periodEnd, monthlyCents, annualCents, trialing } = input;
  if (trialing) {
    const trialEnd = input.trialEnd ?? periodEnd;
    return { creditCents: 0, unusedDays: 0, dueTodayCents: 0, renewsOn: trialEnd, duringTrial: true };
  }
  const total = periodEnd.getTime() - periodStart.getTime();
  const unused = Math.min(Math.max(periodEnd.getTime() - now.getTime(), 0), total);
  const creditCents = total > 0 ? Math.round((monthlyCents * unused) / total) : 0;
  return {
    creditCents,
    unusedDays: Math.round(unused / DAY),
    dueTodayCents: Math.max(annualCents - creditCents, 0),
    renewsOn: addPlanPeriod(now, "annual"),
    duringTrial: false,
  };
}
