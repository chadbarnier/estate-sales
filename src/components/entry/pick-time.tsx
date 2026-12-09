"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { bookTime, joinWaitlist, leaveWaitlist } from "@/app/bookings/actions";
import { MORE_ADULTS_NOTE, adults, ordinal, partyHint } from "@/lib/entry/format";
import { displayTime, shortDate } from "@/lib/time";

export interface PickSlot {
  id: string;
  sale_day_id: string;
  day_date: string;
  starts_at: string;
  places_left: number;
  members_only: boolean;
  max_party: number;
  can_book: boolean;
  refusal: string | null;
  mine: boolean;
}

export interface PickProps {
  slots: PickSlot[];
  tz: string;
  signedIn: boolean;
  path: string;
  booking: { id: string; slot_id: string | null; party_size: number } | null;
  waitlist: { id: string; sale_day_id: string; line_position: number; status: string }[];
  /** "The address appears on Saturday at 6am." or null once shown. */
  addressNote: string | null;
  walkInsFrom: Record<string, string | null>;
}

const NOT_YET: Record<string, string> = {
  too_early: "Booking hasn't opened for this sale yet.",
  paused: "Booking is paused on your account for now. You're still welcome to walk in.",
  not_open: "This sale isn't taking bookings.",
};

/** Pick a time (102): yellow is members' hour, crossed out is full; one waitlist per day. */
export function PickTime(props: PickProps) {
  const { slots, tz, signedIn, booking } = props;
  const router = useRouter();
  const days = useMemo(() => {
    const m = new Map<string, PickSlot[]>();
    for (const s of slots) m.set(s.sale_day_id, [...(m.get(s.sale_day_id) ?? []), s]);
    return [...m.entries()];
  }, [slots]);
  const maxParty = Math.max(1, ...slots.map((s) => s.max_party));
  const [party, setParty] = useState(Math.min(booking?.party_size ?? 2, maxParty));
  const [picked, setPicked] = useState<string | null>(null);
  const [askedMore, setAskedMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const chosen = slots.find((s) => s.id === picked);
  const bookedSlot = slots.find((s) => s.id === booking?.slot_id);

  function run(fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, after?: (d: unknown) => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Something went wrong. Please try again.");
      setPicked(null);
      if (after) after(r.data);
      else router.refresh();
    });
  }

  const blocked = signedIn ? slots.find((s) => s.refusal && NOT_YET[s.refusal])?.refusal : null;

  return (
    <section aria-labelledby="pick-heading" className="flex flex-col gap-4" data-testid="pick-time">
      {booking && bookedSlot && (
        <div className="flex flex-col gap-2 rounded-xl border bg-ok-bg p-4">
          <p className="font-bold">
            You&apos;re booked for {displayTime(bookedSlot.starts_at, tz)}, for {adults(booking.party_size)}.
          </p>
          <Button asChild variant="outline">
            <Link href={`/me/bookings/${booking.id}`}>See your ticket</Link>
          </Button>
        </div>
      )}

      {days.map(([dayId, daySlots], i) => {
        const date = daySlots[0]!.day_date;
        const open = daySlots.filter((s) => !s.refusal || s.refusal === "members_only");
        const full = !booking && signedIn && open.length > 0 && open.every((s) => !s.can_book || s.places_left < party);
        const line = props.waitlist.find((w) => w.sale_day_id === dayId);
        const walkIns = props.walkInsFrom[dayId];
        return (
          <div key={dayId} className="flex flex-col gap-3">
            <h2 id={i === 0 ? "pick-heading" : undefined} className="text-lg font-semibold">
              Pick a time · {shortDate(date)}
            </h2>
            <ul className="grid grid-cols-3 gap-2">
              {daySlots.map((s) => {
                const isFull = s.places_left < Math.min(party, s.max_party) && !s.mine;
                const disabled = !signedIn || !s.can_book || isFull || s.mine;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={picked === s.id}
                      aria-label={`${displayTime(s.starts_at, tz)}${s.members_only ? ", members' hour" : ""}${
                        isFull ? ", full" : `, ${s.places_left} places left`
                      }${s.mine ? ", your time" : ""}`}
                      onClick={() => setPicked(s.id)}
                      className={cn(
                        "min-h-12 w-full rounded-xl border-2 px-2 text-base font-bold tabular-nums transition-colors",
                        s.members_only ? "border-yel bg-yel-soft" : "border-border bg-card",
                        isFull && "text-muted-foreground line-through opacity-60",
                        !isFull && disabled && !s.mine && "opacity-60",
                        s.mine && "border-ok bg-ok-bg text-ok",
                        picked === s.id && "border-fig bg-fig text-paper",
                      )}
                    >
                      {displayTime(s.starts_at, tz)}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-sm text-muted-foreground">
              {daySlots.some((s) => s.members_only) && "Yellow times are members' hour. "}
              Crossed-out times are full. Your time is when you arrive: stay as long as you like.
            </p>

            {line ? (
              <div className="flex flex-col gap-2 rounded-xl border bg-card p-4" data-testid="on-waitlist">
                <p className="font-bold">You&apos;re on the waitlist · {ordinal(line.line_position)} in line</p>
                <p>
                  Every booked time is full. If someone can&apos;t come, we&apos;ll offer you their place, whatever time
                  it is. You&apos;ll have 15 minutes to say yes.
                </p>
                <Button variant="outline" disabled={pending} onClick={() => run(() => leaveWaitlist(line.id))}>
                  Leave the waitlist
                </Button>
              </div>
            ) : (
              full && (
                <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                  <p>
                    Every time {party > 1 ? `with room for ${adults(party)} ` : ""}is full. Join the waitlist and
                    we&apos;ll offer you the first place that comes up, whatever time it is.
                  </p>
                  <Button disabled={pending} onClick={() => run(() => joinWaitlist(dayId, party))}>
                    Join the waitlist
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    We&apos;ll tell you straight away in the app and by email.
                  </p>
                </div>
              )
            )}
            {walkIns && (
              <p className="text-sm text-muted-foreground">Rather not book? Walk in from {displayTime(walkIns, tz)}.</p>
            )}
          </div>
        );
      })}

      {signedIn && (
        <fieldset className="flex flex-col gap-2" data-testid="party">
          <legend className="mb-2 font-bold">How many adults?</legend>
          <div className="flex gap-2">
            {Array.from({ length: maxParty }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={party === n && !askedMore}
                onClick={() => {
                  setParty(n);
                  setAskedMore(false);
                }}
                className={cn(
                  "min-h-12 min-w-14 rounded-xl border-2 px-4 font-bold",
                  party === n && !askedMore ? "border-fig bg-fig text-paper" : "border-border bg-card",
                )}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={askedMore}
              onClick={() => {
                setParty(maxParty);
                setAskedMore(true);
              }}
              className={cn(
                "min-h-12 min-w-14 rounded-xl border-2 px-4 font-bold",
                askedMore ? "border-fig bg-fig text-paper" : "border-border bg-card",
              )}
            >
              {maxParty + 1}+
            </button>
          </div>
          <p className="text-sm text-muted-foreground">{partyHint(maxParty)}</p>
          {(askedMore || (maxParty > 1 && party === maxParty)) && (
            <p role={askedMore ? "alert" : undefined} className="rounded-lg bg-yel-soft p-3" data-testid="more-adults">
              {askedMore && `This booking can be for up to ${adults(maxParty)}. `}
              {MORE_ADULTS_NOTE}
            </p>
          )}
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {blocked && <p className="rounded-lg bg-muted p-3">{NOT_YET[blocked]}</p>}

      {!signedIn ? (
        <Button asChild>
          <Link href={`/login?next=${encodeURIComponent(props.path)}`}>Sign in to book a time</Link>
        </Button>
      ) : (
        chosen && (
          <Button
            disabled={pending}
            onClick={() =>
              run(
                () => bookTime(chosen.id, party),
                (d) => router.push(`/me/bookings/${(d as { id: string }).id}`),
              )
            }
          >
            {booking ? "Change to" : "Book"} {displayTime(chosen.starts_at, tz)} for {adults(party)}
          </Button>
        )
      )}
      {props.addressNote && <p className="text-sm text-muted-foreground">{props.addressNote}</p>}
    </section>
  );
}
