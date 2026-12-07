import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { AcceptInvite } from "./accept-invite";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invitation", robots: { index: false } };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(token)) notFound();
  const supabase = await createClient();
  const [{ data: invite }, user] = await Promise.all([
    supabase.rpc("helper_invite_preview", { p_token: token }).maybeSingle(),
    getCurrentUser(),
  ]);

  if (!invite || invite.status === "removed") {
    return (
      <PageShell className="flex max-w-xl flex-col gap-4">
        <PageTitle>This invite is no longer valid</PageTitle>
        <p>Please ask the person who sent it for a new one.</p>
      </PageShell>
    );
  }

  const next = `/invite/${token}`;
  return (
    <PageShell className="flex max-w-xl flex-col gap-4">
      <PageTitle>Help with {invite.sale_title || "a family sale"}</PageTitle>
      <p>
        {invite.inviter_name} would like your help setting up this sale: adding photos of the rooms, naming things and
        saying what isn&apos;t for sale.
      </p>
      {invite.expired && invite.status === "invited" ? (
        <p className="rounded-lg bg-muted p-4">This invite has expired. Please ask for a new one.</p>
      ) : user ? (
        <AcceptInvite token={token} maskedEmail={invite.masked_email} />
      ) : (
        <>
          <p>
            The invite was sent to <strong>{invite.masked_email}</strong>. Please sign in, or create an account, with
            that address.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild>
              <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link>
            </Button>
          </div>
        </>
      )}
    </PageShell>
  );
}
