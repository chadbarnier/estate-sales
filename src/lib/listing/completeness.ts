import type { StepSlug } from "./steps";

/**
 * Mirrors public.sale_missing_fields() so the seller sees what's left before submitting.
 * The database function is the authority; keep the two in step.
 */
export interface CompletenessInput {
  title: string | null;
  sale_type: string | null;
  description: string | null;
  categories: string[];
  days: { day_date: string }[];
  street: string | null;
  suburb: string | null;
  state: string | null;
  postcode: string | null;
  hasLocation: boolean;
  photoCount: number;
  /** Distinct rooms that have at least one photo. */
  photoRoomCount: number;
  payment_methods: string[];
  pricing_style: string | null;
  price_cap_cents: number | null;
}

export interface MissingItem {
  key: string;
  label: string;
  step: StepSlug;
}

export const MISSING_LABELS: Record<string, MissingItem> = {
  title: { key: "title", label: "A title", step: "basics" },
  sale_type: { key: "sale_type", label: "The kind of sale", step: "basics" },
  description: { key: "description", label: "A short description", step: "basics" },
  categories: { key: "categories", label: "At least one category", step: "basics" },
  days: { key: "days", label: "The days and hours of your sale", step: "dates" },
  days_in_past: { key: "days_in_past", label: "Dates after today", step: "dates" },
  address: { key: "address", label: "The address", step: "location" },
  photos: { key: "photos", label: "At least 5 photos", step: "rooms" },
  photo_rooms: { key: "photo_rooms", label: "Photos of at least 2 rooms", step: "rooms" },
  payment_methods: { key: "payment_methods", label: "How people can pay", step: "buyer-info" },
  pricing_style: { key: "pricing_style", label: "How things are priced", step: "pricing" },
  price_cap: { key: "price_cap", label: "The most anything costs", step: "pricing" },
};

const blank = (v: string | null) => !v || v.trim() === "";

export const MIN_LISTING_PHOTOS = 5;
export const MIN_LISTING_ROOMS = 2;

export function missingFields(
  s: CompletenessInput,
  today: string,
  min = { photos: MIN_LISTING_PHOTOS, rooms: MIN_LISTING_ROOMS },
): MissingItem[] {
  const keys: string[] = [];
  if (blank(s.title)) keys.push("title");
  if (!s.sale_type) keys.push("sale_type");
  if (blank(s.description)) keys.push("description");
  if (s.categories.length === 0) keys.push("categories");
  if (s.days.length === 0 || s.days.length > 4) keys.push("days");
  if (s.days.some((d) => d.day_date < today)) keys.push("days_in_past");
  if (!s.hasLocation || blank(s.street) || blank(s.suburb) || !s.state || !s.postcode) keys.push("address");
  if (s.photoCount < min.photos) keys.push("photos");
  if (s.photoRoomCount < min.rooms) keys.push("photo_rooms");
  if (s.payment_methods.length === 0) keys.push("payment_methods");
  if (!s.pricing_style) keys.push("pricing_style");
  if (s.pricing_style === "price_cap" && !s.price_cap_cents) keys.push("price_cap");
  return keys.map((k) => MISSING_LABELS[k]!);
}

/** Maps keys returned by the database function to labelled items. */
export function labelMissing(keys: string[]): MissingItem[] {
  return keys.map((k) => MISSING_LABELS[k] ?? { key: k, label: k, step: "review" as const });
}
