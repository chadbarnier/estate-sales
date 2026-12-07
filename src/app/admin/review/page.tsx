import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { displayDate, displayDateTime } from "@/lib/time";

const TARGET_HOURS = 24;

const DONE: Record<string, string> = {
  approve: "Approved.",
  request_changes: "Changes requested.",
  reject: "Rejected.",
};
const EMAIL: Record<string, string> = {
  sent: "The seller has been emailed.",
  logged: "Email logged (no email provider configured).",
  failed: "The email to the seller didn't send. Please contact them directly.",
};

export default async function ReviewQueue({ searchParams }: PageProps<"/admin/review">) {
  const { done, email } = await searchParams;
  const supabase = await createClient();
  const { data: sales } = await supabase
    .from("sales")
    .select("id, title, suburb, submitted_at, sale_days(day_date)")
    .eq("status", "in_review")
    .order("submitted_at", { ascending: true });

  return (
    <PageShell className="flex flex-col gap-6">
      <div>
        <PageTitle>Review queue</PageTitle>
        <p className="text-muted-foreground">Oldest first. Target: reviewed within {TARGET_HOURS} hours.</p>
      </div>
      {typeof done === "string" && DONE[done] && (
        <p role="status" className="rounded-lg bg-accent p-4 text-accent-foreground">
          {DONE[done]} {typeof email === "string" ? EMAIL[email] : ""}
        </p>
      )}
      {!sales?.length && <p>Nothing waiting.</p>}
      <ul className="flex flex-col gap-3">
        {sales?.map((s) => {
          const ageHours = s.submitted_at ? (Date.now() - Date.parse(s.submitted_at)) / 3_600_000 : 0;
          const firstDay = s.sale_days.map((d) => d.day_date).sort()[0];
          return (
            <li key={s.id}>
              <Link
                href={`/admin/review/${s.id}`}
                className="flex flex-col gap-1 rounded-lg border p-4 hover:bg-accent sm:flex-row sm:items-center sm:justify-between"
                data-testid="review-item"
              >
                <span className="font-medium">{s.title}</span>
                <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {s.suburb}
                  {firstDay && ` · sale ${displayDate(firstDay, { weekday: "short" })}`}
                  {s.submitted_at && ` · sent ${displayDateTime(s.submitted_at)}`}
                  {ageHours > TARGET_HOURS && <Badge variant="secondary">Over {TARGET_HOURS}h</Badge>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </PageShell>
  );
}
