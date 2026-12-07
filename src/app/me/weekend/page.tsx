import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { SaleCard } from "@/components/discovery/sale-card";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { coverImages } from "@/lib/discovery/queries";
import { groupByDay, saleDays } from "@/lib/discovery/format";
import { displayDate } from "@/lib/time";

export const metadata: Metadata = { title: "My weekend", robots: { index: false } };

export default async function MyWeekendPage() {
  const user = await requireUser("/me/weekend");
  const supabase = await createClient();
  const [{ data: savedRows }, { data: tier }, { data: limitSetting }] = await Promise.all([
    supabase.from("saved_sales").select("sale_id").eq("user_id", user.id),
    supabase.rpc("member_tier"),
    supabase.from("app_settings").select("value").eq("key", "saved_sales_free_limit").maybeSingle(),
  ]);
  const ids = (savedRows ?? []).map((r) => r.sale_id);
  const { data: rows } = ids.length
    ? await supabase.from("public_sales").select("*").in("id", ids).neq("phase", "ended")
    : { data: [] };
  const sales = rows ?? [];
  const images = await coverImages(sales, true);
  const groups = groupByDay(sales, (s) => saleDays(s).map((d) => d.date));
  const limit = typeof limitSetting?.value === "number" ? limitSetting.value : 10;

  return (
    <PageShell className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageTitle>My weekend</PageTitle>
        <p className="text-muted-foreground">
          Sales you&apos;ve saved, by day.
          {tier !== "paid" && ` You can save up to ${limit} upcoming sales on a free membership.`}
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
          <p>Tap the heart on a sale to save it here.</p>
          <Button asChild>
            <Link href="/sales?when=weekend">See this weekend&apos;s sales</Link>
          </Button>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.date} aria-labelledby={`day-${g.date}`} className="flex flex-col gap-3">
            <h2 id={`day-${g.date}`} className="text-xl font-semibold">
              {displayDate(g.date)}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((s) => (
                <li key={s.id}>
                  <SaleCard sale={s} imageUrl={images.get(s.id!) ?? null} distanceKm={null} saved signedIn />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </PageShell>
  );
}
