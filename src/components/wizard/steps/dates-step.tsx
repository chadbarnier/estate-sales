import { StepForm } from "@/components/forms/step-form";
import { FormActions } from "@/components/forms/form-actions";
import { DaysEditor, type DayRow } from "@/components/wizard/days-editor";
import { suggestCareMoveDates } from "@/lib/seller/dates";
import { displayDate, localTime, todayIn } from "@/lib/time";
import { saveDates } from "@/app/seller/sales/actions";
import type { StepProps } from "./types";

export function DatesStep({ data: { sale, days }, mode, profile }: StepProps) {
  const tz = sale.timezone;
  const today = todayIn(tz);
  const rows: DayRow[] = days.map((d) => ({
    date: d.day_date,
    open: localTime(d.opens_at, tz),
    close: localTime(d.closes_at, tz),
    discount_pct: String(d.discount_pct),
  }));

  const suggestion =
    mode === "care_move" && profile?.move_in_date ? suggestCareMoveDates(profile.move_in_date, today) : null;

  return (
    <StepForm action={saveDates.bind(null, sale.id)}>
      <p className="text-muted-foreground">
        One to four days. Most sales run on a Saturday, or a Saturday and Sunday. You can offer a discount on later
        days.
      </p>
      {mode === "care_move" && profile?.move_in_date && (
        <div className="rounded-lg border bg-accent p-4 text-accent-foreground">
          {suggestion ? (
            <p>
              The move is on {displayDate(profile.move_in_date)}. To finish at least 5 days before, we suggest{" "}
              <strong>{suggestion.map((d) => displayDate(d)).join(" and ")}</strong>.
            </p>
          ) : (
            <p>
              The move is on {displayDate(profile.move_in_date)}. There isn&apos;t a weekend left that finishes 5 days
              before, so choose whatever days work best.
            </p>
          )}
        </div>
      )}
      <DaysEditor saved={rows} min={today} suggestion={suggestion} />
      <FormActions />
    </StepForm>
  );
}
