import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { OfferDialog } from "@/components/entry/offer-dialog";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { myBookings, myStanding, myWaitlist } from "@/lib/entry/queries";
import { adults, isLive, ordinal, ticketPhase } from "@/lib/entry/format";
import { displayDate, displayTime, shortDate, todayIn } from "@/lib/time";

export const metadata: Metadata = { title: "Your bookings", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  await requireUser("/me/bookings");
  const [bookings, lines, standing, settings] = await Promise.all([
    myBookings(),
    myWaitlist(),
    myStanding(),
    getSettings(),
  ]);
  const now = new Date();
  // Live bookings, plus anyone inside a sale right now (so "I've left" is easy to find).
  const upcoming = bookings.filter(
    (b) =>
      (isLive(b) && ticketPhase(b, now) !== "ended") ||
      (ticketPhase(b, now) === "inside" && b.closes_at != null && new Date(b.closes_at) > now),
  );
  const offer = lines.find((w) => w.status === "offered");
  const tz = settings.launchTimezone;
  const missed = standing?.missed_recent ?? 0;
  const limit = standing?.limit_count ?? 3;
  const windowDays = standing?.window_days ?? 90;
  const pausedUntil = standing?.paused_until && new Date(standing.paused_until) > now ? standing.paused_until : null;

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <PageTitle>Your bookings</PageTitle>
      {offer && <OfferDialog offer={offer} />}

      {upcoming.length === 0 && lines.length === 0 ? (
        <p className="text-muted-foreground">
          No bookings yet. When you book a time at a sale, your ticket appears here.{" "}
          <Link href="/sales" className="text-fig underline">
            Find a sale
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="my-bookings">
          {upcoming.map((b) => (
            <li key={b.id}>
              <Link
                href={`/me/bookings/${b.id}`}
                className="flex min-h-16 items-center gap-3 rounded-xl border bg-card p-4 hover:bg-accent"
              >
                <span className="flex flex-1 flex-col">
                  <span className="font-bold">
                    {shortDate(b.day_date!)} · {displayTime(b.starts_at!, b.timezone)}
                  </span>
                  <span className="text-muted-foreground">
                    {b.display_name ? `${b.display_name} sale` : b.sale_title} · {b.suburb} · {adults(b.party_size)}
                    {ticketPhase(b, now) === "inside" && " · inside now"}
                  </span>
                </span>
                <span className="code-gun text-lg">{b.code}</span>
                <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
              </Link>
            </li>
          ))}
          {lines.map((w) => (
            <li key={w.id} className="rounded-xl border bg-card p-4">
              <p className="font-bold">
                Waitlist · {shortDate(w.day_date)} · {ordinal(w.line_position)} in line
              </p>
              <p className="text-muted-foreground">
                {w.display_name ? `${w.display_name} sale` : w.sale_title} · {w.suburb}.{" "}
                {w.sale_slug && (
                  <Link href={`/sales/${w.sale_slug}`} className="text-fig underline">
                    See the sale
                  </Link>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}

      <section
        id="keeping"
        aria-labelledby="keeping-heading"
        className="flex flex-col gap-3 rounded-2xl border bg-card p-4"
      >
        <h2 id="keeping-heading" className="text-xl">
          Keeping your bookings
        </h2>
        <p>
          Families plan their day around who&apos;s coming. If you can&apos;t make it, cancel from your ticket and your
          place goes to someone on the waitlist.
        </p>
        <p className="font-bold" data-testid="missed-count">
          {missed === 0
            ? `No missed bookings in the last ${windowDays} days.`
            : `${missed} missed ${missed === 1 ? "booking" : "bookings"} in the last ${windowDays} days`}
        </p>
        <p className="text-muted-foreground">
          After {limit} missed bookings in {windowDays} days, booking pauses for 30 days. You can still go to any sale
          as a walk-in.
        </p>
        {pausedUntil && (
          <div className="rounded-xl bg-late-bg p-3" data-testid="paused">
            <p className="font-bold">When booking is paused</p>
            <p>
              You can book again from <b>{displayDate(todayIn(tz, new Date(pausedUntil)))}</b>. Until then you&apos;re
              welcome at any sale as a walk-in, after the booked times.
            </p>
          </div>
        )}
        <p className="text-sm">
          Think we&apos;ve got this wrong?{" "}
          <Link href="/help?topic=booking" className="text-fig underline">
            Tell us what happened
          </Link>
          .
        </p>
      </section>
    </PageShell>
  );
}
