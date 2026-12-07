"use client";

import { Button } from "@/components/ui/button";
import { useFormContext } from "@/components/forms/step-form";

export function OnboardingButtons({ last }: { last: boolean }) {
  const { pending } = useFormContext();
  return (
    <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row-reverse sm:justify-start">
      <Button type="submit" name="intent" value="next" disabled={pending}>
        {pending ? "Saving…" : last ? "Finish" : "Continue"}
      </Button>
      <Button type="submit" name="intent" value="skip" variant="ghost" disabled={pending}>
        Skip this question
      </Button>
    </div>
  );
}
