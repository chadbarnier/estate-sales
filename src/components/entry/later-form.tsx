"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { moveLater } from "@/app/bookings/actions";

export interface LaterOption {
  minutes: number;
  label: string;
  outcome: string;
  /** "9:00" when there's a time, for the button. */
  time: string | null;
}

/** "How long will you be?" (112): the choice shows the time it would give before they commit. */
export function LaterForm({ bookingId, options }: { bookingId: string; options: LaterOption[] }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pick = options.find((o) => o.minutes === chosen);

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">How long will you be?</legend>
        {options.map((o) => (
          <button
            key={o.minutes}
            type="button"
            aria-pressed={chosen === o.minutes}
            onClick={() => setChosen(o.minutes)}
            className={cn(
              "flex min-h-14 flex-col items-start justify-center rounded-xl border-2 bg-card px-4 py-2 text-left",
              chosen === o.minutes ? "border-fig bg-blush" : "border-border",
            )}
          >
            <span className="font-bold">{o.label}</span>
            <span className="text-[0.9375rem] text-muted-foreground">{o.outcome}</span>
          </button>
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {pick && (
        <Button
          disabled={pending}
          onClick={() => {
            setError(null);
            start(async () => {
              const r = await moveLater(bookingId, pick.minutes, false);
              if (!r.ok) return setError(r.error);
              const out = r.data?.outcome ?? "moved";
              router.push(out === "moved" ? `/me/bookings/${bookingId}` : `/me/bookings/${bookingId}?moved=${out}`);
              router.refresh();
            });
          }}
        >
          {pick.time ? `Move me to ${pick.time}` : pick.outcome}
        </Button>
      )}
    </div>
  );
}
