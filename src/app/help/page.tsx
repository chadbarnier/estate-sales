import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { HelpForm } from "@/components/help/help-form";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { helpThreads } from "@/lib/help/queries";
import { HELP_STATUS_LABEL, helpTopic } from "@/lib/help/format";
import { createClient } from "@/lib/supabase/server";
import { displayDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { askForHelp, closeHelp, replyToHelp } from "./actions";

export const metadata: Metadata = { title: "Ask for help", robots: { index: false } };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** Help in the app, not by phone (decision 132). */
export default async function HelpPage({ searchParams }: PageProps<"/help">) {
  const user = await requireUser("/help");
  const { sale, topic } = await searchParams;
  const saleId = typeof sale === "string" && UUID.test(sale) ? sale : null;
  const supabase = await createClient();
  const [threads, saleRow] = await Promise.all([
    helpThreads({ userId: user.id }),
    saleId
      ? supabase
          .from("public_sales")
          .select("title")
          .eq("id", saleId)
          .maybeSingle()
          .then(
            async (r) => r.data ?? (await supabase.from("sales").select("title").eq("id", saleId).maybeSingle()).data,
          )
      : null,
  ]);

  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageTitle>Ask for help</PageTitle>
        <p>
          Tell us what&apos;s happening and a person from our team will reply here. We&apos;ll let you know on your
          phone when we do.
        </p>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-label="New message">
        {saleRow?.title && (
          <p className="text-muted-foreground">
            About <span className="font-medium text-foreground">{saleRow.title}</span>
          </p>
        )}
        <HelpForm
          action={askForHelp}
          label="What's happening?"
          submit="Send to our team"
          sentText="We've got your message. We'll reply here, and let you know on your phone."
          hidden={{ topic: helpTopic(topic), ...(saleId ? { sale_id: saleId } : {}) }}
        />
      </section>

      {threads.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="your-messages">
          <h2 id="your-messages" className="text-xl">
            Your messages
          </h2>
          <ul className="flex flex-col gap-4">
            {threads.map((t) => (
              <li key={t.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4" data-testid="help-thread">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{t.sale_title ?? "Your message"}</span>
                  <span className={cn("status-pill", t.status === "answered" ? "status-ok" : "status-gone")}>
                    {HELP_STATUS_LABEL[t.status]}
                  </span>
                </div>
                <ol className="flex flex-col gap-2">
                  {t.messages.map((m) => (
                    <li
                      key={m.id}
                      className={cn("flex flex-col gap-1 rounded-lg p-3", m.from_admin ? "bg-accent" : "bg-muted")}
                    >
                      <span className="text-sm text-muted-foreground">
                        {m.from_admin ? "Our team" : "You"} · {displayDateTime(m.created_at)}
                      </span>
                      <span className="whitespace-pre-wrap">{m.body}</span>
                    </li>
                  ))}
                </ol>
                {t.status !== "closed" && (
                  <>
                    <HelpForm
                      action={replyToHelp.bind(null, t.id)}
                      label="Reply"
                      submit="Send reply"
                      sentText="Sent. We'll reply here."
                      rows={2}
                    />
                    <form action={closeHelp.bind(null, t.id)}>
                      <Button type="submit" variant="ghost" size="sm">
                        This is sorted
                      </Button>
                    </form>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
