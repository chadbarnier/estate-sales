"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { delayOpening } from "@/app/bookings/actions";

export interface DelayChoice {
  minutes: number;
  newTime: string;
  explainer: string;
  peopleWaiting: number;
}

/** "Not ready to open?" (118): pick 15 or 30 minutes, see what it does, then tell everyone. */
export function OpenLateForm({
  saleId,
  saleDayId,
  choices,
}: {
  saleId: string;
  saleDayId: string;
  choices: DelayChoice[];
}) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(choices[0]?.minutes ?? 15);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c = choices.find((x) => x.minutes === minutes) ?? choices[0];
  if (!c) return null;

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">How late will you be?</legend>
        <div className="grid grid-cols-2 gap-2">
          {choices.map((x) => (
            <button
              key={x.minutes}
              type="button"
              aria-pressed={minutes === x.minutes}
              onClick={() => setMinutes(x.minutes)}
              className={cn(
                "min-h-14 rounded-xl border-2 px-3 font-bold",
                minutes === x.minutes ? "border-fig bg-fig text-white" : "border-border bg-card",
              )}
            >
              {x.minutes} minutes
            </button>
          ))}
        </div>
      </fieldset>
      <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <h2 className="text-lg">What happens</h2>
        <p data-testid="delay-explainer">{c.explainer}</p>
        <p className="font-bold">Expect it to be busier when you open.</p>
        <p>More people will come through at once than you planned for, so have a helper at the door if you can.</p>
        <p className="text-muted-foreground">
          Everyone booked is told straight away, and can give up their place without it counting against them.
        </p>
      </section>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const r = await delayOpening(saleDayId, c.minutes);
            if (!r.ok) return setError(r.error);
            router.push(`/seller/sales/${saleId}/entry`);
            router.refresh();
          });
        }}
      >
        Tell everyone: opening at {c.newTime}
      </Button>
    </div>
  );
}
