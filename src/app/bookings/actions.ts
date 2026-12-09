"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Every booking change goes through a database function that checks the rules (tier, windows,
 * capacity, ownership). These wrappers only pass the request on and turn refusals into plain words.
 */
export type EntryResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; signIn?: boolean };

const UUID = /^[0-9a-f-]{36}$/i;
const FALLBACK = "Something went wrong. Please try again.";

function refusal(error: { code?: string; message: string } | null): string {
  if (!error) return FALLBACK;
  // P0001/P0002 carry messages written for people; anything else stays generic.
  return error.code === "P0001" || error.code === "P0002" || error.code === "42501" ? error.message : FALLBACK;
}

function refresh() {
  revalidatePath("/me", "layout");
  revalidatePath("/sales/[slug]", "page");
  revalidatePath("/seller/sales/[id]", "layout");
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<EntryResult<T>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to book a time.", signIn: true };
  for (const v of Object.values(args)) {
    if (typeof v === "string" && v.length === 36 && !UUID.test(v)) return { ok: false, error: FALLBACK };
  }
  const supabase = await createClient();
  // Function names and argument shapes are checked by the database; the generated types cover each call site's use.
  const { data, error } = await (supabase.rpc as (f: string, a: object) => ReturnType<typeof supabase.rpc>)(fn, args);
  if (error) return { ok: false, error: refusal(error) };
  refresh();
  return { ok: true, data: data as T };
}

const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;

export async function bookTime(slotId: string, party: number) {
  if (!int(party, 1, 4)) return { ok: false, error: "Choose how many adults are coming." } as const;
  return call<{ id: string }>("book_slot", { p_slot_id: slotId, p_party_size: party });
}

export async function joinWaitlist(saleDayId: string, party: number) {
  if (!int(party, 1, 4)) return { ok: false, error: "Choose how many adults are coming." } as const;
  return call<string>("join_waitlist", { p_sale_day_id: saleDayId, p_party_size: party });
}

export async function leaveWaitlist(waitlistId: string) {
  return call("leave_waitlist", { p_waitlist_id: waitlistId });
}

export async function takeOffer(waitlistId: string) {
  return call<{ id: string }>("accept_waitlist_offer", { p_waitlist_id: waitlistId });
}

export async function declineOffer(waitlistId: string) {
  return call("decline_waitlist_offer", { p_waitlist_id: waitlistId });
}

export async function cancelBooking(bookingId: string) {
  return call("cancel_booking", { p_booking_id: bookingId, p_reason: "buyer" });
}

export async function checkIn(bookingId: string) {
  return call("check_in_self", { p_booking_id: bookingId });
}

export type MoveOutcome = { outcome: "moved" | "waitlist" | "walk_in"; starts_at?: string; here?: boolean };

export async function moveLater(bookingId: string, minutes: number, here: boolean) {
  if (!int(minutes, 0, 240)) return { ok: false, error: FALLBACK } as const;
  return call<MoveOutcome>("move_booking_later", { p_booking_id: bookingId, p_minutes: minutes, p_here: here });
}

export async function reportNobodyHere(bookingId: string) {
  return call("report_nobody_here", { p_booking_id: bookingId });
}

export async function keepPlace(noticeId: string) {
  return call("mark_notification_read", { p_id: noticeId });
}

export async function giveUpPlace(bookingId: string) {
  return call("give_up_after_delay", { p_booking_id: bookingId });
}

// The family's side.
export async function openDoor(saleDayId: string) {
  return call("open_door", { p_sale_day_id: saleDayId });
}

export async function delayOpening(saleDayId: string, minutes: number) {
  if (![15, 30].includes(minutes)) return { ok: false, error: "Choose 15 or 30 minutes." } as const;
  return call("delay_opening", { p_sale_day_id: saleDayId, p_minutes: minutes });
}

/** "I can't make it today" / "I can't make it": never counts as a missed booking. */
/** "I've left" (134). The door's "They've left" may already have recorded it; the first one is kept. */
export async function iHaveLeft(bookingId: string) {
  return call("i_have_left", { p_booking_id: bookingId });
}

export async function cantMakeIt(bookingId: string) {
  return call("cant_make_it_today", { p_booking_id: bookingId });
}

export async function keepTentative(bookingId: string) {
  return call("accept_tentative_booking", { p_booking_id: bookingId });
}
