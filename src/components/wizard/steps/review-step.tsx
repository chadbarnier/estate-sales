import Link from "next/link";
import { SubmitPanel } from "@/components/wizard/submit-panel";
import { missingFields } from "@/lib/listing/completeness";
import {
  ACCESS_FLAGS,
  CATEGORIES,
  CONTACT_PREFERENCES,
  PAYMENT_METHODS,
  SALE_TYPES,
  labelFor,
} from "@/lib/listing/options";
import { displayDate, displayTime, todayIn } from "@/lib/time";
import { sellerCopy } from "@/lib/seller/copy";
import { photoRoomCount } from "@/lib/seller/data";
import { pricingSummary } from "@/lib/listing/pricing";
import { notForSaleSentence } from "@/lib/walkthrough/rooms";
import type { StepSlug } from "@/lib/listing/steps";
import type { StepProps } from "./types";

function Section({
  title,
  step,
  saleId,
  children,
}: {
  title: string;
  step: StepSlug;
  saleId: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 border-b pb-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <Link
          href={`/seller/sales/${saleId}/edit/${step}`}
          className="inline-flex min-h-11 items-center px-2 font-medium text-primary underline underline-offset-4"
        >
          Change<span className="sr-only"> {title.toLowerCase()}</span>
        </Link>
      </div>
      {children}
    </section>
  );
}

const list = (options: readonly { value: string; label: string }[], values: string[]) =>
  values.map((v) => labelFor(options, v)).join(", ") || "Not set";

export function ReviewStep({ data: { sale, days, photos, rooms, items, family }, mode }: StepProps) {
  const missing = missingFields(
    {
      ...sale,
      days,
      hasLocation: Boolean(sale.location),
      photoCount: photos.length,
      photoRoomCount: photoRoomCount(photos),
    },
    todayIn(sale.timezone),
  );
  const pricing = pricingSummary({
    ...sale,
    days: days.map((d) => ({ date: d.day_date, closes_at: d.closes_at, discount_pct: d.discount_pct })),
  });
  const keeps = items.filter((i) => i.status === "keep");
  const standouts = items.filter((i) => i.status === "for_sale" || i.status === "sold").length;
  const unnamed = items.filter((i) => i.status === "draft").length;

  return (
    <div className="flex flex-col gap-4">
      <Section title="Basics" step="basics" saleId={sale.id}>
        <p className="font-medium">{sale.title || "No title yet"}</p>
        <p className="text-muted-foreground">{labelFor(SALE_TYPES, sale.sale_type)}</p>
        {sale.description && <p className="whitespace-pre-wrap">{sale.description}</p>}
        {sale.highlights.length > 0 && <p>Highlights: {sale.highlights.join(" · ")}</p>}
        <p>Categories: {list(CATEGORIES, sale.categories)}</p>
      </Section>
      <Section title="Dates and hours" step="dates" saleId={sale.id}>
        {days.length ? (
          <ul>
            {days.map((d) => (
              <li key={d.id}>
                {displayDate(d.day_date)}, {displayTime(d.opens_at, sale.timezone)} to{" "}
                {displayTime(d.closes_at, sale.timezone)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Not set</p>
        )}
      </Section>
      <Section title="Location" step="location" saleId={sale.id}>
        <p>{sale.street ? `${sale.street}, ${sale.suburb} ${sale.state} ${sale.postcode}` : "Not set"}</p>
        <p className="text-muted-foreground">Shown to members {sale.address_reveal_hours} hours before opening.</p>
      </Section>
      <Section title="Entry times" step="entry" saleId={sale.id}>
        <p>Members&apos; early entry: first {sale.first_hour_minutes} minutes of day 1.</p>
        {days.map((d) => (
          <p key={d.id} className="text-muted-foreground">
            {displayDate(d.day_date, { weekday: "short" })}:{" "}
            {d.slots_enabled ? `${d.slot_minutes}-minute entry times, ${d.slot_capacity} people each` : "walk-in only"}
          </p>
        ))}
      </Section>
      <Section title="Rooms and photos" step="rooms" saleId={sale.id}>
        <p>
          {photos.length} {photos.length === 1 ? "photo" : "photos"} across {photoRoomCount(photos)}{" "}
          {photoRoomCount(photos) === 1 ? "room" : "rooms"}
          {standouts ? `, ${standouts} standout ${standouts === 1 ? "item" : "items"}` : ""}.
        </p>
        {unnamed > 0 && (
          <p className="text-muted-foreground">
            {unnamed} item {unnamed === 1 ? "photo hasn't" : "photos haven't"} been named yet, so{" "}
            {unnamed === 1 ? "it won't" : "they won't"} show on the listing.
          </p>
        )}
        {rooms.map((r) => {
          const sentence = notForSaleSentence(
            r.name,
            keeps.filter((k) => k.room_id === r.id).map((k) => k.public_label ?? ""),
          );
          return sentence ? (
            <p key={r.id} className="text-muted-foreground">
              {sentence}
            </p>
          ) : null;
        })}
      </Section>
      <Section title="Pricing" step="pricing" saleId={sale.id}>
        {pricing.length ? pricing.map((line) => <p key={line}>{line}</p>) : <p>Not set</p>}
      </Section>
      <Section title="Buyer information" step="buyer-info" saleId={sale.id}>
        <p>Payment: {list(PAYMENT_METHODS, sale.payment_methods)}</p>
        {sale.access_flags.length > 0 && <p>Access: {list(ACCESS_FLAGS, sale.access_flags)}</p>}
        <p>Contact: {labelFor(CONTACT_PREFERENCES, sale.contact_preference)}</p>
      </Section>

      {keeps.length > 0 && sale.status === "draft" && (
        <div className="flex flex-col gap-2 rounded-lg border p-4">
          <p>
            {keeps.length} {keeps.length === 1 ? "thing is" : "things are"} marked not for sale. Has everyone in the
            family had a chance to say what they&apos;d like to keep?
          </p>
          <Link
            href={`/seller/sales/${sale.id}/helpers?purpose=review`}
            className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4"
          >
            Ask family to look it over
          </Link>
        </div>
      )}

      {sale.status === "draft" && family.isOwner && (
        <SubmitPanel saleId={sale.id} missing={missing.map((m) => ({ label: m.label, step: m.step }))} />
      )}
      {sale.status === "draft" && !family.isOwner && (
        <p className="rounded-lg bg-muted p-4">
          {missing.length
            ? `Still to do: ${missing.map((m) => m.label.toLowerCase()).join(", ")}.`
            : "Everything's ready."}{" "}
          {family.ownerName || "The person who started the sale"} sends it for review when they&apos;re happy with it.
        </p>
      )}
      {sale.status === "in_review" && <p className="rounded-lg bg-accent p-4">{sellerCopy("submitted", mode)}</p>}
    </div>
  );
}
