import { notFound } from "next/navigation";
import { WizardShell } from "@/components/wizard/wizard-shell";
import { requireUser } from "@/lib/auth";
import { getOwnSale, getSellerProfile } from "@/lib/seller/data";
import { isStepSlug } from "@/lib/listing/steps";
import type { SellerMode } from "@/lib/seller/copy";
import { BasicsStep } from "@/components/wizard/steps/basics-step";
import { DatesStep } from "@/components/wizard/steps/dates-step";
import { LocationStep } from "@/components/wizard/steps/location-step";
import { EntryStep } from "@/components/wizard/steps/entry-step";
import { PhotosStep } from "@/components/wizard/steps/photos-step";
import { BuyerInfoStep } from "@/components/wizard/steps/buyer-info-step";
import { ReviewStep } from "@/components/wizard/steps/review-step";

export default async function WizardStepPage({ params }: PageProps<"/seller/sales/[id]/edit/[step]">) {
  const { id, step } = await params;
  if (!isStepSlug(step)) notFound();

  const user = await requireUser(`/seller/sales/${id}/edit/${step}`);
  const [data, profile] = await Promise.all([getOwnSale(id, user.id), getSellerProfile(user.id)]);
  const mode = (profile?.seller_mode ?? "standard") as SellerMode;
  const props = { data, mode, profile };

  return (
    <WizardShell saleId={id} title={data.sale.title} status={data.sale.status} step={step}>
      {step === "basics" && <BasicsStep {...props} />}
      {step === "dates" && <DatesStep {...props} />}
      {step === "location" && <LocationStep {...props} />}
      {step === "entry" && <EntryStep {...props} />}
      {step === "photos" && <PhotosStep {...props} />}
      {step === "buyer-info" && <BuyerInfoStep {...props} />}
      {step === "review" && <ReviewStep {...props} />}
    </WizardShell>
  );
}
