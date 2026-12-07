"use client";

import { Input } from "@/components/ui/input";
import { useFieldValues, useFormContext } from "@/components/forms/step-form";

export function HighlightsField({ saved }: { saved: string[] }) {
  const values = useFieldValues("highlights", saved);
  const { errors } = useFormContext();
  const error = errors.highlights ?? Object.entries(errors).find(([k]) => k.startsWith("highlights."))?.[1];
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby="highlights-hint">
      <legend className="mb-2 font-medium">
        Highlights <span className="font-normal text-muted-foreground">(optional)</span>
      </legend>
      <p id="highlights-hint" className="-mt-1 text-muted-foreground">
        Three to five short things people would look for, like &ldquo;Teak sideboard&rdquo; or &ldquo;Makita
        tools&rdquo;. They show as tags on your listing.
      </p>
      {[0, 1, 2, 3, 4].map((i) => (
        <Input
          key={i}
          name="highlights"
          aria-label={`Highlight ${i + 1}`}
          defaultValue={values[i] ?? ""}
          maxLength={40}
        />
      ))}
      {error && <p className="text-destructive">{error}</p>}
    </fieldset>
  );
}
