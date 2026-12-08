"use client";

import { useActionState } from "react";
import { refundAction, type AdminBillingState } from "@/app/admin/billing/actions";
import { PendingButton } from "@/components/membership/pending-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REFUND_REASONS } from "@/lib/billing/types";

export function RefundForm({
  userId,
  payments,
  suggested,
}: {
  userId: string;
  payments: { id: string; label: string; leftCents: number }[];
  suggested: { paymentId: string; reason: keyof typeof REFUND_REASONS } | null;
}) {
  const [state, run] = useActionState<AdminBillingState, FormData>(refundAction, undefined);
  const first = payments.find((p) => p.id === suggested?.paymentId) ?? payments[0];
  return (
    <form action={run} className="flex flex-col gap-3" data-testid="refund-form">
      <input type="hidden" name="user" value={userId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="payment">Payment</Label>
        <select
          id="payment"
          name="payment"
          defaultValue={first?.id}
          className="min-h-11 rounded-lg border bg-background px-3"
        >
          {payments.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="amount">Amount (A$)</Label>
        <Input
          id="amount"
          name="amount"
          inputMode="decimal"
          defaultValue={first ? (first.leftCents / 100).toFixed(2) : ""}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="reason">Reason</Label>
        <select
          id="reason"
          name="reason"
          defaultValue={suggested?.reason ?? "charged_by_mistake"}
          className="min-h-11 rounded-lg border bg-background px-3"
        >
          {Object.entries(REFUND_REASONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          name="end"
          className="size-5"
          defaultChecked={suggested?.reason === "annual_change_of_mind"}
        />
        Also end the membership now
      </label>
      {state?.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
      {state?.done && (
        <p role="status" className="font-medium">
          {state.done}
        </p>
      )}
      <PendingButton pendingText="Refunding…">Refund</PendingButton>
    </form>
  );
}
