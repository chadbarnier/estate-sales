import { StepForm } from "@/components/forms/step-form";
import { ChoiceField, TextField, TextareaField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/form-actions";
import { HighlightsField } from "@/components/wizard/highlights-field";
import { ProhibitedItems } from "@/components/wizard/prohibited-items";
import { CATEGORIES, SALE_TYPES } from "@/lib/listing/options";
import { saveBasics } from "@/app/seller/sales/actions";
import type { StepProps } from "./types";

export function BasicsStep({ data: { sale } }: StepProps) {
  return (
    <StepForm action={saveBasics.bind(null, sale.id)}>
      <TextField
        name="title"
        label="Sale title"
        hint="A short line about what's for sale."
        placeholder="Full house contents: mid-century furniture, tools, china"
        maxLength={80}
        saved={sale.title}
      />
      <ChoiceField name="sale_type" label="Kind of sale" options={SALE_TYPES} saved={sale.sale_type} />
      <TextareaField
        name="description"
        label="Description"
        hint="What's in the house, anything special, and anything buyers should know. Up to 2,000 characters."
        maxLength={2000}
        rows={7}
        saved={sale.description}
      />
      <HighlightsField saved={sale.highlights} />
      <ChoiceField
        name="categories"
        label="What kinds of things are for sale?"
        hint="Choose all that apply."
        options={CATEGORIES}
        saved={sale.categories}
        multiple
        columns={2}
      />
      <TextField
        name="display_name"
        label="Name shown on the listing"
        optional
        hint='For example "The Smith family". You can leave this blank.'
        maxLength={60}
        saved={sale.display_name}
      />
      <ProhibitedItems />
      <FormActions />
    </StepForm>
  );
}
