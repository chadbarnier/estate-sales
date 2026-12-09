// Listing option lists. Values match the database check constraints exactly.

export const CATEGORIES = [
  { value: "furniture", label: "Furniture" },
  { value: "mid_century", label: "Mid-century" },
  { value: "antiques", label: "Antiques" },
  { value: "art", label: "Art" },
  { value: "china_glass", label: "China & glass" },
  { value: "kitchenware", label: "Kitchenware" },
  { value: "tools_workshop", label: "Tools & workshop" },
  { value: "garden", label: "Garden" },
  { value: "books", label: "Books" },
  { value: "vinyl_music", label: "Vinyl & music" },
  { value: "collectables", label: "Collectables" },
  { value: "jewellery", label: "Jewellery" },
  { value: "clothing_textiles", label: "Clothing & textiles" },
  { value: "electronics", label: "Electronics" },
  { value: "appliances", label: "Appliances" },
  { value: "outdoor_camping", label: "Outdoor & camping" },
  { value: "toys", label: "Toys" },
  { value: "sewing_craft", label: "Sewing & craft" },
  { value: "vehicles_trailers", label: "Vehicles & trailers" },
  { value: "other", label: "Other" },
] as const;

export const SALE_TYPES = [
  { value: "estate", label: "Estate sale", hint: "Clearing a whole home" },
  { value: "downsizing", label: "Downsizing sale", hint: "Moving somewhere smaller" },
  { value: "moving", label: "Moving sale", hint: "Moving house" },
] as const;

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "payid", label: "PayID" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "card", label: "Card (tap)" },
] as const;

export { PRICING_STYLES } from "./pricing";

export const ACCESS_FLAGS = [
  { value: "single_level", label: "Single level" },
  { value: "stairs", label: "Stairs" },
  { value: "wheelchair", label: "Wheelchair access" },
  { value: "steep_driveway", label: "Steep driveway" },
] as const;

export const CONTACT_PREFERENCES = [
  { value: "in_app", label: "Messages through the app only" },
  { value: "phone_after_booking", label: "Show my phone number to people who have booked" },
] as const;

export const REVEAL_HOURS = [24, 48, 72] as const;
export const AU_STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"] as const;

// Tidy times (131): every booked time lands on :00, :15, :30 or :45.
export const SLOT_MINUTES = [15, 30] as const;
// Adults on one booking (133). Children come free.
export const MAX_PARTY = [1, 2] as const;

/** Opening and closing times on the hour or half hour, 5am to 9pm, as "HH:MM". */
export const HALF_HOURS: readonly string[] = Array.from({ length: 33 }, (_, i) => {
  const mins = 5 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${mins % 60 === 0 ? "00" : "30"}`;
});
export const FIRST_HOUR_MINUTES = [60, 75, 90] as const;
export const BOOKED_ENTRY_OPTIONS = [
  { value: "60", label: "1 hour after opening" },
  { value: "120", label: "2 hours after opening" },
  { value: "180", label: "3 hours after opening" },
  { value: "all", label: "All day" },
] as const;

export const PROHIBITED_ITEMS = [
  "Firearms and ammunition",
  "Prescription medicines",
  "Alcohol (unless you're licensed)",
  "Tobacco and vapes",
  "Recalled products",
  "Unsafe cots and child car seats",
  "Items containing asbestos",
  "Wildlife products",
  "Anything illegal to sell in your state",
] as const;

type Option = { readonly value: string; readonly label: string };
export function labelFor(options: readonly Option[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? value ?? "";
}

export const values = <T extends readonly Option[]>(options: T) =>
  options.map((o) => o.value) as unknown as [T[number]["value"], ...T[number]["value"][]];
