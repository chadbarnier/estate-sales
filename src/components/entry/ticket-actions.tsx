"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  cantMakeIt,
  checkIn,
  giveUpPlace,
  iHaveLeft,
  keepPlace,
  keepTentative,
  moveLater,
  reportNobodyHere,
  type EntryResult,
} from "@/app/bookings/actions";

type Run = (fn: () => Promise<EntryResult<unknown>>, done?: (data: unknown) => void) => void;

function useRun(): [Run, boolean, string | null] {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run: Run = (fn, done) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      if (done) done(r.data);
      router.refresh();
    });
  };
  return [run, pending, error];
}

function Alert({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-destructive">
      {error}
    </p>
  ) : null;
}

/** Once inside: "I've left" (134). Optional; it tells the family the house has room. */
export function LeftButton({ bookingId }: { bookingId: string }) {
  const [run, pending, error] = useRun();
  return (
    <div className="flex flex-col gap-2">
      <Alert error={error} />
      <Button variant="outline" disabled={pending} onClick={() => run(() => iHaveLeft(bookingId))}>
        I&apos;ve left
      </Button>
      <p className="text-sm text-muted-foreground">Tap when you leave, so the family knows there&apos;s room inside.</p>
    </div>
  );
}

/** The ticket's buttons: I'm here, Running late?, and the quiet link at the bottom. */
export function TicketButtons({ bookingId, checkinOpen }: { bookingId: string; checkinOpen: boolean }) {
  const [run, pending, error] = useRun();
  return (
    <div className="flex flex-col gap-3">
      <Alert error={error} />
      {checkinOpen && (
        <Button disabled={pending} onClick={() => run(() => checkIn(bookingId))}>
          I&apos;m here
        </Button>
      )}
      <Button asChild variant="outline">
        <Link href={`/me/bookings/${bookingId}/later`}>Running late?</Link>
      </Button>
    </div>
  );
}

/** "Nobody's here yet?" (117): only during their time. */
export function NobodyHere({ bookingId, reported }: { bookingId: string; reported: boolean }) {
  const [run, pending, error] = useRun();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(reported);
  if (done) {
    return (
      <p role="status" className="rounded-lg bg-muted p-3">
        Thanks for telling us. We&apos;ve let the family know, and this won&apos;t count against you if nobody lets you
        in.
      </p>
    );
  }
  if (!asking) {
    return (
      <button
        type="button"
        className="min-h-11 self-start text-left text-fig underline"
        onClick={() => setAsking(true)}
      >
        Nobody&apos;s here yet?
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <p>
        If the house is locked or nobody answers, tell us. We&apos;ll let the family know, and your booking won&apos;t
        count as missed.
      </p>
      <Alert error={error} />
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(
            () => reportNobodyHere(bookingId),
            () => setDone(true),
          )
        }
      >
        Nobody&apos;s here
      </Button>
    </div>
  );
}

/** The sale opened late (122): keep the place or give it up without it counting. */
export function DelayButtons({ bookingId, noticeId }: { bookingId: string; noticeId: string }) {
  const [run, pending, error] = useRun();
  return (
    <div className="flex flex-col gap-3">
      <Alert error={error} />
      <Button disabled={pending} onClick={() => run(() => keepPlace(noticeId))}>
        Keep my place
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(() => giveUpPlace(bookingId))}>
        Give up my place
      </Button>
    </div>
  );
}

/** Time passed or marked absent (112, 115): three plain choices. */
export function LateChoices({ bookingId, absentNow }: { bookingId: string; absentNow: boolean }) {
  const [run, pending, error] = useRun();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <Alert error={error} />
      <Button
        disabled={pending}
        onClick={() =>
          absentNow
            ? run(() => checkIn(bookingId))
            : run(
                () => moveLater(bookingId, 0, true),
                (d) => {
                  const out = d as { outcome: string };
                  if (out.outcome !== "moved") router.push(`/me/bookings/${bookingId}?moved=${out.outcome}`);
                },
              )
        }
      >
        I&apos;m here
      </Button>
      <Button asChild variant="outline">
        <Link href={`/me/bookings/${bookingId}/later`}>I&apos;m on my way</Link>
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(() => cantMakeIt(bookingId))}>
        I can&apos;t make it today
      </Button>
    </div>
  );
}

/** A quiet way out, before the day. */
export function CancelLink({ bookingId }: { bookingId: string }) {
  const [run, pending, error] = useRun();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className="min-h-11 self-start text-left text-fig underline"
        onClick={() => setAsking(true)}
      >
        Can&apos;t make it?
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <p>Your place will go to the next person on the waitlist. Cancelling never counts against you.</p>
      <Alert error={error} />
      <Button variant="outline" disabled={pending} onClick={() => run(() => cantMakeIt(bookingId))}>
        Cancel my booking
      </Button>
    </div>
  );
}

/** After the family moved their sale (93). */
export function TentativeButtons({ bookingId }: { bookingId: string }) {
  const [run, pending, error] = useRun();
  return (
    <div className="flex flex-col gap-3">
      <Alert error={error} />
      <Button disabled={pending} onClick={() => run(() => keepTentative(bookingId))}>
        Keep my place
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(() => cantMakeIt(bookingId))}>
        I can&apos;t make it
      </Button>
    </div>
  );
}
