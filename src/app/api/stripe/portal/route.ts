import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { sameOrigin } from "@/lib/billing/checkout";
import { getCurrentSubscription } from "@/lib/billing/account";
import { getBillingProvider } from "@/lib/billing/provider";
import { siteConfig } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Open the customer portal (spec). `flow=cancel` goes straight to the cancel step, so cancelling is two
 * clicks from /me: "Cancel membership" here, then confirm.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/me", request.url), 303);
  const sub = await getCurrentSubscription(user.id);
  if (!sub) return NextResponse.redirect(new URL("/membership", request.url), 303);

  const form = await request.formData();
  const site = siteConfig();
  try {
    const provider = await getBillingProvider();
    const { url } = await provider.createPortal({
      customerId: sub.customerId,
      returnUrl: `${site.url}/me`,
      flow: form.get("flow") === "cancel" ? "cancel" : undefined,
      subscriptionId: sub.subscriptionId,
      afterCancelUrl: `${site.url}/me/membership/cancelled`,
    });
    return NextResponse.redirect(new URL(url, request.url), 303);
  } catch (e) {
    console.error("Portal failed", e);
    return NextResponse.redirect(new URL("/me?billing=unavailable", request.url), 303);
  }
}
