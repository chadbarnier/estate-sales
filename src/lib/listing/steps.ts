export const WIZARD_STEPS = [
  { slug: "basics", label: "Basics" },
  { slug: "dates", label: "Dates and hours" },
  { slug: "location", label: "Location" },
  { slug: "entry", label: "Entry times" },
  { slug: "rooms", label: "Rooms and photos" },
  { slug: "pricing", label: "Pricing" },
  { slug: "buyer-info", label: "Buyer information" },
  { slug: "review", label: "Review and submit" },
] as const;

export type StepSlug = (typeof WIZARD_STEPS)[number]["slug"];

export function isStepSlug(s: string): s is StepSlug {
  return WIZARD_STEPS.some((step) => step.slug === s);
}

export function stepIndex(slug: StepSlug): number {
  return WIZARD_STEPS.findIndex((s) => s.slug === slug);
}

export function nextStep(slug: StepSlug): StepSlug | null {
  return WIZARD_STEPS[stepIndex(slug) + 1]?.slug ?? null;
}

export function previousStep(slug: StepSlug): StepSlug | null {
  return WIZARD_STEPS[stepIndex(slug) - 1]?.slug ?? null;
}
