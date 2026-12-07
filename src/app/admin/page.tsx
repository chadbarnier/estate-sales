import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export default async function AdminHome() {
  const supabase = await createClient();
  const { data: audit } = await supabase
    .from("admin_audit")
    .select("id, action, target, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <PageShell className="flex flex-col gap-6">
      <PageTitle>Admin</PageTitle>
      <p className="text-muted-foreground">
        Review queue, care tasks, users, sales, reports and settings arrive with later milestones.
      </p>
      <Card>
        <CardHeader>
          <CardTitle>Recent admin actions</CardTitle>
        </CardHeader>
        <CardContent>
          {audit && audit.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {audit.map((a) => (
                <li key={a.id} className="flex flex-wrap gap-x-3">
                  <span className="font-medium">{a.action}</span>
                  <span className="text-muted-foreground">{a.target}</span>
                  <time className="text-muted-foreground" dateTime={a.created_at}>
                    {new Date(a.created_at).toLocaleString("en-AU", { timeZone: "Australia/Sydney" })}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nothing yet.</p>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
