import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageShell, PageTitle } from "@/components/layout/page-shell";

export default function NotFound() {
  return (
    <PageShell className="flex max-w-prose flex-col gap-3">
      <PageTitle>Page not found</PageTitle>
      <p>We couldn&apos;t find that page. It may have moved, or the sale may have finished.</p>
      <Button asChild className="self-start">
        <Link href="/">Go to the home page</Link>
      </Button>
    </PageShell>
  );
}
