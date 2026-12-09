import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cardText, dayText } from "@/lib/billing/format";
import { planName, planPriceText, type PlanPrices } from "@/lib/billing/plans";
import type { MembershipState } from "@/lib/billing/state";
import { DefinitionRows } from "./parts";

/**
 * The membership card on /me (wireframe 5). "Manage membership" opens the portal; "Cancel membership"
 * opens it at the cancel step, so cancelling takes two clicks from here (spec acceptance).
 */
export function MembershipCard({ state, prices, tz }: { state: MembershipState; prices: PlanPrices; tz: string }) {
  const day = (d: Date | null) => dayText(d, tz, { weekday: "short" });
  let rows: [string, React.ReactNode][] = [];
  let manage = false;

  switch (state.kind) {
    case "founding":
      rows = [["Plan", "Founding member (every member feature, free)"]];
      break;
    case "none":
    case "ended":
      rows = [["Plan", state.kind === "ended" ? "Free account (membership ended)" : "Free account"]];
      break;
    case "trialing":
      manage = true;
      rows = [
        ["Plan", `${planName(state.sub.plan)}, free trial`],
        ["Trial ends", day(state.sub.trialEnd)],
        ["Then", state.sub.plan ? planPriceText(state.sub.plan, prices) : ""],
        ["Card", cardText(state.sub.cardBrand, state.sub.cardLast4)],
      ];
      break;
    case "active":
      manage = true;
      rows = [
        ["Plan", planName(state.sub.plan)],
        ["Renews", day(state.sub.currentPeriodEnd)],
        ["Price", state.sub.plan ? planPriceText(state.sub.plan, prices) : ""],
        ["Card", cardText(state.sub.cardBrand, state.sub.cardLast4)],
      ];
      break;
    case "cancelling":
      manage = true;
      rows = [
        ["Plan", `${planName(state.sub.plan)}, cancelled`],
        ["Member features until", day(state.sub.currentPeriodEnd)],
      ];
      break;
    case "past_due":
      manage = true;
      rows = [
        ["Plan", planName(state.sub.plan)],
        ["Status", "Payment due"],
        ["Member features until", day(state.sub.graceUntil)],
      ];
      break;
  }

  return (
    <Card data-testid="membership-card" data-state={state.kind}>
      <CardHeader>
        <CardTitle>Membership</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <DefinitionRows rows={rows} />
        {manage ? (
          <div className="flex flex-col gap-2">
            <form action="/api/stripe/portal" method="post">
              <Button type="submit" className="w-full sm:w-auto" data-testid="manage-membership">
                Manage membership
              </Button>
            </form>
            <p className="text-sm text-muted-foreground">
              Change plan or update your card.{" "}
              <Link href="/refunds" className="underline underline-offset-4">
                Refund policy
              </Link>
            </p>
            {state.kind !== "cancelling" && (
              <form action="/api/stripe/portal" method="post">
                <input type="hidden" name="flow" value="cancel" />
                <Button
                  type="submit"
                  variant="link"
                  className="h-auto min-h-11 px-0"
                  data-testid="cancel-membership-link"
                >
                  Cancel membership
                </Button>
              </form>
            )}
          </div>
        ) : state.kind !== "founding" ? (
          <Button asChild className="w-full sm:w-auto">
            <Link href="/membership">About membership</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** "We couldn't take your payment" (wireframe 8). Shown on /me and, smaller, under the site header. */
export function PaymentProblem({
  until,
  amount,
  compact = false,
}: {
  until: string;
  amount?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        role="status"
        className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950"
        data-testid="payment-banner"
      >
        We couldn&apos;t take your membership payment. You keep member features until {until}.{" "}
        <Link href="/me" className="font-medium underline underline-offset-4">
          Update your card
        </Link>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-amber-400 bg-amber-50 p-4 text-amber-950"
      data-testid="payment-problem"
    >
      <p className="font-semibold">We couldn&apos;t take your payment</p>
      <p>
        {amount ? `Your payment of ${amount} didn't go through. ` : ""}You keep member features until{" "}
        <strong>{until}</strong> while we try again. Updating your card fixes it.
      </p>
      <form action="/api/stripe/portal" method="post">
        <Button type="submit">Update card</Button>
      </form>
    </div>
  );
}
