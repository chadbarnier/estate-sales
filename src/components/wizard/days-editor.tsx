"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { indexedRows } from "@/lib/forms";
import { addDays } from "@/lib/seller/dates";
import { useFormContext } from "@/components/forms/step-form";

export interface DayRow {
  date: string;
  open: string;
  close: string;
  discount_pct: string;
}

const DISCOUNTS = ["0", "10", "20", "25", "30", "40", "50"];

function nextSaturday(after: string) {
  let d = addDays(after, 1);
  while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 6) d = addDays(d, 1);
  return d;
}

export function DaysEditor({ saved, min, suggestion }: { saved: DayRow[]; min: string; suggestion: string[] | null }) {
  const { values, errors } = useFormContext();
  const submitted = values ? (indexedRows(values, "days") as unknown as DayRow[]) : null;
  const initial: DayRow[] =
    submitted ?? (saved.length ? saved : [{ date: "", open: "08:00", close: "15:00", discount_pct: "0" }]);
  // Rows get stable keys so removing one doesn't shuffle the others' inputs.
  const [rows, setRows] = useState(() => initial.map((r, i) => ({ ...r, key: i })));
  const [nextKey, setNextKey] = useState(initial.length);
  const minDate = addDays(min, 1);

  const add = (row?: Partial<DayRow>) => {
    const last = rows.at(-1);
    setRows([
      ...rows,
      {
        date: row?.date ?? (last?.date ? addDays(last.date, 1) : nextSaturday(min)),
        open: row?.open ?? last?.open ?? "08:00",
        close: row?.close ?? last?.close ?? "15:00",
        discount_pct: row?.discount_pct ?? "0",
        key: nextKey,
      },
    ]);
    setNextKey(nextKey + 1);
  };

  const useSuggestion = () => {
    if (!suggestion) return;
    setRows(
      suggestion.map((date, i) => ({
        date,
        open: "08:00",
        close: i === 0 ? "15:00" : "14:00",
        discount_pct: i === 0 ? "0" : "25",
        key: nextKey + i,
      })),
    );
    setNextKey(nextKey + suggestion.length);
  };

  return (
    <div className="flex flex-col gap-4">
      {suggestion && (
        <Button type="button" variant="outline" className="self-start" onClick={useSuggestion}>
          Use the suggested dates
        </Button>
      )}
      {errors.days && (
        <p role="alert" className="text-destructive">
          {errors.days}
        </p>
      )}
      {rows.map((row, i) => (
        <fieldset key={row.key} className="flex flex-col gap-3 rounded-lg border p-4">
          <legend className="px-1 font-medium">Day {i + 1}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
              <span>Date</span>
              <Input
                type="date"
                name={`days.${i}.date`}
                defaultValue={row.date}
                min={minDate}
                onChange={(e) => {
                  const date = e.target.value;
                  setRows((rs) => rs.map((r) => (r.key === row.key ? { ...r, date } : r)));
                }}
                aria-invalid={errors[`days.${i}.date`] ? true : undefined}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Opens</span>
              <Input type="time" name={`days.${i}.open`} defaultValue={row.open} step={900} />
            </label>
            <label className="flex flex-col gap-1">
              <span>Closes</span>
              <Input
                type="time"
                name={`days.${i}.close`}
                defaultValue={row.close}
                step={900}
                aria-invalid={errors[`days.${i}.close`] ? true : undefined}
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
              <span>Discount</span>
              <NativeSelect name={`days.${i}.discount_pct`} defaultValue={row.discount_pct}>
                {DISCOUNTS.map((d) => (
                  <option key={d} value={d}>
                    {d === "0" ? "No discount" : `${d}% off`}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
          {(errors[`days.${i}.date`] || errors[`days.${i}.close`] || errors[`days.${i}.open`]) && (
            <p className="text-destructive">
              {errors[`days.${i}.date`] ?? errors[`days.${i}.close`] ?? errors[`days.${i}.open`]}
            </p>
          )}
          {rows.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              className="self-start"
              onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
            >
              <Trash2 aria-hidden /> Remove day {i + 1}
            </Button>
          )}
        </fieldset>
      ))}
      {rows.length < 4 && (
        <Button type="button" variant="outline" className="self-start" onClick={() => add()}>
          <Plus aria-hidden /> Add another day
        </Button>
      )}
    </div>
  );
}
