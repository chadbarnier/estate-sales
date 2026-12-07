import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/layout/page-shell";

export const metadata: Metadata = { title: "You're offline" };

export default function OfflinePage() {
  return (
    <PageShell className="flex max-w-prose flex-col gap-3">
      <PageTitle>You&apos;re offline</PageTitle>
      <p>We can&apos;t reach the internet right now. Pages you&apos;ve opened recently may still work.</p>
    </PageShell>
  );
}
