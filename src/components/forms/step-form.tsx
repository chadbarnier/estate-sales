"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import { idleState, type FormState, type FormValues } from "@/lib/forms";
import { cn } from "@/lib/utils";

interface FormContextValue {
  errors: Record<string, string>;
  values: FormValues | null;
  pending: boolean;
}

const FormContext = createContext<FormContextValue>({ errors: {}, values: null, pending: false });

export function useFormContext() {
  return useContext(FormContext);
}

/** Default for a field: what the user just submitted (after an error), else the saved value. */
export function useFieldValue(name: string, saved: string | null | undefined): string {
  const { values } = useFormContext();
  if (values && name in values) {
    const v = values[name];
    return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
  }
  return saved ?? "";
}

export function useFieldValues(name: string, saved: readonly string[]): string[] {
  const { values } = useFormContext();
  if (values) {
    const v = values[name];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  }
  return [...saved];
}

interface StepFormProps extends Omit<React.ComponentProps<"form">, "action"> {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}

/**
 * Form wrapper for server actions: keeps what the user typed when validation fails,
 * shows an error summary that takes focus (so screen readers announce it), and exposes
 * per-field errors through context.
 */
export function StepForm({ action, children, className, ...props }: StepFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const summaryRef = useRef<HTMLDivElement>(null);
  const errors = state.status === "error" ? state.errors : {};
  const values = state.status === "error" ? state.values : null;

  useEffect(() => {
    if (state.status === "error") summaryRef.current?.focus();
  }, [state]);

  const errorCount = Object.keys(errors).length;

  return (
    <FormContext.Provider value={{ errors, values, pending }}>
      <form
        action={formAction}
        // Submit through a transition instead of letting React handle the form action: React resets
        // action forms after every submission, which could wipe what the user is typing. Without
        // JavaScript the action attribute still posts the form.
        onSubmit={(e) => {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          const formData = new FormData(e.currentTarget, submitter);
          startTransition(() => formAction(formData));
        }}
        className={cn("flex flex-col gap-6", className)}
        noValidate
        {...props}
      >
        {state.status === "error" && (
          <div
            ref={summaryRef}
            tabIndex={-1}
            role="alert"
            className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 outline-none"
          >
            <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
            <div>
              <p className="font-medium">{state.message ?? "Please check the highlighted answers."}</p>
              {errorCount > 1 && (
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {Object.entries(errors).map(([k, m]) => (
                    <li key={k}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
        {children}
      </form>
    </FormContext.Provider>
  );
}
