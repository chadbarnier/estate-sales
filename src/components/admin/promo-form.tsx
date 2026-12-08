"use client";

import { useActionState } from "react";
import { createPromoCode, type PromoState } from "@/app/admin/promo-codes/actions";
import { PendingButton } from "@/components/membership/pending-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PromoForm({ defaultEnds }: { defaultEnds: string }) {
  const [state, run] = useActionState<PromoState, FormData>(createPromoCode, undefined);
  return (
    <form action={run} className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor="code">Code</Label>
        <Input id="code" name="code" autoCapitalize="characters" required maxLength={30} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="months">Free months</Label>
        <Input id="months" name="months" type="number" min={1} max={12} defaultValue={3} required />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="ends">Ends</Label>
        <Input id="ends" name="ends" type="date" defaultValue={defaultEnds} required />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="max">Most uses (optional)</Label>
        <Input id="max" name="max" type="number" min={1} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="kind">Kind</Label>
        <select id="kind" name="kind" className="min-h-11 rounded-lg border bg-background px-3" defaultValue="partner">
          <option value="partner">Partner (funeral home, aged care…)</option>
          <option value="sale">From a sale&apos;s signage</option>
          <option value="goodwill">Goodwill, one person</option>
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="note">Note (optional)</Label>
        <Input id="note" name="note" maxLength={200} />
      </div>
      <p className="text-sm text-muted-foreground sm:col-span-2">
        One code per account. A code replaces the free trial. No cash value.
      </p>
      {state?.error && (
        <p role="alert" className="text-destructive sm:col-span-2">
          {state.error}
        </p>
      )}
      {state?.done && (
        <p role="status" className="font-medium sm:col-span-2">
          {state.done}
        </p>
      )}
      <PendingButton className="sm:col-span-2 sm:justify-self-start">Create code</PendingButton>
    </form>
  );
}
