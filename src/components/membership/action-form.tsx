"use client";

import { useActionState } from "react";
import type { MembershipActionState } from "@/app/membership/actions";
import { PendingButton } from "./pending-button";

/** A one-button form for a membership action, showing the action's error if it has one. */
export function ActionButtonForm({
  action,
  children,
  pendingText,
  variant,
  className,
  testId,
}: {
  action: () => Promise<MembershipActionState>;
  children: React.ReactNode;
  pendingText?: string;
  variant?: "default" | "outline" | "destructive" | "secondary" | "ghost" | "link";
  className?: string;
  testId?: string;
}) {
  const [state, run] = useActionState(async () => action(), undefined);
  return (
    <form action={run} className="flex flex-col gap-2">
      <PendingButton variant={variant} className={className} pendingText={pendingText} data-testid={testId}>
        {children}
      </PendingButton>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
