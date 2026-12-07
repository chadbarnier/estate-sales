import { StepForm } from "@/components/forms/step-form";
import { FormActions } from "@/components/forms/form-actions";
import { AddressFields } from "@/components/wizard/address-fields";
import { ChoiceField } from "@/components/forms/fields";
import { saveLocation } from "@/app/seller/sales/actions";
import type { StepProps } from "./types";

export function LocationStep({ data: { sale, coords } }: StepProps) {
  return (
    <StepForm action={saveLocation.bind(null, sale.id)}>
      <p className="text-muted-foreground">
        The address is kept private. We only show it to signed-in members shortly before the sale opens.
      </p>
      <AddressFields
        saved={{ street: sale.street, suburb: sale.suburb, state: sale.state ?? "NSW", postcode: sale.postcode }}
        coords={coords}
        mapsKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? null}
      />
      <ChoiceField
        name="address_reveal_hours"
        label="When should members see the full address?"
        saved={String(sale.address_reveal_hours)}
        options={[
          { value: "24", label: "24 hours before opening" },
          { value: "48", label: "48 hours before opening", hint: "Recommended" },
          { value: "72", label: "72 hours before opening" },
        ]}
      />
      <section aria-labelledby="privacy-preview" className="rounded-lg border p-4">
        <h2 id="privacy-preview" className="font-semibold">
          What people see before then
        </h2>
        <dl className="mt-2 grid gap-2">
          <div>
            <dt className="text-muted-foreground">People who aren&apos;t signed in</dt>
            <dd>Only the suburb{sale.suburb ? `: ${sale.suburb}` : ""}.</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Signed-in members</dt>
            <dd>The suburb and a circle on the map about 1 km wide. The circle doesn&apos;t centre on your home.</dd>
          </div>
        </dl>
        <p className="mt-2 text-muted-foreground">
          Your street address never appears on shared images, signs or search engines.
        </p>
      </section>
      <FormActions />
    </StepForm>
  );
}
