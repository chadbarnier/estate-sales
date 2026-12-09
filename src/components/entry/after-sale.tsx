import { adults, children } from "@/lib/entry/format";
import type { DaySummary } from "@/lib/insights";
import { displayTime } from "@/lib/time";

/** "After your sale" for the family (136): plain numbers, no judgement. */
export function AfterSale({ s, tz }: { s: DaySummary; tz: string }) {
  const rows: [string, string][] = [];
  if (s.slots_enabled) {
    rows.push(["Booked", String(s.booked)]);
    rows.push([
      "Came",
      s.children_came > 0 ? `${s.came} (${adults(s.adults_came)}, ${children(s.children_came)})` : String(s.came),
    ]);
    rows.push(["Didn't come", String(s.did_not_come)]);
    if (s.cancelled > 0) rows.push(["Cancelled ahead", String(s.cancelled)]);
  }
  if (s.walk_ins > 0) rows.push(["Walk-ins", String(s.walk_ins)]);
  if (s.average_stay_minutes != null) {
    rows.push(["Average time inside", `${Math.round(s.average_stay_minutes)} minutes`]);
  }
  const busiest = s.busiest.map((b) => displayTime(b.starts_at, tz));

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4" data-testid="after-sale">
      <h3 className="font-bold">After your sale</h3>
      {rows.length === 0 ? (
        <p>Nobody was booked for this day.</p>
      ) : (
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-right font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {busiest.length > 0 && (
        <p>
          Busiest {busiest.length === 1 ? "time" : "times"}: {busiest.join(", ")}.
        </p>
      )}
      {s.average_stay_minutes != null && s.stays_recorded < s.came && (
        <p className="text-sm text-muted-foreground">
          Time inside is from the {s.stays_recorded} visits where someone noted they&apos;d left.
        </p>
      )}
    </div>
  );
}
