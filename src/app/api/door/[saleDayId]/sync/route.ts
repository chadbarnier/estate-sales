import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/seller/data";

export const dynamic = "force-dynamic";

const KINDS = new Set(["check_in", "absent", "admit", "walk_in"]);

/**
 * Taps saved on the door phone. Each has an id made on the phone, so sending the same taps twice
 * changes nothing (door_sync ignores ids it has seen).
 */
export async function POST(req: Request, { params }: RouteContext<"/api/door/[saleDayId]/sync">) {
  const { saleDayId } = await params;
  if (!isUuid(saleDayId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { events?: unknown } | null;
  const events = Array.isArray(body?.events) ? body.events : null;
  if (!events || events.length > 500) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const clean = events.flatMap((e) => {
    if (typeof e !== "object" || e === null) return [];
    const x = e as Record<string, unknown>;
    if (typeof x.id !== "string" || !isUuid(x.id) || typeof x.kind !== "string" || !KINDS.has(x.kind)) return [];
    if (typeof x.at !== "string" || Number.isNaN(Date.parse(x.at))) return [];
    return [
      {
        id: x.id,
        kind: x.kind,
        at: x.at,
        booking_id: typeof x.booking_id === "string" && isUuid(x.booking_id) ? x.booking_id : undefined,
        slot_id: typeof x.slot_id === "string" && isUuid(x.slot_id) ? x.slot_id : undefined,
        delta: typeof x.delta === "number" && Number.isInteger(x.delta) ? x.delta : undefined,
      },
    ];
  });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("door_sync", { p_sale_day_id: saleDayId, p_events: clean });
  if (error) {
    const status = error.code === "42501" ? 403 : 500;
    return NextResponse.json({ error: status === 403 ? error.message : "Couldn't send the taps." }, { status });
  }
  return NextResponse.json(
    { result: data, accepted: clean.map((e) => e.id) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
