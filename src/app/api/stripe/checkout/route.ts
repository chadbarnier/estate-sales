import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { beginCheckout, sameOrigin } from "@/lib/billing/checkout";
import { isPlan } from "@/lib/billing/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Create a checkout session (spec). A plain form post from /membership, so it works before JavaScript loads. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const back = (q: string) => NextResponse.redirect(new URL(`/membership?${q}`, request.url), 303);
  const form = await request.formData();
  const plan = form.get("plan");
  if (!isPlan(plan)) return back("error=plan");

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(
      new URL(`/signup?next=${encodeURIComponent(`/membership?plan=${plan}`)}`, request.url),
      303,
    );
  }
  const promo = form.get("promo");
  const result = await beginCheckout(user, plan, typeof promo === "string" ? promo : null);
  if ("error" in result) return back(`plan=${plan}&error=${result.error}`);
  return NextResponse.redirect(new URL(result.url, request.url), 303);
}
