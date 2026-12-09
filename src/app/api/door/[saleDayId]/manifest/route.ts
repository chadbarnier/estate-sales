import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/seller/data";

export const dynamic = "force-dynamic";

/** Today's door list for the family (door_manifest checks they may run the door). Never cached. */
export async function GET(_req: Request, { params }: RouteContext<"/api/door/[saleDayId]/manifest">) {
  const { saleDayId } = await params;
  if (!isUuid(saleDayId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("door_manifest", { p_sale_day_id: saleDayId });
  if (error) {
    const status = error.code === "42501" ? 403 : 500;
    return NextResponse.json({ error: status === 403 ? error.message : "Couldn't load the list." }, { status });
  }
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
