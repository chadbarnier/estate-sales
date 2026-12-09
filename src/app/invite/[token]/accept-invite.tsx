"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { acceptInvite, type AcceptState } from "@/app/seller/sales/helper-actions";

export function AcceptInvite({ token, maskedEmail }: { token: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState(acceptInvite.bind(null, token), { status: "idle" } as AcceptState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-muted-foreground">The invite was sent to {maskedEmail}.</p>
      {state.status === "error" && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Joining…" : "Start helping"}
      </Button>
    </form>
  );
}
