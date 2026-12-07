"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { submitSale, type SubmitState } from "@/app/seller/sales/actions";

export function SubmitPanel({
  saleId,
  missing: initial,
}: {
  saleId: string;
  missing: { label: string; step: string }[];
}) {
  const [state, action, pending] = useActionState(submitSale.bind(null, saleId), { status: "idle" } as SubmitState);
  const missing = state.status === "missing" ? state.items : initial;

  return (
    <div className="flex flex-col gap-4 pt-2">
      {missing.length > 0 ? (
        <div role={state.status === "missing" ? "alert" : undefined} className="rounded-lg border p-4">
          <p className="font-medium">Before you send it, please add:</p>
          <ul className="mt-2 flex flex-col gap-1">
            {missing.map((m) => (
              <li key={m.label}>
                <Link
                  href={`/seller/sales/${saleId}/edit/${m.step}`}
                  className="text-primary underline underline-offset-4"
                >
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>
          When you send your listing, one of our team will look it over, usually within a day. We&apos;ll email you when
          it&apos;s approved, or if we&apos;d like any changes.
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <form action={action}>
        <Button type="submit" size="lg" disabled={pending || missing.length > 0} className="w-full sm:w-auto">
          {pending ? "Sending…" : "Send for review"}
        </Button>
      </form>
    </div>
  );
}
