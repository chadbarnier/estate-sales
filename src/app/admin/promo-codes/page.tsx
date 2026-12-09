import { PromoForm } from "@/components/admin/promo-form";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { PendingButton } from "@/components/membership/pending-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { displayDate, todayIn } from "@/lib/time";
import { setPromoActive } from "./actions";

const KIND: Record<string, string> = { partner: "Partner", sale: "From a sale's signage", goodwill: "Goodwill" };

/** Wireframe 11. None are needed at launch: the founding period gives everyone member features. */
export default async function PromoCodesPage() {
  const settings = await getSettings();
  const { data: codes } = await (
    await createClient()
  )
    .from("promo_codes")
    .select("id, code, kind, free_months, expires_on, max_uses, uses, active, note, referral_partners(name)")
    .order("created_at", { ascending: false });
  const today = todayIn(settings.launchTimezone);
  const inThreeMonths = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <PageTitle>Promo codes</PageTitle>
      <ul className="flex flex-col gap-3" data-testid="promo-list">
        {(codes ?? []).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
            <div>
              <p className="font-mono font-semibold">{c.code}</p>
              <p>
                {c.free_months} {c.free_months === 1 ? "month" : "months"} free
              </p>
              <p className="text-sm text-muted-foreground">
                {c.referral_partners?.name ? `Partner: ${c.referral_partners.name}` : KIND[c.kind]} · {c.uses}
                {c.max_uses ? ` of ${c.max_uses}` : ""} used · {c.expires_on < today ? "ended" : "ends"}{" "}
                {displayDate(c.expires_on, { weekday: "short", year: true })}
                {c.note ? ` · ${c.note}` : ""}
              </p>
            </div>
            <form action={setPromoActive}>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="active" value={c.active ? "0" : "1"} />
              <PendingButton variant="outline" size="sm">
                {c.active ? "Pause" : "Resume"}
              </PendingButton>
            </form>
          </li>
        ))}
        {!codes?.length && <li className="text-muted-foreground">No codes yet.</li>}
      </ul>
      <Card>
        <CardHeader>
          <CardTitle>New code</CardTitle>
        </CardHeader>
        <CardContent>
          <PromoForm defaultEnds={inThreeMonths} />
        </CardContent>
      </Card>
    </PageShell>
  );
}
