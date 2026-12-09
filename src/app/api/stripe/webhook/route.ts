import { processWebhook } from "@/lib/billing/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stripe events → `subscriptions` (spec). The raw body is needed for the signature check. */
export async function POST(request: Request) {
  const raw = await request.text();
  const { status, body } = await processWebhook(raw, request.headers.get("stripe-signature"));
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}
