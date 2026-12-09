"use client";

import { useActionState, useState } from "react";
import { completeTestCheckout, type TestActionState } from "@/app/billing/test/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PendingButton } from "./pending-button";

const SCENARIOS = [
  ["none", "Pays normally"],
  ["card_declined", "Card declined"],
  ["needs_check", "Needs extra check"],
  ["slow", "Network slow"],
] as const;

/** Card entry for the test checkout. Test card numbers only; nothing is sent anywhere. */
export function TestCheckoutForm({ sessionId, cta }: { sessionId: string; cta: string }) {
  const [state, run] = useActionState<TestActionState, FormData>(completeTestCheckout, undefined);
  const [scenario, setScenario] = useState("none");

  if (state?.needsCheck) {
    return (
      <form action={run} className="flex flex-col gap-4 rounded-xl border p-4" data-testid="bank-check">
        <input type="hidden" name="session" value={sessionId} />
        <input type="hidden" name="card" value="4242 4242 4242 4242" />
        <input type="hidden" name="scenario" value="needs_check" />
        <p className="font-medium">Your bank wants to check it&apos;s you</p>
        <p className="text-sm text-muted-foreground">With Stripe, this is where the bank&apos;s own check appears.</p>
        <div className="flex gap-3">
          <PendingButton name="approved" value="1">
            Approve
          </PendingButton>
          <Button type="submit" name="approved" value="0" variant="outline">
            Decline
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="session" value={sessionId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="card">Card number</Label>
        <Input
          id="card"
          name="card"
          inputMode="numeric"
          autoComplete="off"
          defaultValue="4242 4242 4242 4242"
          required
        />
        <p className="text-sm text-muted-foreground">Test cards only. 4000 0000 0000 0002 is declined.</p>
      </div>
      <fieldset className="flex flex-col gap-2 rounded-xl border border-dashed p-3">
        <legend className="px-1 text-sm font-medium">Test tools: simulate what Stripe would do</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {SCENARIOS.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="scenario"
                value={value}
                checked={scenario === value}
                onChange={() => setScenario(value)}
                className="size-5"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {state?.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
      <PendingButton size="lg" pendingText="Processing…" data-testid="pay">
        {cta}
      </PendingButton>
    </form>
  );
}
