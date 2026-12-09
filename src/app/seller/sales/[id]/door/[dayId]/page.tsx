import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { DoorMode } from "@/components/entry/door-mode";
import { getFamilySale, isUuid } from "@/lib/seller/data";

export const metadata: Metadata = { title: "Door mode", robots: { index: false } };

/**
 * Door mode. The page itself carries no names: the list is fetched by the phone and kept in
 * IndexedDB so it keeps working without signal (decision 96).
 */
export default async function DoorPage({ params, searchParams }: PageProps<"/seller/sales/[id]/door/[dayId]">) {
  const { id, dayId } = await params;
  const { time } = await searchParams;
  if (!isUuid(dayId)) notFound();
  const { sale, days } = await getFamilySale(id);
  if (!days.some((d) => d.id === dayId)) notFound();
  return (
    <PageShell className="flex max-w-xl flex-col gap-4">
      <Link href={`/seller/sales/${id}/entry`} className="flex min-h-11 items-center gap-1 self-start text-fig">
        <ChevronLeft aria-hidden className="size-5" />
        Bookings
      </Link>
      <PageTitle className="sr-only">Door mode · {sale.title}</PageTitle>
      <DoorMode saleId={id} dayId={dayId} initialSlotId={typeof time === "string" && isUuid(time) ? time : undefined} />
    </PageShell>
  );
}
