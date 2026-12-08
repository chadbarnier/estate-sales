import { displayTime } from "@/lib/time";

export interface LiveStatus {
  open_now: boolean;
  admitting_starts_at: string | null;
  walk_ins_from: string | null;
  walk_ins_now: boolean;
  doors_open_at: string | null;
}

/** On the day: what's happening at the door now (sale_live_status, counts only). */
export function LiveBanner({ live, tz }: { live: LiveStatus; tz: string }) {
  let text: string;
  if (live.doors_open_at && !live.open_now) {
    text = `Opening late today, at ${displayTime(live.doors_open_at, tz)}. Booked times keep their order.`;
  } else if (!live.open_now) {
    text = "On today.";
  } else if (live.walk_ins_now) {
    text = "Open now. Walk-ins welcome.";
  } else if (live.admitting_starts_at) {
    text = `Open now. Letting in the ${displayTime(live.admitting_starts_at, tz)} bookings.${
      live.walk_ins_from ? ` Walk-ins from ${displayTime(live.walk_ins_from, tz)}.` : ""
    }`;
  } else {
    text = "Open now.";
  }
  return (
    <p role="status" className="rounded-xl bg-fig px-4 py-3 font-bold text-paper" data-testid="live-banner">
      {text}
    </p>
  );
}
