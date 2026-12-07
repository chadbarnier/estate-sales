import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageShell } from "@/components/layout/page-shell";
import { StepForm } from "@/components/forms/step-form";
import { ChoiceField, SelectField, TextField } from "@/components/forms/fields";
import { OnboardingButtons } from "@/components/seller/onboarding-buttons";
import { MobileVerify } from "@/components/seller/mobile-verify";
import { requireUser } from "@/lib/auth";
import { getSellerProfile } from "@/lib/seller/data";
import { getSettings } from "@/lib/settings";
import { AU_STATES } from "@/lib/listing/options";
import {
  isOnboardingStep,
  nextOnboardingStep,
  onboardingProgress,
  previousOnboardingStep,
  type OnboardingStep,
} from "@/lib/seller/onboarding";
import { addDays } from "@/lib/seller/dates";
import { todayIn } from "@/lib/time";
import { saveOnboardingStep } from "../actions";

const QUESTIONS: Record<OnboardingStep, string> = {
  "about-you": "First, a little about you",
  reason: "What's prompting your sale?",
  card: "Would you like us to send a card?",
  "move-in": "When is the move into care?",
  property: "Where is the sale?",
  timing: "Roughly when would you like to hold the sale?",
  helpers: "Is anyone else helping you?",
  call: "Would you like a call from us to help set up your sale?",
};

const yesNo = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

export default async function OnboardingStepPage({ params }: PageProps<"/seller/onboarding/[step]">) {
  const { step } = await params;
  if (!isOnboardingStep(step)) notFound();

  const user = await requireUser(`/seller/onboarding/${step}`);
  const [profile, settings] = await Promise.all([getSellerProfile(user.id), getSettings()]);
  const ctx = { saleReason: profile?.sale_reason ?? null, conciergeEnabled: settings.conciergeEnabled };
  const { index, total } = onboardingProgress(step, ctx);
  const prev = previousOnboardingStep(step, ctx);
  const last = nextOnboardingStep(step, ctx) === null;
  const card = (profile?.card_postal_address ?? {}) as Record<string, string | undefined>;
  const smsVerify = process.env.NEXT_PUBLIC_SMS_VERIFY === "true";

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        {prev ? (
          <Link
            href={`/seller/onboarding/${prev}`}
            className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft aria-hidden className="size-5" /> Back
          </Link>
        ) : (
          <Link
            href="/seller"
            className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft aria-hidden className="size-5" /> Your sale
          </Link>
        )}
        <p className="text-muted-foreground">
          Question {index} of {total}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{QUESTIONS[step]}</h1>
      </div>

      <StepForm action={saveOnboardingStep.bind(null, step)}>
        {step === "about-you" && (
          <>
            <TextField name="display_name" label="Your name" autoComplete="name" saved={user.profile?.display_name} />
            <TextField
              name="mobile"
              label="Mobile number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              hint="So we can text you about your sale. We won't share it."
              saved={user.profile?.mobile?.replace(/^\+61/, "0")}
            />
            <div className="flex flex-col gap-1">
              <span className="font-medium">Email</span>
              <span className="break-all text-muted-foreground">{user.email}</span>
            </div>
          </>
        )}

        {step === "reason" && (
          <>
            <ChoiceField
              name="sale_reason"
              label="Choose the one that fits best"
              hint="So we can tailor the help we give you. This is never shown publicly."
              saved={profile?.sale_reason}
              options={[
                { value: "loss", label: "Loss of a loved one" },
                { value: "care", label: "Moving into care" },
                { value: "downsizing", label: "Downsizing" },
                { value: "moving", label: "Moving house" },
                { value: "other", label: "Something else" },
              ]}
            />
            <TextField
              name="reason_other"
              label="If something else, tell us a little"
              optional
              saved={profile?.reason_other}
            />
          </>
        )}

        {step === "card" && (
          <>
            <p>We&apos;re sorry for your loss. If you&apos;d like, one of our team will write and post you a card.</p>
            <ChoiceField
              name="care_card_opt_in"
              label="Send a card?"
              options={yesNo}
              saved={profile?.care_card_opt_in == null ? null : profile.care_card_opt_in ? "yes" : "no"}
            />
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-2 font-medium">If yes, where should we send it?</legend>
              <TextField
                name="card_recipient_name"
                label="Name to address it to"
                autoComplete="name"
                saved={profile?.card_recipient_name}
              />
              <TextField name="line1" label="Street address" autoComplete="address-line1" saved={card.line1} />
              <TextField
                name="line2"
                label="Unit, building or PO box"
                optional
                autoComplete="address-line2"
                saved={card.line2}
              />
              <div className="grid grid-cols-2 gap-4">
                <TextField
                  name="suburb"
                  label="Suburb"
                  autoComplete="address-level2"
                  saved={card.suburb}
                  className="col-span-2 sm:col-span-1"
                />
                <SelectField
                  name="state"
                  label="State"
                  options={AU_STATES.map((s) => ({ value: s, label: s }))}
                  placeholder="Choose"
                  saved={card.state ?? "NSW"}
                />
                <TextField
                  name="postcode"
                  label="Postcode"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={4}
                  saved={card.postcode}
                />
              </div>
            </fieldset>
            <TextField
              name="loved_one_first_name"
              label="Your loved one's first name"
              optional
              hint="Only used in the card. It's never shown anywhere else."
              saved={profile?.loved_one_first_name}
            />
          </>
        )}

        {step === "move-in" && (
          <TextField
            name="move_in_date"
            label="Move-in date"
            type="date"
            min={addDays(todayIn(), 1)}
            hint="We'll suggest sale dates that finish at least 5 days before."
            saved={profile?.move_in_date}
          />
        )}

        {step === "property" && (
          <>
            <p className="text-muted-foreground">Just the suburb for now. You&apos;ll add the full address later.</p>
            <TextField name="sale_suburb" label="Suburb" autoComplete="address-level2" saved={profile?.sale_suburb} />
            <TextField
              name="sale_postcode"
              label="Postcode"
              inputMode="numeric"
              maxLength={4}
              autoComplete="postal-code"
              saved={profile?.sale_postcode}
            />
          </>
        )}

        {step === "timing" && (
          <ChoiceField
            name="sale_timing"
            label="Choose one"
            saved={profile?.sale_timing}
            options={[
              { value: "this_month", label: "This month" },
              { value: "next_month", label: "Next month" },
              { value: "not_sure", label: "Not sure yet" },
            ]}
          />
        )}

        {step === "helpers" && (
          <ChoiceField
            name="helpers_expected"
            label="Will someone else help with the listing?"
            hint="Once your sale is set up, you'll be able to invite them to add photos and items with you."
            options={yesNo}
            saved={profile?.helpers_expected == null ? null : profile.helpers_expected ? "yes" : "no"}
          />
        )}

        {step === "call" && (
          <>
            <p>
              A member of our team can help by phone: writing the description, pricing, and choosing dates. There&apos;s
              no cost.
            </p>
            <ChoiceField
              name="concierge_requested"
              label="Would you like a call?"
              options={yesNo}
              saved={profile ? (profile.concierge_requested ? "yes" : "no") : null}
            />
            <TextField
              name="concierge_preferred_time"
              label="A good time to call"
              optional
              placeholder="For example, weekday mornings"
              saved={profile?.concierge_preferred_time}
            />
          </>
        )}

        <OnboardingButtons last={last} />
      </StepForm>

      {step === "about-you" && smsVerify && user.profile?.mobile && (
        <MobileVerify mobile={user.profile.mobile.replace(/^\+61/, "0")} verified={user.profile.mobile_verified} />
      )}

      <p className="text-sm text-muted-foreground">
        We collect these answers to help you run your sale and to look after you along the way. They&apos;re private,
        never shown on your listing, and you can skip any question. You can ask us to see or delete them at any time.
      </p>
    </PageShell>
  );
}
