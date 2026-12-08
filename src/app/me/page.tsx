import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { MembershipCard, PaymentProblem } from "@/components/membership/membership-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isAdmin, requireUser } from "@/lib/auth";
import { signOut } from "@/app/auth/actions";
import { getMembership, shouldShowFoundingOffer } from "@/lib/billing/account";
import { dayText } from "@/lib/billing/format";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const NOTES: Record<string, string> = {
  kept: "Your membership will carry on. Nothing else has changed.",
  switched: "You're now on the yearly plan. We've emailed you a receipt.",
};

export default async function AccountPage({ searchParams }: PageProps<"/me">) {
  const user = await requireUser("/me");
  if (await shouldShowFoundingOffer(user)) redirect("/membership/founding?next=/me");
  const params = await searchParams;
  const [{ state }, settings] = await Promise.all([getMembership(user.id), getSettings()]);
  const name = user.profile?.display_name;
  const note = Object.keys(NOTES).find((k) => params[k]);

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <PageTitle>{name ? `Hi, ${name}` : "Your account"}</PageTitle>

      {note && (
        <p role="status" className="rounded-lg border bg-muted/50 p-3">
          {NOTES[note]}
        </p>
      )}
      {params.billing === "unavailable" && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-3">
          We couldn&apos;t open your membership settings just now. Please try again in a minute.
        </p>
      )}
      {state.kind === "past_due" && <PaymentProblem until={dayText(state.sub.graceUntil, settings.launchTimezone)} />}

      <MembershipCard state={state} prices={settings.billing} tz={settings.launchTimezone} />

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all" data-testid="account-email">
              {user.email}
            </dd>
            {isAdmin(user) && (
              <>
                <dt className="text-muted-foreground">Role</dt>
                <dd>
                  <Badge variant="secondary">Admin</Badge>
                </dd>
              </>
            )}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Buying</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/me/bookings">Your bookings</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/me/weekend">My weekend: saved sales</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Selling</CardTitle>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/seller">Your sale listings</Link>
          </Button>
        </CardContent>
      </Card>

      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full md:w-auto">
          Sign out
        </Button>
      </form>
    </PageShell>
  );
}
