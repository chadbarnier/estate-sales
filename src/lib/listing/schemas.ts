import { z } from "zod";
import {
  ACCESS_FLAGS,
  AU_STATES,
  BOOKED_ENTRY_OPTIONS,
  CATEGORIES,
  CONTACT_PREFERENCES,
  FIRST_HOUR_MINUTES,
  PAYMENT_METHODS,
  SALE_TYPES,
  SLOT_MINUTES,
  values,
} from "./options";
import { DISCOUNT_CHOICES, PRICING_STYLES } from "./pricing";

// Optional free text: trimmed, empty becomes null.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Please keep this under ${max} characters.` })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const basicsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { error: "Please give your sale a title." })
    .max(80, { error: "Please keep the title under 80 characters." }),
  sale_type: z.enum(values(SALE_TYPES), { error: "Please choose the kind of sale." }),
  description: z
    .string()
    .trim()
    .min(1, { error: "Please add a short description." })
    .max(2000, { error: "Please keep the description under 2,000 characters." }),
  highlights: z
    .array(z.string().trim().max(40, { error: "Highlights are best under 40 characters." }))
    .transform((a) => a.filter(Boolean))
    .pipe(z.array(z.string()).max(5, { error: "Up to 5 highlights." })),
  categories: z.array(z.enum(values(CATEGORIES))).min(1, { error: "Please choose at least one category." }),
  display_name: optionalText(60),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Please enter a time." });
const halfHour = time.refine((t) => t.endsWith(":00") || t.endsWith(":30"), {
  error: "Please choose a time on the hour or half hour.",
});
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Please choose a date." });

export function datesSchema(today: string) {
  return z
    .object({
      days: z
        .array(
          z
            .object({
              date: isoDate.refine((d) => d > today, { error: "Please choose a date after today." }),
              open: halfHour,
              close: halfHour,
            })
            .refine((d) => d.close > d.open, { error: "Closing time must be after opening time.", path: ["close"] }),
        )
        .min(1, { error: "Please add at least one day." })
        .max(4, { error: "A sale can run for up to four days." }),
    })
    .refine((v) => new Set(v.days.map((d) => d.date)).size === v.days.length, {
      error: "Each day can only be added once.",
      path: ["days"],
    })
    .transform((v) => ({ days: [...v.days].sort((a, b) => a.date.localeCompare(b.date)) }));
}

export const locationSchema = z.object({
  street: z.string().trim().min(3, { error: "Please enter the street address." }).max(120),
  suburb: z.string().trim().min(2, { error: "Please enter the suburb." }).max(80),
  state: z.enum(AU_STATES, { error: "Please choose the state." }),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{4}$/, { error: "Postcodes have 4 numbers." }),
  lat: z.coerce.number().min(-44).max(-9).optional(),
  lng: z.coerce.number().min(112).max(154).optional(),
  address_reveal_hours: z.coerce.number().pipe(z.union([z.literal(24), z.literal(48), z.literal(72)])),
});

export const entrySchema = z.object({
  first_hour_minutes: z.coerce
    .number()
    .pipe(
      z.union(FIRST_HOUR_MINUTES.map((m) => z.literal(m)) as [z.ZodLiteral<60>, z.ZodLiteral<75>, z.ZodLiteral<90>]),
    ),
  days: z.array(
    z.object({
      date: isoDate,
      slots_enabled: z.boolean(),
      slot_minutes: z.coerce
        .number()
        .refine((n) => (SLOT_MINUTES as readonly number[]).includes(n), { error: "Choose a slot length." }),
      slot_capacity: z.coerce
        .number({ error: "Enter how many people per slot." })
        .int()
        .min(2, { error: "At least 2 people per slot." })
        .max(40, { error: "Up to 40 people per slot." }),
      max_party: z.coerce.number().int().min(1).max(2, { error: "Up to 2 adults on one booking." }),
      booked: z.enum(values(BOOKED_ENTRY_OPTIONS)),
      walk_ins: z.boolean(),
    }),
  ),
});

export const buyerInfoSchema = z.object({
  payment_methods: z
    .array(z.enum(values(PAYMENT_METHODS)))
    .min(1, { error: "Please choose at least one way people can pay." }),
  parking_notes: optionalText(300),
  access_flags: z.array(z.enum(values(ACCESS_FLAGS))),
  access_notes: optionalText(300),
  large_item_pickup: optionalText(300),
  trailer_needed: z.boolean(),
  house_rules: optionalText(300),
  wet_weather: optionalText(300),
  contact_preference: z.enum(values(CONTACT_PREFERENCES)),
});

// Whole dollars typed by the seller ("50", "$50") → cents.
const dollarsField = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/^\$/, "").replace(/,/g, ""))
    .refine((v) => /^\d+$/.test(v), { error: `Please enter ${label} in whole dollars.` })
    .transform(Number)
    .refine((n) => n >= min && n <= max, { error: `Please enter an amount from $${min} to $${max}.` })
    .transform((n) => n * 100);

export const pricingSchema = z
  .object({
    pricing_style: z.enum(values(PRICING_STYLES), { error: "Please choose how you'll price things." }),
    offers_welcome: z.boolean(),
    price_cap: z.string().optional(),
    bundle_deals: z.boolean(),
    last_hour: z.boolean(),
    fill_a_bag: z.boolean(),
    fill_a_bag_amount: z.string().optional(),
    discounts: z.array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        discount_pct: z.coerce
          .number()
          .refine((n) => (DISCOUNT_CHOICES as readonly number[]).includes(n), { error: "Choose a discount." }),
      }),
    ),
  })
  .transform((v, ctx) => {
    let price_cap_cents: number | null = null;
    if (v.pricing_style === "price_cap") {
      const r = dollarsField("the most anything costs", 1, 100000).safeParse(v.price_cap ?? "");
      if (!r.success) {
        ctx.addIssue({ code: "custom", path: ["price_cap"], message: r.error.issues[0]!.message });
        return z.NEVER;
      }
      price_cap_cents = r.data;
    }
    let fill_a_bag_cents: number | null = null;
    if (v.fill_a_bag) {
      const r = dollarsField("the price of a bag", 1, 1000).safeParse(v.fill_a_bag_amount ?? "");
      if (!r.success) {
        ctx.addIssue({ code: "custom", path: ["fill_a_bag_amount"], message: r.error.issues[0]!.message });
        return z.NEVER;
      }
      fill_a_bag_cents = r.data;
    }
    const discounted = v.pricing_style !== "make_offer";
    return {
      sale: {
        pricing_style: v.pricing_style,
        offers_welcome: v.pricing_style === "priced" && v.offers_welcome,
        price_cap_cents,
        bundle_deals: v.bundle_deals,
        last_hour_discount_pct: discounted && v.last_hour ? 50 : 0,
        fill_a_bag_cents,
      },
      discounts: v.discounts.map((d) => ({ date: d.date, discount_pct: discounted ? d.discount_pct : 0 })),
    };
  });

/** Turns zod issues into { field: message } using the first message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}
