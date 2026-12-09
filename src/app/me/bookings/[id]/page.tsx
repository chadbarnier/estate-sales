import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ChevronLeft, MapPin } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Ticket } from "@/components/entry/ticket";
import {
  CancelLink,
  DelayButtons,
  LateChoices,
  LeftButton,
  NobodyHere,
  TentativeButtons,
  TicketButtons,
} from "@/components/entry/ticket-actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { myBooking, saleAddress } from "@/lib/entry/queries";
import { canReportNobody, mapsUrl, ticketPhase } from "@/lib/entry/format";
import { displayDate, displayDateTime, displayTime, shortDate } from "@/lib/time";

export const metadata: Metadata = { title: "Your entry", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: string }> = {
  upcoming: { label: "Booked", tone: "status-ok" },
  checkin: { label: "Booked", tone: "status-ok" },
  here: { label: "Here", tone: "status-ok" },
  inside: { label: "Inside", tone: "status-ok" },
  left: { label: "Left", tone: "status-gone" },
  absent: { label: "Marked absent", tone: "status-late" },
};

const MOVED: Record<string, string> = {
  waitlist: "Every later time is full, so you're on the waitlist. We'll offer you the first place that comes up.",
  walk_in: "There are no booked times left with room, so please join the walk-ins.",
};

export default async function BookingPage({ params, searchParams }: PageProps<"/me/bookings/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  await requireUser(`/me/bookings/${id}`);
  const b = await myBooking(id);
  if (!b || !b.starts_at) notFound();

  const now = new Date();
  const phase = ticketPhase(b, now);
  const tz = b.timezone;
  const supabase = await createClient();
  const [address, reported, ua] = await Promise.all([
    saleAddress(b.sale_id),
    supabase.from("no_show_reports").select("booking_id").eq("booking_id", b.id).maybeSingle(),
    headers().then((h) => h.get("user-agent") ?? ""),
  ]);
  const saleName = b.display_name ? `${b.display_name} sale` : (b.sale_title ?? "Sale");
  const dateLine = `${shortDate(b.day_date!)} · ${saleName}`;
  const walkIns = b.walk_ins_from ? displayTime(b.walk_ins_from, tz) : null;
  const street = address?.street;
  const place = [address?.suburb, address?.state, address?.postcode].filter(Boolean).join(" ");
  const moved = typeof sp.moved === "string" ? MOVED[sp.moved] : null;

  const back = (
    <Link href="/me/bookings" className="flex min-h-11 items-center gap-1 self-start text-fig">
      <ChevronLeft aria-hidden className="size-5" />
      Your bookings
    </Link>
  );

  if (phase === "tentative") {
    return (
      <PageShell className="flex max-w-md flex-col gap-4">
        {back}
        <PageTitle>The family has moved their sale</PageTitle>
        <p>
          The {saleName} is now on {displayDate(b.day_date!)}. We&apos;ve held you a place at the same time of day, but
          we can&apos;t guarantee it until you say yes.
        </p>
        <div className="rounded-xl border bg-card p-4">
          <span className="status-pill status-moved">Held for you</span>
          <p className="mt-2 text-lg font-bold">
            {shortDate(b.day_date!)} · {displayTime(b.starts_at, tz)}
          </p>
          <p className="text-muted-foreground">Party of {b.party_size}.</p>
        </div>
        {b.tentative_until && (
          <p>
            Please reply by <b>{displayDateTime(b.tentative_until, tz)}</b>. If we don&apos;t hear from you, the place
            is released for someone else.
          </p>
        )}
        <TentativeButtons bookingId={b.id} />
      </PageShell>
    );
  }

  if (phase === "cancelled" || phase === "ended") {
    return (
      <PageShell className="flex max-w-md flex-col gap-4">
        {back}
        <PageTitle>{phase === "cancelled" ? "This booking is cancelled" : "This sale day has finished"}</PageTitle>
        {moved && <p className="rounded-lg bg-muted p-3">{moved}</p>}
        {b.sale_slug && (
          <Button asChild variant="outline">
            <Link href={`/sales/${b.sale_slug}`}>See the sale</Link>
          </Button>
        )}
      </PageShell>
    );
  }

  if (phase === "passed") {
    return (
      <PageShell className="flex max-w-md flex-col gap-4">
        {back}
        <PageTitle>You&apos;ve missed your time</PageTitle>
        <p className="text-muted-foreground">
          {saleName} · booked {displayTime(b.starts_at, tz)} for {b.party_size}
        </p>
        <LateChoices bookingId={b.id} absentNow={false} />
        <p className="text-sm text-muted-foreground">
          Choosing any of these means this won&apos;t count as a missed booking.
        </p>
        <div className="rounded-xl bg-muted p-4 text-sm">
          <p className="font-bold">If you don&apos;t answer</p>
          <p>
            When the day ends, this becomes a missed booking.{" "}
            <Link href="/me/bookings#keeping" className="text-fig underline">
              Keeping your bookings
            </Link>
          </p>
        </div>
      </PageShell>
    );
  }

  const status = STATUS[phase];
  const delayed = Boolean(b.delay_notice_id);

  return (
    <PageShell className="flex max-w-md flex-col gap-4">
      {back}
      <PageTitle className="sr-only">Your entry</PageTitle>

      {delayed && (
        <section
          className="flex flex-col gap-3 rounded-xl border-2 border-yel bg-yel-soft p-4"
          data-testid="delay-notice"
        >
          <h2 className="text-xl">The sale is opening late</h2>
          <p>
            The family has had to push the start back {b.delay_minutes} minutes. Unfortunately, these things happen. The
            order of the line will still be honoured, and we&apos;re sorry for the wait.
          </p>
          <p>
            Your new time is <b>{displayTime(b.delay_mode === "catch_up" ? b.doors_open_at! : b.starts_at, tz)}</b>. It
            may be a little busier than usual when the doors open.
          </p>
          <DelayButtons bookingId={b.id} noticeId={b.delay_notice_id!} />
          <p className="text-sm text-muted-foreground">
            If you can&apos;t make the new time, giving up your place won&apos;t count against you.
          </p>
        </section>
      )}

      {moved && <p className="rounded-lg bg-muted p-3">{moved}</p>}

      <Ticket
        party={b.party_size}
        time={displayTime(
          b.delay_mode === "catch_up" && b.doors_open_at && delayed ? b.doors_open_at : b.starts_at,
          tz,
        )}
        line={
          b.previous_starts_at && b.previous_starts_at !== b.starts_at
            ? `Was ${displayTime(b.previous_starts_at, tz)} · ${dateLine}`
            : dateLine
        }
        code={b.code}
      />

      {phase === "absent" ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-late-bg p-4" data-testid="absent-notice">
          <p>
            You&apos;ve been marked as absent from this sale. If you&apos;re going to be late or miss a sale, please let
            us know in advance.
          </p>
          <p>Here now? You can still tap &ldquo;I&apos;m here&rdquo; until {displayTime(b.ends_at!, tz)}.</p>
          <LateChoices bookingId={b.id} absentNow />
        </div>
      ) : (
        status && (
          <div>
            <span className={`status-pill ${status.tone}`}>{status.label}</span>
          </div>
        )
      )}

      {phase === "here" && (
        <p>
          You&apos;re checked in. When the family calls the {displayTime(b.starts_at, tz)} line, show your code at the
          door.
        </p>
      )}
      {phase === "inside" && <LeftButton bookingId={b.id} />}
      {phase === "left" && b.left_at && (
        <p data-testid="left-note">Thanks for coming. You left at {displayTime(b.left_at, tz)}.</p>
      )}
      {(phase === "upcoming" || phase === "checkin") && (
        <TicketButtons bookingId={b.id} checkinOpen={phase === "checkin"} />
      )}
      {phase === "upcoming" && (
        <p className="text-sm text-muted-foreground">
          &ldquo;I&apos;m here&rdquo; opens at {displayTime(b.checkin_opens_at!, tz)}.
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <MapPin aria-hidden className="size-5 text-fig" />
          <span className="flex flex-col">
            {street ? (
              <>
                <span className="font-extrabold" data-testid="ticket-street">
                  {street}
                </span>
                <span className="text-[0.9375rem] text-muted-foreground">{place}</span>
              </>
            ) : (
              <>
                <span className="font-extrabold">{place}</span>
                {address?.my_reveal_at && (
                  <span className="text-[0.9375rem] text-muted-foreground">
                    The street address appears on {displayDateTime(address.my_reveal_at, tz)}.
                  </span>
                )}
              </>
            )}
          </span>
        </div>
        {street && (
          <Button asChild variant="outline">
            <a href={mapsUrl(`${street}, ${place}`, ua)} target="_blank" rel="noopener noreferrer">
              Directions
            </a>
          </Button>
        )}
      </div>

      <p className="text-[0.9375rem] text-muted-foreground">
        <b className="text-foreground">Bring your phone.</b> Your code is your place in the line; a screenshot or the
        booking email works too.
        {walkIns && <> Without it, you&apos;re welcome once walk-ins start at {walkIns}.</>}
      </p>

      <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4">
        <span className="font-extrabold">It&apos;s someone&apos;s home</span>
        <p className="text-[0.9375rem]">
          Often a family saying goodbye to someone they love. Go gently, ask before moving furniture, and pay before
          anything leaves the house.
        </p>
        <Link href="/guide/buying" className="text-[0.9375rem] font-bold text-fig underline">
          How estate sales work
        </Link>
      </div>

      {canReportNobody(b, now) && <NobodyHere bookingId={b.id} reported={Boolean(reported.data)} />}
      {phase === "upcoming" && <CancelLink bookingId={b.id} />}
    </PageShell>
  );
}
