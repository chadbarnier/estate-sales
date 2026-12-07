import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/layout/page-shell";

export const metadata: Metadata = { title: "Browse sales" };

export default function SalesPage() {
  // Map, list, filters and search arrive in Milestone 3.
  return (
    <PageShell className="flex flex-col gap-3">
      <PageTitle>Browse sales</PageTitle>
      <p className="text-muted-foreground">Sales will appear here soon. Check back closer to the weekend.</p>
    </PageShell>
  );
}
