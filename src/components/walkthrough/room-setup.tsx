"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepForm, useFormContext } from "@/components/forms/step-form";
import { buildRooms, COUNTED_ROOMS, OPTIONAL_ROOMS } from "@/lib/walkthrough/rooms";
import type { FormState } from "@/lib/forms";

/** "Which rooms are in the house?": counts and yes/no rooms, turned into the checklist. */
export function RoomSetup({ action }: { action: (prev: FormState, formData: FormData) => Promise<FormState> }) {
  return (
    <StepForm action={action}>
      <RoomSetupFields />
    </StepForm>
  );
}

function RoomSetupFields() {
  const { pending, errors } = useFormContext();
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(COUNTED_ROOMS.map((c) => [c.kind, c.initial])),
  );
  const [extras, setExtras] = useState<Set<string>>(
    () => new Set(OPTIONAL_ROOMS.filter((r) => r.initial).map((r) => r.kind)),
  );
  const total = buildRooms(counts, [...extras]).length;

  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">Which rooms are in the house?</h2>
        <p className="text-muted-foreground">
          We&apos;ll turn this into a checklist so nothing is missed. You can stop at any time and pick up where you
          left off.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {COUNTED_ROOMS.map((c) => {
          const n = counts[c.kind] ?? 0;
          const set = (v: number) => setCounts({ ...counts, [c.kind]: Math.max(0, Math.min(c.max, v)) });
          return (
            <div key={c.kind} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-3">
              <span id={`count-${c.kind}`} className="font-medium">
                {c.label}
              </span>
              <div className="flex items-center gap-2" role="group" aria-labelledby={`count-${c.kind}`}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Fewer ${c.label.toLowerCase()}`}
                  disabled={n === 0}
                  onClick={() => set(n - 1)}
                >
                  <Minus aria-hidden />
                </Button>
                <output aria-live="polite" className="w-8 text-center text-lg font-semibold">
                  {n}
                </output>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`More ${c.label.toLowerCase()}`}
                  disabled={n >= c.max}
                  onClick={() => set(n + 1)}
                >
                  <Plus aria-hidden />
                </Button>
                <input type="hidden" name={c.kind} value={n} />
              </div>
            </div>
          );
        })}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">Also in the house</legend>
        <div className="grid grid-cols-2 gap-2">
          {OPTIONAL_ROOMS.map((r) => (
            <label
              key={r.kind}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-background px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
            >
              <input
                type="checkbox"
                name="extras"
                value={r.kind}
                checked={extras.has(r.kind)}
                onChange={(e) => {
                  const next = new Set(extras);
                  if (e.target.checked) next.add(r.kind);
                  else next.delete(r.kind);
                  setExtras(next);
                }}
                className="size-5 shrink-0 accent-[var(--primary)]"
              />
              {r.label}
            </label>
          ))}
        </div>
        {errors.extras && <p className="text-destructive">{errors.extras}</p>}
      </fieldset>

      <div className="flex flex-col gap-2 border-t pt-6">
        <Button type="submit" disabled={pending || total === 0}>
          {pending ? "Making your checklist…" : `Make my checklist (${total} ${total === 1 ? "room" : "rooms"})`}
        </Button>
        <p className="text-center text-muted-foreground">You can add, rename or remove rooms later.</p>
      </div>
    </>
  );
}
