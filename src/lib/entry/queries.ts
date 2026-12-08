import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MyBooking } from "./format";

export type PublicSlot = {
  id: string;
  sale_day_id: string;
  day_date: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  places_left: number;
  members_only: boolean;
  max_party: number;
  can_book: boolean;
  refusal: string | null;
  on_waitlist: boolean;
  mine: boolean;
};

export type MyWaitlistEntry = {
  id: string;
  sale_id: string;
  sale_title: string | null;
  sale_slug: string | null;
  display_name: string | null;
  suburb: string | null;
  timezone: string;
  sale_day_id: string;
  day_date: string;
  status: string;
  party_size: number;
  line_position: number;
  slot_id: string | null;
  offer_starts_at: string | null;
  offer_expires_at: string | null;
};

/** A sale's times with places left (counts only, never names). */
export async function publicSlots(saleId: string): Promise<PublicSlot[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_slots", { p_sale_id: saleId });
  return (data ?? []) as PublicSlot[];
}

export async function myBookings(): Promise<MyBooking[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_bookings", {});
  return (data ?? []) as MyBooking[];
}

export async function myBooking(id: string): Promise<MyBooking | null> {
  return (await myBookings()).find((b) => b.id === id) ?? null;
}

export async function myWaitlist(): Promise<MyWaitlistEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_waitlist");
  return (data ?? []) as MyWaitlistEntry[];
}

export async function myStanding() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_booking_standing", {});
  return data?.[0] ?? null;
}

export async function liveStatus(saleId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("sale_live_status", { p_sale_id: saleId });
  return data?.[0] ?? null;
}

/** The address as this person may see it (the public_sales view applies the tiered reveal). */
export async function saleAddress(saleId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_sales")
    .select("street, suburb, state, postcode, reveal_at, my_reveal_at, timezone")
    .eq("id", saleId)
    .maybeSingle();
  return data;
}
