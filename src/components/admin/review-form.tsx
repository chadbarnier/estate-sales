"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { reviewSaleAction, type ReviewState } from "@/app/admin/actions";
import { REVIEW_CHECKLIST } from "@/lib/admin/review";

export function ReviewForm({ saleId }: { saleId: string }) {
  const [state, action, pending] = useActionState(reviewSaleAction.bind(null, saleId), {
    status: "idle",
  } as ReviewState);

  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border p-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Checklist</legend>
        {REVIEW_CHECKLIST.map((c) => (
          <label key={c.key} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name={c.key} className="size-5 accent-[var(--primary)]" />
            {c.label}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className="font-medium">Message to the seller</span>
        <span className="text-muted-foreground">
          Needed when asking for changes or rejecting. Optional when approving. Keep it kind and specific.
        </span>
        <Textarea name="message" rows={4} maxLength={2000} />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" name="decision" value="approve" disabled={pending}>
          Approve
        </Button>
        <Button type="submit" name="decision" value="request_changes" variant="outline" disabled={pending}>
          Request changes
        </Button>
        <Button type="submit" name="decision" value="reject" variant="destructive" disabled={pending}>
          Reject
        </Button>
      </div>
    </form>
  );
}
