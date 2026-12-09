import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { displayDate, displayDateTime, todayIn } from "@/lib/time";
import { completeCareTask } from "../actions";
import { HelpForm } from "@/components/help/help-form";
import { messageFromCareTask } from "@/app/help/actions";

const TYPE_LABELS: Record<string, string> = {
  condolence_card: "Condolence card",
  thank_you_gift: "Thank-you gift",
  concierge_call: "Set-up help",
};

type Address = { line1?: string; line2?: string; suburb?: string; state?: string; postcode?: string };

export default async function CareTasks({ searchParams }: PageProps<"/admin/care">) {
  await requireAdmin(); // checked here too: this page reads Auth with the service role
  const { show } = await searchParams;
  const showDone = show === "done";
  const supabase = await createClient();
  const { data: tasks } = await supabase
    .from("care_tasks")
    .select("*")
    .eq("status", showDone ? "done" : "todo")
    .order(showDone ? "done_at" : "due_date", { ascending: !showDone })
    .limit(100);

  // Names and card details come from the sellers' private profiles (admins can read them).
  const sellerIds = [...new Set((tasks ?? []).map((t) => t.seller_id))];
  const [{ data: sellers }, { data: profiles }] = await Promise.all([
    supabase.from("seller_profiles").select("*").in("user_id", sellerIds),
    supabase.from("profiles").select("id, display_name, mobile").in("id", sellerIds),
  ]);
  // Email lives in Auth, which only the service role can read; admins only (checked above).
  const auth = createAdminClient().auth.admin;
  const emails = new Map(
    await Promise.all(
      sellerIds.map(async (id) => [id, (await auth.getUserById(id)).data.user?.email ?? null] as const),
    ),
  );
  const seller = new Map((sellers ?? []).map((s) => [s.user_id, s]));
  const person = new Map((profiles ?? []).map((p) => [p.id, p]));
  const today = todayIn();

  return (
    <PageShell className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <PageTitle>Care tasks</PageTitle>
          <p className="text-muted-foreground">
            Cards are handwritten and posted within 3 business days, with no offers.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={showDone ? "/admin/care" : "/admin/care?show=done"}>{showDone ? "Show to do" : "Show done"}</a>
        </Button>
      </div>
      {!tasks?.length && <p>{showDone ? "Nothing done yet." : "Nothing to do."}</p>}
      <ul className="flex flex-col gap-4">
        {tasks?.map((t) => {
          const s = seller.get(t.seller_id);
          const p = person.get(t.seller_id);
          const addr = (s?.card_postal_address ?? {}) as Address;
          const overdue = t.status === "todo" && t.due_date && t.due_date < today;
          return (
            <li key={t.id} className="flex flex-col gap-3 rounded-lg border p-4" data-testid="care-task">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{TYPE_LABELS[t.type]}</span>
                {t.due_date && (
                  <span className="text-muted-foreground">due {displayDate(t.due_date, { weekday: "short" })}</span>
                )}
                {overdue && <Badge variant="secondary">Overdue</Badge>}
              </div>
              <dl className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                <dt className="text-muted-foreground">Seller</dt>
                <dd className="flex flex-col">
                  <span>{p?.display_name ?? "No name given"}</span>
                  {emails.get(t.seller_id) && <span className="break-all">{emails.get(t.seller_id)}</span>}
                  {p?.mobile && <span>{p.mobile}</span>}
                </dd>
                {t.type === "condolence_card" && (
                  <>
                    <dt className="text-muted-foreground">Address to</dt>
                    <dd>{s?.card_recipient_name ?? "—"}</dd>
                    <dt className="text-muted-foreground">Post to</dt>
                    <dd>
                      {[addr.line1, addr.line2, [addr.suburb, addr.state, addr.postcode].filter(Boolean).join(" ")]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </dd>
                    {s?.loved_one_first_name && (
                      <>
                        <dt className="text-muted-foreground">Loved one</dt>
                        <dd>{s.loved_one_first_name}</dd>
                      </>
                    )}
                  </>
                )}
                {t.type === "concierge_call" && s?.concierge_preferred_time && (
                  <>
                    <dt className="text-muted-foreground">Asked earlier</dt>
                    <dd>{s.concierge_preferred_time}</dd>
                  </>
                )}
                {t.notes && (
                  <>
                    <dt className="text-muted-foreground">Notes</dt>
                    <dd className="whitespace-pre-wrap">{t.notes}</dd>
                  </>
                )}
                {t.status === "done" && (
                  <>
                    <dt className="text-muted-foreground">Done</dt>
                    <dd>
                      {t.done_at && displayDateTime(t.done_at)}
                      {t.cost_cents != null && ` · A$${(t.cost_cents / 100).toFixed(2)}`}
                    </dd>
                  </>
                )}
              </dl>
              {t.status === "todo" && t.type === "concierge_call" && (
                <HelpForm
                  action={messageFromCareTask.bind(null, t.id)}
                  label="Message them in the app"
                  submit="Send message"
                  sentText="Sent. It's in their help messages."
                  rows={3}
                />
              )}
              {t.status === "todo" && t.type !== "concierge_call" && (
                <form
                  action={completeCareTask.bind(null, t.id)}
                  className="flex flex-col gap-2 sm:flex-row sm:items-end"
                >
                  <label className="flex flex-col gap-1">
                    <span>Cost (A$)</span>
                    <Input name="cost" inputMode="decimal" className="sm:w-32" />
                  </label>
                  <label className="flex flex-1 flex-col gap-1">
                    <span>Note</span>
                    <Input name="notes" placeholder="Who signed it, anything to remember" />
                  </label>
                  <Button type="submit">Mark done</Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </PageShell>
  );
}
