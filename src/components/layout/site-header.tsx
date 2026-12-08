import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DesktopNav } from "@/components/layout/nav-link-list";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { siteConfig } from "@/lib/site";
import { signOut } from "@/app/auth/actions";
import { PaymentProblem } from "@/components/membership/membership-card";
import { getCurrentSubscription } from "@/lib/billing/account";
import { dayText } from "@/lib/billing/format";
import { membershipState } from "@/lib/billing/state";
import { getSettings } from "@/lib/settings";
import { todayIn } from "@/lib/time";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const { name } = siteConfig();
  const paymentProblem = user ? await paymentProblemUntil(user.id) : null;

  return (
    <header className="sticky top-0 z-40 bg-bar pt-[env(safe-area-inset-top)] text-bar-foreground shadow-[0_1px_0_var(--line)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-display text-lg font-extrabold tracking-tight text-bar-accent"
        >
          {name}
        </Link>
        <DesktopNav />
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {isAdmin(user) && (
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="hidden text-bar-foreground hover:bg-white/10 hover:text-bar-foreground md:inline-flex"
                >
                  <Link href="/admin">Admin</Link>
                </Button>
              )}
              <form action={signOut} className="hidden md:block">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="border-bar-foreground/60 bg-transparent text-bar-foreground hover:bg-white/10 hover:text-bar-foreground"
                >
                  Sign out
                </Button>
              </form>
            </>
          ) : (
            <Button asChild size="sm">
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
      {paymentProblem && <PaymentProblem compact until={paymentProblem} />}
    </header>
  );
}

/** A failed payment shows a small banner on every page during the grace period (spec). */
async function paymentProblemUntil(userId: string): Promise<string | null> {
  const sub = await getCurrentSubscription(userId);
  if (!sub || sub.status !== "past_due") return null;
  const settings = await getSettings();
  const state = membershipState({
    sub,
    foundingUntil: settings.foundingUntil,
    today: todayIn(settings.launchTimezone),
  });
  return state.kind === "past_due" ? dayText(state.sub.graceUntil, settings.launchTimezone, { year: false }) : null;
}
