"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface PlanOption {
  plan: "annual" | "monthly";
  title: string;
  price: string;
  note?: string;
  badge?: string;
  /** "A$79 a year" */
  priceText: string;
  period: "year" | "month";
}

/**
 * Plan choice and the sign-up terms (Australian Consumer Law: price, billing period, auto-renewal and how
 * to cancel, before paying). A plain form post to /api/stripe/checkout; the choice is only a preference,
 * the server decides price and trial.
 */
export function PlanPicker({
  options,
  initialPlan,
  trialDays,
  cta,
}: {
  options: PlanOption[];
  initialPlan: "annual" | "monthly";
  trialDays: number | null;
  cta: string;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const chosen = options.find((o) => o.plan === plan) ?? options[0]!;
  return (
    <form action="/api/stripe/checkout" method="post" className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Choose a plan</legend>
        {options.map((o) => (
          <label
            key={o.plan}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-4 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
              plan === o.plan && "border-primary bg-primary/5",
            )}
          >
            <input
              type="radio"
              name="plan"
              value={o.plan}
              checked={plan === o.plan}
              onChange={() => setPlan(o.plan)}
              className="mt-1 size-5 accent-[var(--primary)]"
            />
            <span className="flex flex-1 flex-col">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {o.title}
                {o.badge && (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{o.badge}</span>
                )}
              </span>
              <span>{o.price}</span>
              {o.note && <span className="text-sm text-muted-foreground">{o.note}</span>}
            </span>
          </label>
        ))}
      </fieldset>

      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Have a code?</summary>
        <div className="mt-3 flex flex-col gap-2">
          <Label htmlFor="promo">Promo code</Label>
          <Input id="promo" name="promo" autoCapitalize="characters" autoComplete="off" maxLength={30} />
          <p className="text-sm text-muted-foreground">A code replaces the free trial. One code per account.</p>
        </div>
      </details>

      <Button type="submit" size="lg" data-testid="start-membership">
        {cta}
      </Button>
      <p className="text-sm text-muted-foreground" data-testid="membership-terms">
        {trialDays ? `Free for ${trialDays} days, then ${chosen.priceText}. ` : `${chosen.priceText}, starting today. `}
        Renews each {chosen.period} until you cancel. Cancel any time in Your account.
        {reminders(Boolean(trialDays), chosen.period === "year")}
      </p>
    </form>
  );
}

function reminders(trial: boolean, yearly: boolean): string {
  const parts = [trial && "before the trial ends", yearly && "before each renewal"].filter(Boolean);
  return parts.length ? ` We email you ${parts.join(" and ")}.` : "";
}
