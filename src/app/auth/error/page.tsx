import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageShell, PageTitle } from "@/components/layout/page-shell";

export const metadata: Metadata = { title: "Sign-in problem", robots: { index: false } };

export default async function AuthErrorPage({ searchParams }: PageProps<"/auth/error">) {
  const { reason } = await searchParams;
  return (
    <PageShell className="flex max-w-md flex-col gap-4">
      <PageTitle>That didn&apos;t work</PageTitle>
      <p>
        {reason === "oauth"
          ? "We couldn't connect to Google just now."
          : "That sign-in link has expired or has already been used. Links work once and last an hour."}
      </p>
      <Button asChild className="self-start">
        <Link href="/login">Get a new sign-in link</Link>
      </Button>
    </PageShell>
  );
}
