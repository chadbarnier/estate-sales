import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { HelpForm } from "@/components/help/help-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { helpThreads } from "@/lib/help/queries";
import { HELP_STATUS_LABEL, HELP_TOPIC_LABEL } from "@/lib/help/format";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { displayDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { closeHelp, replyToHelp } from "@/app/help/actions";

export const dynamic = "force-dynamic";

/** Messages from "Ask for help" (132). Waiting ones first, oldest first, so nobody waits longest. */
export default async function AdminHelp({ searchParams }: PageProps<"/admin/help">) {
  await requireAdmin(); // checked here too: this page reads Auth with the service role
  const { show } = await searchParams;
  const showAll = show === "all";
  const threads = await helpThreads({ status: showAll ? undefined : ["open"], limit: 100 });
  if (!showAll) threads.reverse();

  const userIds = [...new Set(threads.map((t) => t.user_id))];
  const saleIds = [...new Set(threads.map((t) => t.sale_id).filter((x): x is string => !!x))];
  const supabase = await createClient();
  const [{ data: profiles }, { data: days }] = await Promise.all([
    supabase.from("profiles").select("id, display_name").in("id", userIds),
    supabase.from("sale_days").select("sale_id, opens_at, closes_at").in("sale_id", saleIds),
  ]);
  const auth = createAdminClient().auth.admin;
  const emails = new Map(
    await Promise.all(userIds.map(async (id) => [id, (await auth.getUserById(id)).data.user?.email ?? null] as const)),
  );
  const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const now = Date.now();
  const saleDay = new Set(
    (days ?? [])
      .filter((d) => now >= Date.parse(d.opens_at) - 3 * 3600_000 && now < Date.parse(d.closes_at))
      .map((d) => d.sale_id),
  );

  return (
    <PageShell className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <PageTitle>Help messages</PageTitle>
          <p className="text-muted-foreground">
            Replies arrive in the person&apos;s app. &ldquo;Sale day&rdquo; means a family may be at the door right now.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={showAll ? "/admin/help" : "/admin/help?show=all"}>{showAll ? "Show waiting" : "Show all"}</a>
        </Button>
      </div>
      {threads.length === 0 && <p>{showAll ? "No messages yet." : "Nobody is waiting for a reply."}</p>}
      <ul className="flex flex-col gap-4">
        {threads.map((t) => (
          <li key={t.id} className="flex flex-col gap-3 rounded-lg border p-4" data-testid="admin-help-thread">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{names.get(t.user_id) ?? "No name given"}</span>
              {emails.get(t.user_id) && (
                <span className="break-all text-muted-foreground">{emails.get(t.user_id)}</span>
              )}
              <Badge variant="secondary">{HELP_TOPIC_LABEL[t.topic]}</Badge>
              {t.sale_id && saleDay.has(t.sale_id) && t.status === "open" && <Badge>Sale day</Badge>}
              <span className="ml-auto text-sm text-muted-foreground">{HELP_STATUS_LABEL[t.status]}</span>
            </div>
            {t.sale_title && <p className="text-muted-foreground">About {t.sale_title}</p>}
            <ol className="flex flex-col gap-2">
              {t.messages.map((m) => (
                <li
                  key={m.id}
                  className={cn("flex flex-col gap-1 rounded-lg p-3", m.from_admin ? "bg-accent" : "bg-muted")}
                >
                  <span className="text-sm text-muted-foreground">
                    {m.from_admin ? "Our team" : "Them"} · {displayDateTime(m.created_at)}
                  </span>
                  <span className="whitespace-pre-wrap">{m.body}</span>
                </li>
              ))}
            </ol>
            {t.status !== "closed" && (
              <div className="flex flex-col gap-2">
                <HelpForm
                  action={replyToHelp.bind(null, t.id)}
                  label="Reply in the app"
                  submit="Send reply"
                  sentText="Sent. They'll get an app notification."
                  rows={3}
                />
                <form action={closeHelp.bind(null, t.id)}>
                  <Button type="submit" variant="ghost" size="sm">
                    Mark sorted
                  </Button>
                </form>
              </div>
            )}
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
