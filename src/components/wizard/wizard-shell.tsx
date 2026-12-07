import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import { SaleStatusBadge } from "@/components/seller/status-badge";
import { WIZARD_STEPS, previousStep, stepIndex, type StepSlug } from "@/lib/listing/steps";
import { isEditable } from "@/lib/seller/data";
import { withdrawSale } from "@/app/seller/sales/actions";
import { cn } from "@/lib/utils";

interface WizardShellProps {
  saleId: string;
  title: string | null;
  status: string;
  step: StepSlug;
  /** Helpers can edit but not withdraw, submit or invite. */
  isOwner?: boolean;
  children: React.ReactNode;
}

export function WizardShell({ saleId, title, status, step, isOwner = true, children }: WizardShellProps) {
  const index = stepIndex(step);
  const label = WIZARD_STEPS[index]!.label;
  const prev = previousStep(step);
  const editable = isEditable(status);

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={prev ? `/seller/sales/${saleId}/edit/${prev}` : "/seller"}
          className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-5" /> {prev ? "Back" : "Your sale"}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{title || "New sale"}</span>
          <SaleStatusBadge status={status} />
          <Link
            href={`/seller/sales/${saleId}/helpers`}
            className="ml-auto inline-flex min-h-11 items-center px-1 text-primary underline underline-offset-4"
          >
            {isOwner ? "Family helpers" : "Helping"}
          </Link>
        </div>
        <p className="text-muted-foreground">
          Step {index + 1} of {WIZARD_STEPS.length}
        </p>
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Listing progress"
          aria-valuemin={1}
          aria-valuemax={WIZARD_STEPS.length}
          aria-valuenow={index + 1}
        >
          <div className="h-full bg-primary" style={{ width: `${((index + 1) / WIZARD_STEPS.length) * 100}%` }} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
      </div>

      <nav aria-label="Listing steps" className="hidden md:block">
        <ol className="flex flex-wrap gap-1">
          {WIZARD_STEPS.map((s, i) => (
            <li key={s.slug}>
              <Link
                href={`/seller/sales/${saleId}/edit/${s.slug}`}
                aria-current={s.slug === step ? "step" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-accent",
                  s.slug === step ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground",
                )}
              >
                {i + 1}. {s.label}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      {status === "in_review" && (
        <div role="status" className="flex flex-col gap-3 rounded-lg border bg-muted p-4">
          <p>
            We&apos;re reviewing this listing, usually within a day. It&apos;s locked while we look at it.
            {isOwner
              ? " If you need to change something, you can take it back, make the change and send it again."
              : " The person who started the sale can take it back if something needs changing."}
          </p>
          {isOwner && (
            <form action={withdrawSale.bind(null, saleId)}>
              <Button type="submit" variant="outline">
                Take it back to make changes
              </Button>
            </form>
          )}
        </div>
      )}
      {!editable && status !== "in_review" && (
        <p role="status" className="rounded-lg border bg-muted p-4">
          This sale can&apos;t be changed any more.
        </p>
      )}

      {children}
    </PageShell>
  );
}
