"use client";

import { Button } from "@/components/ui/button";
import { useFormContext } from "./step-form";

/** "Save and continue" plus a secondary "Save and finish later" (sets intent=exit). */
export function FormActions({
  primary = "Save and continue",
  secondary = "Save and finish later",
  showSecondary = true,
}: {
  primary?: string;
  secondary?: string | null;
  showSecondary?: boolean;
}) {
  const { pending } = useFormContext();
  return (
    <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row-reverse sm:justify-start">
      <Button type="submit" name="intent" value="next" disabled={pending}>
        {pending ? "Saving…" : primary}
      </Button>
      {showSecondary && secondary && (
        <Button type="submit" name="intent" value="exit" variant="outline" disabled={pending}>
          {secondary}
        </Button>
      )}
    </div>
  );
}
