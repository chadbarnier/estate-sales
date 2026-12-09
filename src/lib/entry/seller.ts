import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DelayPreview } from "./format";

export interface OverviewSlot {
  id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  members_only: boolean;
  people: number;
}

export interface OverviewDay {
  id: string;
  day_date: string;
  opens_at: string;
  closes_at: string;
  slots_enabled: boolean;
  slot_minutes: number;
  slot_capacity: number;
  max_party: number;
  walk_ins: boolean;
  booked_entry_until: string | null;
  door_opened_at: string | null;
  delay_minutes: number | null;
  delay_mode: string | null;
  doors_open_at: string | null;
  waitlist: number;
  booked_people: number;
  slots: OverviewSlot[];
}

/** Counts per time and the waitlist, for the family (entry_overview checks they're family). */
export async function entryOverview(saleId: string): Promise<OverviewDay[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("entry_overview", { p_sale_id: saleId });
  return (data ?? []) as unknown as OverviewDay[];
}

export async function delayPreview(saleDayId: string, minutes: number): Promise<DelayPreview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delay_preview", { p_sale_day_id: saleDayId, p_minutes: minutes });
  if (error) return null;
  return data as unknown as DelayPreview;
}

/** "After your sale": one entry per day that has ended (136). */
export async function saleSummary(saleId: string): Promise<import("@/lib/insights").DaySummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sale_summary", { p_sale_id: saleId });
  if (error) throw error;
  return (data ?? []) as unknown as import("@/lib/insights").DaySummary[];
}
