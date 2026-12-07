import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { isAdmin, requireUser } from "@/lib/auth";
import { signOut } from "@/app/auth/actions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser("/me");
  const name = user.profile?.display_name;

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <PageTitle>{name ? `Hi, ${name}` : "Your account"}</PageTitle>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all" data-testid="account-email">
              {user.email}
            </dd>
            <dt className="text-muted-foreground">Membership</dt>
            {/* Paid/free tiers arrive in Milestone 5. */}
            <dd>Free member</dd>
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
