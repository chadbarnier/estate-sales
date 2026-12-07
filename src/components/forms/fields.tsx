"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useFieldValue, useFieldValues, useFormContext } from "./step-form";

interface BaseProps {
  name: string;
  label: string;
  hint?: React.ReactNode;
  optional?: boolean;
  className?: string;
}

function useFieldIds(name: string) {
  const id = useId();
  const { errors } = useFormContext();
  const error = errors[name];
  return {
    inputId: `${id}-${name}`,
    hintId: `${id}-${name}-hint`,
    errorId: `${id}-${name}-error`,
    error,
  };
}

function describedBy(hint: unknown, error: unknown, hintId: string, errorId: string) {
  return [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
}

export function FieldLabel({
  htmlFor,
  children,
  optional,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="font-medium">
      {children}
      {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
    </label>
  );
}

export function FieldError({ id, children }: { id: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-destructive">
      {children}
    </p>
  );
}

export function TextField({
  name,
  label,
  hint,
  optional,
  className,
  saved,
  ...inputProps
}: BaseProps & { saved?: string | null } & Omit<React.ComponentProps<"input">, "name" | "defaultValue">) {
  const { inputId, hintId, errorId, error } = useFieldIds(name);
  const value = useFieldValue(name, saved);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel htmlFor={inputId} optional={optional}>
        {label}
      </FieldLabel>
      {hint && (
        <p id={hintId} className="text-muted-foreground">
          {hint}
        </p>
      )}
      <Input
        id={inputId}
        name={name}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint, error, hintId, errorId)}
        {...inputProps}
      />
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

export function TextareaField({
  name,
  label,
  hint,
  optional,
  className,
  saved,
  ...props
}: BaseProps & { saved?: string | null } & Omit<React.ComponentProps<"textarea">, "name" | "defaultValue">) {
  const { inputId, hintId, errorId, error } = useFieldIds(name);
  const value = useFieldValue(name, saved);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel htmlFor={inputId} optional={optional}>
        {label}
      </FieldLabel>
      {hint && (
        <p id={hintId} className="text-muted-foreground">
          {hint}
        </p>
      )}
      <Textarea
        id={inputId}
        name={name}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint, error, hintId, errorId)}
        {...props}
      />
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

export function SelectField({
  name,
  label,
  hint,
  optional,
  className,
  saved,
  options,
  placeholder,
  ...props
}: BaseProps & {
  saved?: string | null;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
} & Omit<React.ComponentProps<"select">, "name" | "defaultValue">) {
  const { inputId, hintId, errorId, error } = useFieldIds(name);
  const value = useFieldValue(name, saved);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel htmlFor={inputId} optional={optional}>
        {label}
      </FieldLabel>
      {hint && (
        <p id={hintId} className="text-muted-foreground">
          {hint}
        </p>
      )}
      <NativeSelect
        id={inputId}
        name={name}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint, error, hintId, errorId)}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

type Choice = { value: string; label: string; hint?: string };

/** Radio buttons (single) or checkboxes (multiple) in a fieldset with a legend. */
export function ChoiceField({
  name,
  label,
  hint,
  optional,
  className,
  options,
  saved,
  multiple = false,
  columns = 1,
}: BaseProps & {
  options: readonly Choice[];
  saved: readonly string[] | string | null | undefined;
  multiple?: boolean;
  columns?: 1 | 2;
}) {
  const { inputId, hintId, errorId, error } = useFieldIds(name);
  const savedArr = saved == null ? [] : Array.isArray(saved) ? saved : [saved as string];
  const selected = useFieldValues(name, savedArr);
  return (
    <fieldset
      className={cn("flex flex-col gap-2", className)}
      aria-describedby={describedBy(hint, error, hintId, errorId)}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-2 font-medium">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </legend>
      {hint && (
        <p id={hintId} className="-mt-1 mb-1 text-muted-foreground">
          {hint}
        </p>
      )}
      <div className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2")}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background px-3 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
              id={`${inputId}-${o.value}`}
            />
            <span className="flex flex-col">
              <span>{o.label}</span>
              {o.hint && <span className="text-muted-foreground">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}

/** A single yes/no checkbox. Unchecked boxes aren't submitted, so the server treats "missing" as false. */
export function CheckboxField({
  name,
  label,
  hint,
  saved,
  className,
}: {
  name: string;
  label: string;
  hint?: string;
  saved: boolean | null | undefined;
  className?: string;
}) {
  const { values } = useFormContext();
  const checked = values ? name in values : Boolean(saved);
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background px-3 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-accent",
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        name={name}
        value="on"
        defaultChecked={checked}
        className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
      />
      <span className="flex flex-col">
        <span>{label}</span>
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
