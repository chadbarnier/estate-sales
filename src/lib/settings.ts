import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface AppSettings {
  launchCity: string | null;
  launchTimezone: string;
  launchBbox: [number, number, number, number] | null;
  conciergeEnabled: boolean;
  supportContact: { phone: string | null; email: string | null; hours: string | null };
  foundingUntil: string | null;
  helperInviteDays: number;
  helpersMax: number;
  cataloguePublicHours: number;
  paidCatalogueMaxDays: number;
  billing: BillingSettings;
}

/** Membership prices and policy numbers (refund policy, decision 62). Prices are for display; the provider charges. */
export interface BillingSettings {
  monthlyCents: number;
  annualCents: number;
  gstRegistered: boolean;
  trialDays: number;
  paymentGraceDays: number;
  trialReminderDays: number;
  annualRefundWindowDays: number;
  renewalReminderDays: number;
  priceChangeNoticeDays: number;
  savedSalesFreeLimit: number;
}

export const BILLING_DEFAULTS: BillingSettings = {
  monthlyCents: 800,
  annualCents: 7900,
  gstRegistered: false,
  trialDays: 14,
  paymentGraceDays: 7,
  trialReminderDays: 3,
  annualRefundWindowDays: 14,
  renewalReminderDays: 14,
  priceChangeNoticeDays: 30,
  savedSalesFreeLimit: 3,
};

const DEFAULTS: AppSettings = {
  launchCity: null,
  launchTimezone: "Australia/Sydney",
  launchBbox: null,
  conciergeEnabled: false,
  supportContact: { phone: null, email: null, hours: null },
  foundingUntil: null,
  helperInviteDays: 14,
  helpersMax: 10,
  cataloguePublicHours: 48,
  paidCatalogueMaxDays: 7,
  billing: BILLING_DEFAULTS,
};

/** app_settings, read once per request. */
export const getSettings = cache(async (): Promise<AppSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("key, value");
  const map = new Map((data ?? []).map((r) => [r.key, r.value]));
  return parseSettings(map);
});

export function parseSettings(map: Map<string, unknown>): AppSettings {
  const contact = (map.get("support_contact") ?? {}) as Partial<AppSettings["supportContact"]>;
  const bbox = map.get("launch_bbox");
  return {
    launchCity: (map.get("launch_city") as string | null) ?? DEFAULTS.launchCity,
    launchTimezone: (map.get("launch_timezone") as string | null) ?? DEFAULTS.launchTimezone,
    launchBbox: Array.isArray(bbox) && bbox.length === 4 ? (bbox as AppSettings["launchBbox"]) : null,
    conciergeEnabled: map.get("concierge_enabled") === true,
    supportContact: {
      phone: contact.phone ?? process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? null,
      email: contact.email ?? process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null,
      hours: contact.hours ?? null,
    },
    foundingUntil: (map.get("founding_until") as string | null) ?? null,
    helperInviteDays: Number(map.get("helper_invite_days") ?? DEFAULTS.helperInviteDays) || DEFAULTS.helperInviteDays,
    helpersMax: Number(map.get("helpers_max") ?? DEFAULTS.helpersMax) || DEFAULTS.helpersMax,
    cataloguePublicHours:
      Number(map.get("catalogue_public_hours") ?? DEFAULTS.cataloguePublicHours) || DEFAULTS.cataloguePublicHours,
    paidCatalogueMaxDays:
      Number(map.get("paid_catalogue_max_days") ?? DEFAULTS.paidCatalogueMaxDays) || DEFAULTS.paidCatalogueMaxDays,
    billing: parseBilling(map),
  };
}

function parseBilling(map: Map<string, unknown>): BillingSettings {
  const n = (key: string, fallback: number) => {
    const v = Number(map.get(key));
    return Number.isFinite(v) && v >= 0 && map.get(key) !== null && map.get(key) !== undefined ? v : fallback;
  };
  const d = BILLING_DEFAULTS;
  return {
    monthlyCents: n("price_monthly_cents", d.monthlyCents),
    annualCents: n("price_annual_cents", d.annualCents),
    gstRegistered: map.get("gst_registered") === true,
    trialDays: n("trial_days", d.trialDays),
    paymentGraceDays: n("payment_grace_days", d.paymentGraceDays),
    trialReminderDays: n("trial_reminder_days", d.trialReminderDays),
    annualRefundWindowDays: n("annual_refund_window_days", d.annualRefundWindowDays),
    renewalReminderDays: n("renewal_reminder_days", d.renewalReminderDays),
    priceChangeNoticeDays: n("price_change_notice_days", d.priceChangeNoticeDays),
    savedSalesFreeLimit: n("saved_sales_free_limit", d.savedSalesFreeLimit),
  };
}

export function insideBbox(bbox: AppSettings["launchBbox"], lat: number, lng: number): boolean | null {
  if (!bbox) return null;
  const [west, south, east, north] = bbox;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}
