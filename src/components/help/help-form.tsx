"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HELP_MAX } from "@/lib/help/format";
import type { HelpFormState } from "@/app/help/actions";

/**
 * A short message to (or from) our team. After sending, the box clears and the confirmation stays
 * until the next message.
 */
export function HelpForm({
  action,
  label,
  submit,
  sentText,
  hidden = {},
  placeholder,
  rows = 4,
}: {
  action: (prev: HelpFormState, formData: FormData) => Promise<HelpFormState>;
  label: string;
  submit: string;
  sentText: string;
  hidden?: Record<string, string>;
  placeholder?: string;
  rows?: number;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const id = useId();
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Textarea
        id={id}
        key={state?.sent ?? 0}
        name="body"
        rows={rows}
        maxLength={HELP_MAX}
        placeholder={placeholder}
        required
        aria-invalid={state?.ok === false || undefined}
      />
      {state?.ok === false && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-lg bg-ok-bg p-3" data-testid="help-sent">
          {sentText}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Sending…" : submit}
      </Button>
    </form>
  );
}
