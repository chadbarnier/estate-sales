import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { getFamilySale } from "@/lib/seller/data";
import { delayPreview, entryOverview, saleSummary } from "@/lib/entry/seller";
import { AfterSale } from "@/components/entry/after-sale";
import { cn } from "@/lib/utils";
import { displayDate, displayTime, todayIn } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function EntryPage({ params }: PageProps<"/seller/sales/[id]/entry">) {
  const { id } = await params;
  const { sale } = await getFamilySale(id);
  const [days, summary] = await Promise.all([entryOverview(id), saleSummary(id)]);
  const after = new Map(summary.map((x) => [x.sale_day_id, x]));
  const tz = sale.timezone;
  const now = new Date();
  const today = todayIn(tz, now);
  const todayDay = days.find((d) => d.day_date === today && d.slots_enabled);
  const preview = todayDay ? await delayPreview(todayDay.id, 15) : null;
  const canDelay = preview && (preview.allowed || preview.reason === "minutes");

  return (
    <PageShell className="flex max-w-xl flex-col gap-5">
      <Link href="/seller" className="flex min-h-11 items-center gap-1 self-start text-fig">
        <ChevronLeft aria-hidden className="size-5" />
        Your sales
      </Link>
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">
          {todayDay ? "Today · " : ""}
          {sale.title}
        </p>
        <PageTitle>Bookings</PageTitle>
      </div>

      {todayDay && (
        <Button asChild data-testid="open-door">
          <Link href={`/seller/sales/${id}/door/${todayDay.id}`}>
            Open door mode · now {displayTime(now.toISOString(), tz)}
          </Link>
        </Button>
      )}
      {todayDay?.doors_open_at && (
        <p className="rounded-lg bg-yel-soft p-3">
          You&apos;re opening at {displayTime(todayDay.doors_open_at, tz)} today. Everyone booked has been told.
        </p>
      )}

      {days.length === 0 && <p>Add your dates first, then booked times appear here.</p>}

      {days.map((d) => (
        <section key={d.id} className="flex flex-col gap-3" data-testid="entry-day">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xl">{displayDate(d.day_date)}</h2>
            {d.slots_enabled && <span className="font-bold">{d.booked_people} booked</span>}
          </div>
          {after.get(d.id) && <AfterSale s={after.get(d.id)!} tz={tz} />}
          {!d.slots_enabled ? (
            <p>Walk in all day: no booked times.</p>
          ) : (
            <>
              <p className="text-muted-foreground">Tap a time to see its line.</p>
              <ul className="flex flex-col gap-1.5">
                {d.slots.map((s) => {
                  const pct = Math.min(100, Math.round((s.people / s.capacity) * 100));
                  const row = (
                    <>
                      <span className="w-20 shrink-0 font-bold tabular-nums">{displayTime(s.starts_at, tz)}</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <span
                          className={cn("block h-full rounded-full", s.members_only ? "bg-yel" : "bg-fig")}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      <span className="w-14 text-right whitespace-nowrap tabular-nums">
                        {s.people}/{s.capacity}
                      </span>
                    </>
                  );
                  const cls = cn(
                    "flex min-h-12 items-center gap-3 rounded-xl border px-3",
                    s.members_only ? "border-yel bg-yel-soft" : "bg-card",
                  );
                  return (
                    <li key={s.id}>
                      {d.id === todayDay?.id ? (
                        <Link
                          href={`/seller/sales/${id}/door/${d.id}?time=${s.id}`}
                          className={cls}
                          aria-label={`${displayTime(s.starts_at, tz)}: ${s.people} of ${s.capacity} booked`}
                        >
                          {row}
                          <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
                        </Link>
                      ) : (
                        <div
                          className={cls}
                          aria-label={`${displayTime(s.starts_at, tz)}: ${s.people} of ${s.capacity} booked`}
                        >
                          {row}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="text-sm text-muted-foreground">
                {d.slots.some((s) => s.members_only) && "Yellow is members' hour. "}
                {d.waitlist > 0 && `${d.waitlist} on the waitlist. `}
                {d.walk_ins && d.booked_entry_until && `Walk-ins from ${displayTime(d.booked_entry_until, tz)}.`}
              </p>
            </>
          )}
        </section>
      ))}

      <div className="flex flex-col gap-2">
        {canDelay && todayDay && (
          <Button asChild variant="outline">
            <Link href={`/seller/sales/${id}/entry/open-late?day=${todayDay.id}`}>Not ready to open?</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href={`/seller/sales/${id}/entry/help`}>Need help?</Link>
        </Button>
      </div>
    </PageShell>
  );
}
