"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { CheckboxField } from "@/components/forms/fields";
import { useFieldValue, useFormContext } from "@/components/forms/step-form";
import { DISCOUNT_CHOICES, discountLabel, PRICING_STYLES } from "@/lib/listing/pricing";

export interface PricingDay {
  date: string;
  label: string;
  hours: string;
  discount_pct: number;
}

export interface PricingSaved {
  pricing_style: string | null;
  offers_welcome: boolean;
  price_cap: string;
  bundle_deals: boolean;
  last_hour: boolean;
  fill_a_bag: boolean;
  fill_a_bag_amount: string;
  /** e.g. "1:00pm on Sunday", for the half-price hint. */
  lastHourFrom: string | null;
}

export function PricingFields({ saved, days }: { saved: PricingSaved; days: PricingDay[] }) {
  const { errors } = useFormContext();
  const initialStyle = useFieldValue("pricing_style", saved.pricing_style);
  const [style, setStyle] = useState(initialStyle);
  const capValue = useFieldValue("price_cap", saved.price_cap);
  const bagValue = useFieldValue("fill_a_bag_amount", saved.fill_a_bag_amount);
  const discounted = style !== "make_offer";

  return (
    <>
      <fieldset className="flex flex-col gap-2" aria-invalid={errors.pricing_style ? true : undefined}>
        <legend className="mb-1 text-xl font-semibold">How will you price things?</legend>
        <p className="mb-2 text-muted-foreground">
          There&apos;s no wrong answer. You can change this until the sale opens.
        </p>
        {PRICING_STYLES.map((s) => (
          <label
            key={s.value}
            className="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
          >
            <input
              type="radio"
              name="pricing_style"
              value={s.value}
              checked={style === s.value}
              onChange={() => setStyle(s.value)}
              className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">
                {s.label}
                {"badge" in s && s.badge && (
                  <>
                    {" "}
                    <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-sm font-normal">{s.badge}</span>
                  </>
                )}
              </span>
              <span className="text-muted-foreground">{s.hint}</span>
            </span>
          </label>
        ))}
        {errors.pricing_style && <p className="text-destructive">{errors.pricing_style}</p>}
      </fieldset>

      {style === "priced" && (
        <CheckboxField
          name="offers_welcome"
          label="Offers welcome"
          hint="Buyers can ask for a better price."
          saved={saved.offers_welcome}
        />
      )}

      {style === "price_cap" && (
        <label className="flex flex-col gap-2">
          <span className="font-medium">The most anything costs</span>
          <span className="flex items-center gap-2">
            <span aria-hidden>$</span>
            <Input
              name="price_cap"
              inputMode="numeric"
              defaultValue={capValue}
              className="max-w-32"
              aria-invalid={errors.price_cap ? true : undefined}
            />
          </span>
          {errors.price_cap && <span className="text-destructive">{errors.price_cap}</span>}
        </label>
      )}

      {style && discounted && days.length > 0 && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-xl font-semibold">Your discount plan</legend>
          <p className="text-muted-foreground">
            We&apos;ve filled in what most sales do. Buyers see this on the listing, so they know when to come.
          </p>
          {days.map((d, i) => (
            <div key={d.date} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span className="flex flex-col">
                <span id={`day-${i}`} className="font-medium">
                  {d.label}
                </span>
                <span className="text-muted-foreground">{d.hours}</span>
              </span>
              <input type="hidden" name={`day.${i}.date`} value={d.date} />
              <NativeSelect
                name={`day.${i}.discount_pct`}
                defaultValue={String(d.discount_pct)}
                aria-labelledby={`day-${i}`}
                className="w-36"
              >
                {DISCOUNT_CHOICES.map((pct) => (
                  <option key={pct} value={pct}>
                    {discountLabel(pct)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ))}
        </fieldset>
      )}

      {style && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">
            Extras <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          {discounted && (
            <CheckboxField
              name="last_hour"
              label="Half price in the last hour"
              hint={
                saved.lastHourFrom
                  ? `From ${saved.lastHourFrom}, everything left is 50% off.`
                  : "Everything left is 50% off in the final hour."
              }
              saved={saved.last_hour}
            />
          )}
          <CheckboxField
            name="bundle_deals"
            label="Bundle deals welcome"
            hint="Buy several things, ask for a better price."
            saved={saved.bundle_deals}
          />
          <CheckboxField
            name="fill_a_bag"
            label="Fill a bag at the end"
            hint="Small things for a set price per bag in the last hour."
            saved={saved.fill_a_bag}
          />
          <label className="ml-8 flex flex-col gap-1">
            <span>Price per bag</span>
            <span className="flex items-center gap-2">
              <span aria-hidden>$</span>
              <Input
                name="fill_a_bag_amount"
                inputMode="numeric"
                defaultValue={bagValue}
                placeholder="10"
                className="max-w-24"
                aria-invalid={errors.fill_a_bag_amount ? true : undefined}
              />
            </span>
            {errors.fill_a_bag_amount && <span className="text-destructive">{errors.fill_a_bag_amount}</span>}
          </label>
        </fieldset>
      )}
    </>
  );
}
