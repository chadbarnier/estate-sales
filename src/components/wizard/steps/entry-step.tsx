import Link from "next/link";
import { StepForm } from "@/components/forms/step-form";
import { CheckboxField, SelectField, TextField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/form-actions";
import { BOOKED_ENTRY_OPTIONS, FIRST_HOUR_MINUTES, MAX_PARTY, SLOT_MINUTES } from "@/lib/listing/options";
import { displayDate, displayTime } from "@/lib/time";
import { saveEntry } from "@/app/seller/sales/actions";
import type { StepProps } from "./types";

function bookedValue(opensAt: string, until: string | null): string {
  if (!until) return "all";
  const mins = Math.round((Date.parse(until) - Date.parse(opensAt)) / 60000);
  return BOOKED_ENTRY_OPTIONS.some((o) => o.value === String(mins)) ? String(mins) : "120";
}

export function EntryStep({ data: { sale, days } }: StepProps) {
  if (days.length === 0) {
    return (
      <p>
        Please{" "}
        <Link
          href={`/seller/sales/${sale.id}/edit/dates`}
          className="font-medium text-primary underline underline-offset-4"
        >
          add the dates of your sale
        </Link>{" "}
        first.
      </p>
    );
  }

  return (
    <StepForm action={saveEntry.bind(null, sale.id)}>
      <p>
        Booked arrival times keep the first hours calm and stop a crowd at the door. After them, anyone can walk in.
      </p>
      <SelectField
        name="first_hour_minutes"
        label="Members' hour on day 1"
        hint="The first hour is for members. Any times still free the day before open to everyone."
        options={FIRST_HOUR_MINUTES.map((m) => ({
          value: String(m),
          label: m === 60 ? "First hour" : `First ${m} minutes`,
        }))}
        saved={String(sale.first_hour_minutes)}
      />
      {days.map((d, i) => (
        <fieldset key={d.id} className="flex flex-col gap-4 rounded-lg border p-4">
          <legend className="px-1 font-medium">
            {displayDate(d.day_date)}, {displayTime(d.opens_at, sale.timezone)} to{" "}
            {displayTime(d.closes_at, sale.timezone)}
          </legend>
          <input type="hidden" name={`days.${i}.date`} value={d.day_date} />
          <CheckboxField
            name={`days.${i}.slots_enabled`}
            label="Use booked entry times this day"
            hint={i === 0 ? "Recommended for the first day." : "Later days usually work fine as walk-in only."}
            saved={d.slots_enabled}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              name={`days.${i}.slot_minutes`}
              label="New arrivals every"
              options={SLOT_MINUTES.map((m) => ({ value: String(m), label: `${m} minutes` }))}
              saved={String(d.slot_minutes)}
            />
            <TextField
              name={`days.${i}.slot_capacity`}
              label="Adults arriving each time"
              type="number"
              inputMode="numeric"
              min={2}
              max={40}
              saved={String(d.slot_capacity)}
            />
            <SelectField
              name={`days.${i}.max_party`}
              label="Adults on one booking"
              options={MAX_PARTY.map((n) => ({ value: String(n), label: n === 1 ? "1 adult" : `Up to ${n} adults` }))}
              saved={String(d.max_party)}
            />
            <SelectField
              name={`days.${i}.booked`}
              label="Booked times end"
              options={BOOKED_ENTRY_OPTIONS}
              saved={bookedValue(d.opens_at, d.booked_entry_until)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            A booked time is when people arrive, not how long they stay. Places count adults; children come free and
            don&apos;t need a place. Anyone bringing more adults asks them to book their own time.
          </p>
          <CheckboxField
            name={`days.${i}.walk_ins`}
            label="Welcome walk-ins once booked times end"
            saved={d.walk_ins}
          />
        </fieldset>
      ))}
      <FormActions />
    </StepForm>
  );
}
