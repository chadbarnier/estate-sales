import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import { StepForm } from "@/components/forms/step-form";
import { ChoiceField, TextField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/form-actions";
import { inviteHelper, leaveSale, removeHelper, resendInvite } from "@/app/seller/sales/helper-actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getFamilySale } from "@/lib/seller/data";
import { displayDateTime } from "@/lib/time";

const PURPOSES = [
  { value: "help", label: "Help set up the sale", hint: "Photos, naming things, what's not for sale." },
  { value: "review", label: "Look it over", hint: "Check the rooms and say what they'd like kept." },
];

export default async function HelpersPage({ params, searchParams }: PageProps<"/seller/sales/[id]/helpers">) {
  const { id } = await params;
  const { sent, error, purpose } = await searchParams;
  await requireUser(`/seller/sales/${id}/helpers`);
  const { sale, family } = await getFamilySale(id);
  const back = (
    <Link
      href={`/seller/sales/${id}/edit/rooms`}
      className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
    >
      <ChevronLeft aria-hidden className="size-5" /> {sale.title || "Your sale"}
    </Link>
  );

  if (!family.isOwner) {
    return (
      <PageShell className="flex max-w-3xl flex-col gap-6">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight">You&apos;re helping with this sale</h1>
        <p>
          {family.ownerName || "The person who started the sale"} invited you. You can add photos, name things and say
          what isn&apos;t for sale. They send the listing for review.
        </p>
        <form action={leaveSale.bind(null, id)}>
          <Button type="submit" variant="outline">
            Stop helping with this sale
          </Button>
        </form>
      </PageShell>
    );
  }

  const supabase = await createClient();
  const { data: helpers } = await supabase
    .from("sale_helpers")
    .select("invited_email, status, expires_at, accepted_at")
    .eq("sale_id", id)
    .neq("status", "removed")
    .order("created_at");
  const now = Date.now();

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      {back}
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Family helpers</h1>
        <p className="text-muted-foreground">
          Invite family or friends to help with photos and to say what they&apos;d like kept. They sign in with the
          email address you use here. Only you can send the listing for review.
        </p>
      </div>

      {sent && (
        <p role="status" className="rounded-lg bg-accent p-3">
          Invite sent.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-3">
          That invite didn&apos;t send. Please try again.
        </p>
      )}

      {(helpers ?? []).length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {(helpers ?? []).map((h) => {
            const expired = h.status === "invited" && (!h.expires_at || new Date(h.expires_at).getTime() <= now);
            return (
              <li key={h.invited_email} className="flex flex-col gap-2 p-3" data-testid="helper">
                <span className="font-medium break-all">{h.invited_email}</span>
                <span className="text-muted-foreground">
                  {h.status === "active"
                    ? "Helping"
                    : expired
                      ? "Invite expired"
                      : `Invited, link works until ${displayDateTime(h.expires_at!, sale.timezone)}`}
                </span>
                <span className="flex flex-wrap gap-2">
                  {h.status === "invited" && (
                    <form action={resendInvite.bind(null, id, h.invited_email)}>
                      <Button type="submit" variant="outline" size="sm">
                        Send again
                      </Button>
                    </form>
                  )}
                  <form action={removeHelper.bind(null, id, h.invited_email)}>
                    <Button type="submit" variant="ghost" size="sm">
                      Remove<span className="sr-only"> {h.invited_email}</span>
                    </Button>
                  </form>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <StepForm action={inviteHelper.bind(null, id)}>
        <h2 className="text-lg font-semibold">Invite someone</h2>
        <TextField name="email" label="Their email address" type="email" autoComplete="off" maxLength={254} />
        <ChoiceField
          name="purpose"
          label="What would you like them to do?"
          options={PURPOSES}
          saved={purpose === "review" ? "review" : "help"}
        />
        <FormActions primary="Send invite" showSecondary={false} />
      </StepForm>
    </PageShell>
  );
}
