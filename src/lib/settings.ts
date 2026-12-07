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
}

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
  };
}

export function insideBbox(bbox: AppSettings["launchBbox"], lat: number, lng: number): boolean | null {
  if (!bbox) return null;
  const [west, south, east, north] = bbox;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}
