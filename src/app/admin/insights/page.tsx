import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { BarList, Stat, minutes } from "@/components/insights/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { requireAdmin } from "@/lib/auth";
import { WEEKDAYS, clockLabel, monthLabel, pct, type Insights } from "@/lib/insights";
import { AU_STATES } from "@/lib/listing/options";
import { addDays } from "@/lib/seller/dates";
import { createClient } from "@/lib/supabase/server";
import { displayDate, todayIn } from "@/lib/time";

export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Insights for our team (decision 136): admins only, enforced by admin_insights() too. */
export default async function InsightsPage({ searchParams }: PageProps<"/admin/insights">) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayIn();
  const from = typeof sp.from === "string" && ISO.test(sp.from) ? sp.from : addDays(today, -90);
  const to = typeof sp.to === "string" && ISO.test(sp.to) ? sp.to : addDays(today, 60);
  const state = typeof sp.state === "string" && (AU_STATES as readonly string[]).includes(sp.state) ? sp.state : "";
  const suburb = typeof sp.suburb === "string" ? sp.suburb.trim().slice(0, 80) : "";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_insights", {
    p_from: from,
    p_to: to,
    p_state: state || undefined,
    p_suburb: suburb || undefined,
  });
  if (error) throw error;
  const i = data as unknown as Insights;
  const b = i.bookings;
  const a = i.arrival;

  return (
    <PageShell className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <PageTitle>Insights</PageTitle>
        <p className="text-muted-foreground">
          Sale days from {displayDate(from)} to {displayDate(to)}
          {suburb || state ? ` · ${[suburb, state].filter(Boolean).join(", ")}` : ""}. Searches aren&apos;t tied to
          anyone.
        </p>
      </div>

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="flex flex-col gap-1">
          <span>From</span>
          <Input type="date" name="from" defaultValue={from} />
        </label>
        <label className="flex flex-col gap-1">
          <span>To</span>
          <Input type="date" name="to" defaultValue={to} />
        </label>
        <label className="flex flex-col gap-1">
          <span>State</span>
          <NativeSelect name="state" defaultValue={state}>
            <option value="">All</option>
            {AU_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1">
          <span>Suburb</span>
          <Input name="suburb" defaultValue={suburb} placeholder="Any" />
        </label>
        <Button type="submit">Show</Button>
      </form>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Sales" data-testid="insights-sales">
        <Stat label="Sales" value={i.sales} note={`${i.sale_days} sale days`} />
        <Stat label="Photos per sale" value={i.photos_per_sale ?? "—"} />
        <Stat label="Items per sale" value={i.items_per_sale ?? "—"} />
        <Stat label="Walk-ins counted" value={b.walk_ins} />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Bookings" data-testid="insights-bookings">
        <Stat label="Booked" value={b.booked} note={`${b.adults_booked} adults`} />
        <Stat label="Came" value={b.came} note={pct(b.came, b.booked)} />
        <Stat label="Didn't come" value={b.did_not_come} note={pct(b.did_not_come, b.booked)} />
        <Stat label="Cancelled" value={b.cancelled} note="by the buyer" />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <BarList
          title="Popular booked times"
          rows={i.popular_times.map((t) => ({ label: clockLabel(t.time), value: t.bookings }))}
        />
        <div className="flex flex-col gap-4">
          <BarList
            title="Sale days by weekday"
            rows={i.by_weekday.map((d) => ({ label: WEEKDAYS[d.weekday - 1] ?? "", value: d.days }))}
          />
          <BarList
            title="Sale days by month"
            rows={i.by_month.map((m) => ({ label: monthLabel(m.month), value: m.days }))}
          />
        </div>
      </div>

      <section className="flex flex-col gap-3" aria-label="On the day" data-testid="insights-timing">
        <h2 className="text-xl">On the day</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat
            label="“I'm here” vs booked time"
            value={minutes(a.median_minutes)}
            note={`median, ${a.tapped_here} taps (minus is early)`}
          />
          <Stat
            label="Let in after booked time"
            value={minutes(i.let_in.median_minutes)}
            note={`median, ${i.let_in.count} let in`}
          />
          <Stat label="Time inside" value={minutes(i.stay.median_minutes)} note={`median, ${i.stay.count} recorded`} />
          <Stat label="Average time inside" value={minutes(i.stay.average_minutes)} />
        </div>
        <BarList
          title="When people tapped “I'm here”"
          rows={[
            { label: "15+ min early", value: a.early_15_plus },
            { label: "0–15 min early", value: a.early_0_15 },
            { label: "0–15 min late", value: a.late_0_15 },
            { label: "15+ min late", value: a.late_15_plus },
          ]}
        />
      </section>

      <section className="flex flex-col gap-3" aria-label="Who came" data-testid="insights-party">
        <h2 className="text-xl">Who came</h2>
        <p className="text-muted-foreground">
          From the door&apos;s count when people were let in ({i.party.recorded} bookings).
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Adults booked / came" value={`${i.party.adults_booked} / ${i.party.adults_came}`} />
          <Stat
            label="Children came"
            value={i.party.children_came}
            note={`${i.party.with_children} bookings brought children`}
          />
          <Stat label="Booked 2, came alone" value={i.party.booked_2_came_1} />
          <Stat label="Booked 1, came with others" value={i.party.booked_1_came_2} />
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <BarList
          title="Areas"
          rows={i.by_area.map((x) => ({ label: [x.suburb, x.state].filter(Boolean).join(" "), value: x.sales }))}
        />
        <BarList title="Top searches" rows={i.searches.map((x) => ({ label: x.query, value: x.count }))} />
        <BarList title="Places searched" rows={i.places_searched.map((x) => ({ label: x.place, value: x.count }))} />
      </div>
      <p className="text-muted-foreground">
        {i.searches_with_no_results === 1
          ? "1 search in this period found no sales."
          : `${i.searches_with_no_results} searches in this period found no sales.`}
      </p>
    </PageShell>
  );
}
