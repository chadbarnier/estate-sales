import { StepForm } from "@/components/forms/step-form";
import { CheckboxField, ChoiceField, TextField, TextareaField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/form-actions";
import { ACCESS_FLAGS, CONTACT_PREFERENCES, PAYMENT_METHODS, PRICING_STYLES } from "@/lib/listing/options";
import { saveBuyerInfo } from "@/app/seller/sales/actions";
import type { StepProps } from "./types";

export function BuyerInfoStep({ data: { sale } }: StepProps) {
  return (
    <StepForm action={saveBuyerInfo.bind(null, sale.id)}>
      <ChoiceField
        name="payment_methods"
        label="How can people pay?"
        options={PAYMENT_METHODS}
        saved={sale.payment_methods}
        multiple
        columns={2}
      />
      <ChoiceField name="pricing_style" label="Pricing" options={PRICING_STYLES} saved={sale.pricing_style} />
      <TextField
        name="parking_notes"
        label="Parking"
        optional
        placeholder="Street parking only, please don't block driveways"
        maxLength={300}
        saved={sale.parking_notes}
      />
      <ChoiceField
        name="access_flags"
        label="Getting around the house"
        optional
        options={ACCESS_FLAGS}
        saved={sale.access_flags}
        multiple
        columns={2}
      />
      <TextField
        name="access_notes"
        label="Anything else about access"
        optional
        maxLength={300}
        saved={sale.access_notes}
      />
      <TextField
        name="large_item_pickup"
        label="Collecting large items"
        optional
        placeholder="Large items collected Sunday 3 to 5pm; bring your own help"
        maxLength={300}
        saved={sale.large_item_pickup}
      />
      <CheckboxField name="trailer_needed" label="Buyers may need a trailer or van" saved={sale.trailer_needed} />
      <TextareaField
        name="house_rules"
        label="House rules"
        optional
        placeholder="No early birds. Bags may be checked."
        rows={3}
        maxLength={300}
        saved={sale.house_rules}
      />
      <TextField name="wet_weather" label="If it rains" optional maxLength={300} saved={sale.wet_weather} />
      <ChoiceField
        name="contact_preference"
        label="How buyers can contact you"
        options={CONTACT_PREFERENCES}
        saved={sale.contact_preference}
      />
      <FormActions />
    </StepForm>
  );
}
