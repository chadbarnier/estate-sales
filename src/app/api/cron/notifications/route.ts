import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { deliverQueuedEmails } from "@/lib/email/deliver-queued";

export const dynamic = "force-dynamic";

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Called every minute by pg_cron (through pg_net) with the shared CRON_SECRET. */
export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await deliverQueuedEmails();
  return NextResponse.json(result);
}
