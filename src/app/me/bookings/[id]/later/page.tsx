import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { LaterForm, type LaterOption } from "@/components/entry/later-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { myBooking } from "@/lib/entry/queries";
import { LATER_MINUTES, laterLabel, laterOutcome } from "@/lib/entry/format";
import { displayTime } from "@/lib/time";

export const metadata: Metadata = { title: "How long will you be?", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LaterPage({ params }: PageProps<"/me/bookings/[id]/later">) {
  const { id } = await params;
  await requireUser(`/me/bookings/${id}/later`);
  const b = await myBooking(id);
  if (!b || !["booked", "checked_in", "absent", "missed"].includes(b.status)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc("later_time_choices", { p_booking_id: id });
  const now = new Date();
  const ctx = { party: b.party_size, tz: b.timezone, walkInsFrom: b.walk_ins_from, now };
  const options: LaterOption[] = LATER_MINUTES.map((m) => {
    const c = data?.find((d) => d.minutes === m) ?? { minutes: m, slot_id: null, starts_at: null };
    return {
      minutes: m,
      label: laterLabel(m),
      outcome: laterOutcome(c, ctx),
      time: c.starts_at ? displayTime(c.starts_at, b.timezone) : null,
    };
  });
  if (b.walk_ins_from) {
    options.push({
      minutes: 240,
      label: "Longer",
      outcome: `Walk in from ${displayTime(b.walk_ins_from, b.timezone)}`,
      time: null,
    });
  }

  return (
    <PageShell className="flex max-w-md flex-col gap-4">
      <Link href={`/me/bookings/${id}`} className="flex min-h-11 items-center gap-1 self-start text-fig">
        <ChevronLeft aria-hidden className="size-5" />
        Your booking
      </Link>
      <PageTitle>How long will you be?</PageTitle>
      <p>We&apos;ll move you to a time with room after you arrive. The family sees it straight away.</p>
      <LaterForm bookingId={id} options={options} />
      <p className="text-sm text-muted-foreground">
        If no time has room, you&apos;ll join the waitlist. Members&apos; hour times are only offered to members.
      </p>
    </PageShell>
  );
}
