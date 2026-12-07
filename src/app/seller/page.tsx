import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { SaleStatusBadge } from "@/components/seller/status-badge";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSellerProfile } from "@/lib/seller/data";
import { sellerCopy, type SellerMode } from "@/lib/seller/copy";
import { missingFields } from "@/lib/listing/completeness";
import { WIZARD_STEPS } from "@/lib/listing/steps";
import { displayDate, todayIn } from "@/lib/time";
import { createSale } from "./sales/actions";

export default async function SellerDashboard() {
  const user = await requireUser("/seller");
  const profile = await getSellerProfile(user.id);
  if (!profile) redirect("/seller/onboarding");
  const mode = profile.seller_mode as SellerMode;

  const supabase = await createClient();
  const { data: sales } = await supabase
    .from("sales")
    .select("*, sale_days(day_date), sale_photos!sale_photos_sale_id_fkey(count)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  const today = todayIn();

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageTitle>{sellerCopy("dashboardTitle", mode)}</PageTitle>
        <p className="text-muted-foreground">{sellerCopy("dashboardIntro", mode)}</p>
      </div>

      {!profile.onboarding_completed_at && (
        <Card>
          <CardHeader>
            <CardTitle>A few questions left</CardTitle>
            <CardDescription>They help us tailor the help we give you. You can skip any of them.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/seller/onboarding">Continue</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {(sales ?? []).map((sale) => {
        const days = (sale.sale_days ?? []).map((d) => d.day_date).sort();
        const photoCount = sale.sale_photos?.[0]?.count ?? 0;
        const missing = missingFields(
          {
            ...sale,
            days: days.map((day_date) => ({ day_date })),
            hasLocation: Boolean(sale.location),
            photoCount,
          },
          today,
        );
        const doneSteps = new Set(
          WIZARD_STEPS.map((s) => s.slug).filter((slug) => !missing.some((m) => m.step === slug)),
        );
        const resumeStep = missing[0]?.step ?? "review";

        return (
          <Card key={sale.id} data-testid="seller-sale">
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{sale.title || "Untitled sale"}</CardTitle>
                <SaleStatusBadge status={sale.status} />
              </div>
              {days.length > 0 && (
                <CardDescription>
                  {days.map((d) => displayDate(d, { weekday: "short" })).join(" · ")}
                  {sale.suburb ? ` · ${sale.suburb}` : ""}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {sale.review_message && (sale.status === "draft" || sale.status === "rejected") && (
                <div className="rounded-lg border-l-4 border-primary bg-muted p-3">
                  <p className="font-medium">{sale.status === "rejected" ? "From our team" : "A change we'd like"}</p>
                  <p className="whitespace-pre-wrap">{sale.review_message}</p>
                </div>
              )}

              {sale.status === "draft" && (
                <>
                  <ol aria-label="Steps" className="grid gap-1 sm:grid-cols-2">
                    {WIZARD_STEPS.filter((s) => s.slug !== "review").map((s) => (
                      <li key={s.slug} className="flex items-center gap-2">
                        {doneSteps.has(s.slug) ? (
                          <CheckCircle2 aria-hidden className="size-5 text-primary" />
                        ) : (
                          <Circle aria-hidden className="size-5 text-muted-foreground" />
                        )}
                        <span>
                          {s.label}
                          <span className="sr-only">{doneSteps.has(s.slug) ? " (done)" : " (to do)"}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <Button asChild className="self-start">
                    <Link href={`/seller/sales/${sale.id}/edit/${resumeStep}`}>
                      {missing.length === 0 ? "Review and submit" : "Continue setting up"}
                    </Link>
                  </Button>
                </>
              )}

              {sale.status === "in_review" && <p>{sellerCopy("submitted", mode)}</p>}

              {(sale.status === "scheduled" || sale.status === "live") && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <Link href={`/seller/sales/${sale.id}/edit/basics`}>Edit listing</Link>
                  </Button>
                  {sale.slug && (
                    <Button asChild variant="outline">
                      <Link href={`/sales/${sale.slug}`}>See your public page</Link>
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      <form action={createSale}>
        <Button type="submit" variant={sales && sales.length > 0 ? "outline" : "default"} size="lg">
          {sellerCopy(sales && sales.length > 0 ? "startAnotherSale" : "startSale", mode)}
        </Button>
      </form>
    </PageShell>
  );
}
