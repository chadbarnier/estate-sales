import { StepForm } from "@/components/forms/step-form";
import { FormActions } from "@/components/forms/form-actions";
import { PricingFields, type PricingDay } from "@/components/wizard/pricing-fields";
import { savePricing } from "@/app/seller/sales/actions";
import { suggestDiscounts } from "@/lib/listing/pricing";
import { displayDate, displayTime } from "@/lib/time";
import type { StepProps } from "./types";

export function PricingStep({ data: { sale, days } }: StepProps) {
  const tz = sale.timezone;
  // A first visit gets the usual plan pre-filled; after that, whatever was saved.
  const fresh = !sale.pricing_style && days.every((d) => d.discount_pct === 0);
  const suggested = suggestDiscounts(days.length);
  const pricingDays: PricingDay[] = days.map((d, i) => ({
    date: d.day_date,
    label: displayDate(d.day_date),
    hours: `${displayTime(d.opens_at, tz)} to ${displayTime(d.closes_at, tz)}`,
    discount_pct: fresh ? suggested[i]! : d.discount_pct,
  }));
  const last = days[days.length - 1];
  const lastHourFrom = last
    ? `${displayTime(new Date(new Date(last.closes_at).getTime() - 3600_000).toISOString(), tz)}${
        days.length > 1 ? ` on ${displayDate(last.day_date, { weekday: "long" })}` : ""
      }`
    : null;

  return (
    <StepForm action={savePricing.bind(null, sale.id)}>
      <PricingFields
        days={pricingDays}
        saved={{
          pricing_style: sale.pricing_style,
          offers_welcome: sale.offers_welcome,
          price_cap: sale.price_cap_cents ? String(sale.price_cap_cents / 100) : "",
          bundle_deals: fresh ? true : sale.bundle_deals,
          last_hour: fresh ? true : sale.last_hour_discount_pct > 0,
          fill_a_bag: Boolean(sale.fill_a_bag_cents),
          fill_a_bag_amount: sale.fill_a_bag_cents ? String(sale.fill_a_bag_cents / 100) : "",
          lastHourFrom,
        }}
      />
      {days.length === 0 && (
        <p className="text-muted-foreground">Once you&apos;ve chosen your dates, you can plan discounts here.</p>
      )}
      <FormActions />
    </StepForm>
  );
}
