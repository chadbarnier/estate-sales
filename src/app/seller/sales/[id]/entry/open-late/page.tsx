import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { OpenLateForm, type DelayChoice } from "@/components/entry/open-late-form";
import { getFamilySale } from "@/lib/seller/data";
import { getSettings } from "@/lib/settings";
import { delayPreview } from "@/lib/entry/seller";
import { delayExplainer } from "@/lib/entry/format";
import { displayTime } from "@/lib/time";

export const metadata: Metadata = { title: "Not ready to open?", robots: { index: false } };
export const dynamic = "force-dynamic";

const REASONS: Record<string, string> = {
  already: "You've already moved the opening time today. Call us if you need more help.",
  too_early: "You can do this from the morning of the sale.",
  too_late: "It's too late to move the opening time now. Call us and we'll help.",
  no_times: "This day has no booked times, so there's nobody to move.",
};

export default async function OpenLatePage({ params, searchParams }: PageProps<"/seller/sales/[id]/entry/open-late">) {
  const { id } = await params;
  const { day } = await searchParams;
  const [{ sale, days }, settings] = await Promise.all([getFamilySale(id), getSettings()]);
  const d = days.find((x) => x.id === day);
  const tz = sale.timezone;
  const phone = settings.supportContact.phone;

  const p15 = d ? await delayPreview(d.id, 15) : null;
  const max = p15?.max_minutes ?? 30;
  const previews = d ? await Promise.all([15, 30].filter((m) => m <= max).map((m) => delayPreview(d.id, m))) : [];
  const choices: DelayChoice[] = previews
    .filter((p): p is NonNullable<typeof p> => Boolean(p?.allowed))
    .map((p) => ({
      minutes: Math.round((new Date(p.new_opens_at).getTime() - new Date(p.opens_at).getTime()) / 60_000),
      newTime: displayTime(p.new_opens_at, tz),
      explainer: delayExplainer(p, tz),
      peopleWaiting: p.people_waiting,
    }));
  const refused = p15 && !p15.allowed && p15.reason !== "minutes" ? REASONS[p15.reason ?? ""] : null;

  return (
    <PageShell className="flex max-w-xl flex-col gap-5">
      <Link href={`/seller/sales/${id}/entry`} className="flex min-h-11 items-center gap-1 self-start text-fig">
        <ChevronLeft aria-hidden className="size-5" />
        Bookings
      </Link>
      <PageTitle>Not ready to open?</PageTitle>
      {d && (
        <p>
          People have planned their morning around your times, so please open as close to {displayTime(d.opens_at, tz)}{" "}
          as you can.
        </p>
      )}
      {refused || !d ? (
        <p className="rounded-lg bg-muted p-3">{refused ?? "We couldn't find that day."}</p>
      ) : (
        choices.length > 0 && <OpenLateForm saleId={id} saleDayId={d.id} choices={choices} />
      )}
      <p className="text-muted-foreground">
        Later than {max} minutes?{" "}
        {phone ? (
          <a href={`tel:${phone.replace(/\s/g, "")}`} className="font-bold text-fig underline">
            Call us
          </a>
        ) : (
          "Contact us"
        )}{" "}
        and we&apos;ll help.
      </p>
    </PageShell>
  );
}
