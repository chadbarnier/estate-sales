export const ONBOARDING_STEPS = [
  "about-you",
  "reason",
  "card",
  "move-in",
  "property",
  "timing",
  "helpers",
  "call",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function isOnboardingStep(s: string): s is OnboardingStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(s);
}

export interface OnboardingContext {
  saleReason: string | null;
  conciergeEnabled: boolean;
}

/** Steps that apply to this seller, given what they've answered so far. */
export function applicableSteps(ctx: OnboardingContext): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((step) => {
    if (step === "card") return ctx.saleReason === "loss";
    if (step === "move-in") return ctx.saleReason === "care";
    if (step === "call") return ctx.conciergeEnabled;
    return true;
  });
}

export function nextOnboardingStep(current: OnboardingStep, ctx: OnboardingContext): OnboardingStep | null {
  const steps = applicableSteps(ctx);
  const at = steps.indexOf(current);
  if (at === -1) {
    // The current step no longer applies (answer changed): continue from its place in the full order.
    const fullAt = ONBOARDING_STEPS.indexOf(current);
    return steps.find((s) => ONBOARDING_STEPS.indexOf(s) > fullAt) ?? null;
  }
  return steps[at + 1] ?? null;
}

export function previousOnboardingStep(current: OnboardingStep, ctx: OnboardingContext): OnboardingStep | null {
  const steps = applicableSteps(ctx);
  const at = steps.indexOf(current);
  return at > 0 ? steps[at - 1]! : null;
}

export function onboardingProgress(current: OnboardingStep, ctx: OnboardingContext) {
  const steps = applicableSteps(ctx);
  return { index: Math.max(steps.indexOf(current), 0) + 1, total: steps.length };
}

/** Normalises an Australian mobile to E.164 (+614XXXXXXXX). Returns null if it isn't one. */
export function normaliseAuMobile(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "");
  const m = /^(?:\+?61|0)?(4\d{8})$/.exec(digits);
  return m ? `+61${m[1]}` : null;
}
