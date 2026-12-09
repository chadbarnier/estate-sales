import { notFound, redirect } from "next/navigation";
import { WizardShell } from "@/components/wizard/wizard-shell";
import { requireUser } from "@/lib/auth";
import { getFamilySale, getSellerProfile } from "@/lib/seller/data";
import { isStepSlug } from "@/lib/listing/steps";
import { BasicsStep } from "@/components/wizard/steps/basics-step";
import { DatesStep } from "@/components/wizard/steps/dates-step";
import { LocationStep } from "@/components/wizard/steps/location-step";
import { EntryStep } from "@/components/wizard/steps/entry-step";
import { RoomsStep } from "@/components/wizard/steps/rooms-step";
import { PricingStep } from "@/components/wizard/steps/pricing-step";
import { BuyerInfoStep } from "@/components/wizard/steps/buyer-info-step";
import { ReviewStep } from "@/components/wizard/steps/review-step";

export default async function WizardStepPage({ params, searchParams }: PageProps<"/seller/sales/[id]/edit/[step]">) {
  const { id, step } = await params;
  // The old photos step became "Rooms and photos".
  if (step === "photos") redirect(`/seller/sales/${id}/edit/rooms`);
  if (!isStepSlug(step)) notFound();

  const user = await requireUser(`/seller/sales/${id}/edit/${step}`);
  const data = await getFamilySale(id);
  // Helpers see the owner's tone of copy; only the owner's profile drives care-move suggestions.
  const profile = data.family.isOwner ? await getSellerProfile(user.id) : null;
  const props = { data, mode: data.family.mode, profile };
  const tips = (await searchParams).tips === "1";

  return (
    <WizardShell
      saleId={id}
      title={data.sale.title}
      status={data.sale.status}
      step={step}
      isOwner={data.family.isOwner}
    >
      {step === "basics" && <BasicsStep {...props} />}
      {step === "dates" && <DatesStep {...props} />}
      {step === "location" && <LocationStep {...props} />}
      {step === "entry" && <EntryStep {...props} />}
      {step === "rooms" && <RoomsStep {...props} tips={tips} />}
      {step === "pricing" && <PricingStep {...props} />}
      {step === "buyer-info" && <BuyerInfoStep {...props} />}
      {step === "review" && <ReviewStep {...props} />}
    </WizardShell>
  );
}
