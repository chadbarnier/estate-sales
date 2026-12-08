"use client";

import { useActionState } from "react";
import { updateTestCard, type TestActionState } from "@/app/billing/test/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PendingButton } from "./pending-button";

/** "Update card" in the test portal. A failed payment is paid straight away with the new card. */
export function TestCardForm() {
  const [state, run] = useActionState<TestActionState, FormData>(updateTestCard, undefined);
  return (
    <form action={run} className="flex flex-col gap-2">
      <Label htmlFor="new-card">New card number</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input id="new-card" name="card" inputMode="numeric" autoComplete="off" defaultValue="5555 5555 5555 4444" />
        <PendingButton variant="outline" data-testid="update-card">
          Update card
        </PendingButton>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
