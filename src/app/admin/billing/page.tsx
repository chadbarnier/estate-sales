import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { PendingButton } from "@/components/membership/pending-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { planName } from "@/lib/billing/plans";
import { createClient } from "@/lib/supabase/server";
import { findMember } from "./actions";

export default async function AdminBillingPage({ searchParams }: PageProps<"/admin/billing">) {
  const { notfound } = await searchParams;
  const { data: recent } = await (
    await createClient()
  )
    .from("subscriptions")
    .select("user_id, status, plan, provider, created_at, profiles(display_name)")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <PageTitle>Member billing</PageTitle>
      <form action={findMember} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <Label htmlFor="email">Find a member by email</Label>
          <Input id="email" name="email" type="email" required />
        </div>
        <PendingButton>Find</PendingButton>
      </form>
      {typeof notfound === "string" && <p role="alert">No account uses {notfound}.</p>}
      <Card>
        <CardHeader>
          <CardTitle>Newest subscriptions</CardTitle>
        </CardHeader>
        <CardContent>
          {recent && recent.length ? (
            <ul className="flex flex-col gap-2">
              {recent.map((s) => (
                <li key={`${s.user_id}-${s.created_at}`} className="flex flex-wrap gap-x-3">
                  <Link href={`/admin/billing/${s.user_id}`} className="font-medium underline underline-offset-4">
                    {s.profiles?.display_name ?? "Member"}
                  </Link>
                  <span>{planName(s.plan as "monthly" | "annual" | null)}</span>
                  <span className="text-muted-foreground">{s.status}</span>
                  {s.provider === "fake" && <span className="text-muted-foreground">test</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No subscriptions yet.</p>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
