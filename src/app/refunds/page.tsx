import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { getSettings } from "@/lib/settings";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = {
  title: "Refunds and cancelling",
  description: "How cancelling and refunds work for paid memberships.",
};

/**
 * Part 1 of docs/legal/refund-policy.md (draft, decision 62). Its numbers come from app_settings.
 * Needs legal review before launch (spec launch checklist).
 */
export default async function RefundsPage() {
  const settings = await getSettings();
  const b = settings.billing;
  const { name } = siteConfig();
  const support = settings.supportContact;

  return (
    <PageShell className="flex max-w-2xl flex-col gap-6 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
      <PageTitle>Refunds and cancelling your membership</PageTitle>
      <p>
        We want membership to be easy to start and just as easy to stop. This page explains how cancelling and refunds
        work. Nothing here takes away your rights under the Australian Consumer Law.
      </p>

      <Section title="Who this applies to">
        <p>
          This policy covers paid memberships of {name}. Buying from an estate sale is a separate arrangement between
          you and the family running it: we don&apos;t take payment for anything sold at a sale, so we can&apos;t refund
          those purchases. Listing a sale is free, so sellers have nothing to refund.
        </p>
      </Section>

      {b.trialDays > 0 && (
        <Section title="Free trial">
          <ul>
            <li>
              Your membership starts with a {b.trialDays}-day free trial. We ask for a card, but you won&apos;t be
              charged until the trial ends.
            </li>
            <li>
              We&apos;ll email you {b.trialReminderDays} days before the trial ends, with the date and amount of your
              first payment.
            </li>
            <li>Cancel any time during the trial and you won&apos;t be charged at all.</li>
          </ul>
        </Section>
      )}

      <Section title="Founding members">
        <p>
          If you joined during our founding period, you have paid features for free until that period ends. You
          won&apos;t be charged automatically when it ends. You&apos;ll only pay if you choose a plan.
        </p>
      </Section>

      <Section title="Cancelling">
        <ul>
          <li>
            Go to{" "}
            <Link href="/me" className="underline underline-offset-4">
              Your account
            </Link>
            , then Manage membership, then Cancel membership. That&apos;s it. You can also ask us by email or phone and
            we&apos;ll do it for you.
          </li>
          <li>
            When you cancel, you keep your paid features until the end of the period you&apos;ve already paid for. You
            won&apos;t be charged again.
          </li>
          <li>Entry times you&apos;ve already booked stay booked, even after your membership ends.</li>
        </ul>
      </Section>

      <Section title="Refunds if you change your mind">
        <ul>
          <li>
            <strong>Annual plan:</strong> if you change your mind within {b.annualRefundWindowDays} days of being
            charged (your first annual payment or a yearly renewal), ask us and we&apos;ll refund that payment in full.
            No questions asked.
          </li>
          <li>
            <strong>Monthly plan:</strong> we don&apos;t refund part-months. When you cancel, you keep access until the
            end of the month you&apos;ve paid for.
          </li>
          <li>
            After the {b.annualRefundWindowDays} days, annual payments aren&apos;t refunded if you simply change your
            mind, but you keep access until the end of your year.
          </li>
        </ul>
      </Section>

      <Section title="Changing plan">
        <ul>
          <li>
            <strong>Monthly to yearly:</strong> you can switch any time in Manage membership. We take off the unused
            part of your current month and you pay the rest of the yearly price that day. Your year starts from the day
            you switch. The {b.annualRefundWindowDays}-day refund applies to that payment.
          </li>
          <li>
            <strong>Yearly to monthly:</strong> you can&apos;t switch part-way through a year. Turn off renewal in
            Manage membership and join monthly when your year ends, or, within {b.annualRefundWindowDays} days of a
            yearly payment, ask for it to be refunded.
          </li>
        </ul>
      </Section>

      <Section title="Reminders before renewals">
        <ul>
          <li>
            <strong>Annual plan:</strong> we&apos;ll email you {b.renewalReminderDays} days before your membership
            renews, with the date and the amount.
          </li>
          <li>
            <strong>Price changes:</strong> if our prices change, we&apos;ll email you at least{" "}
            {b.priceChangeNoticeDays} days before the new price applies to you. The new price starts from your next
            renewal after that, and you can cancel before then.
          </li>
        </ul>
      </Section>

      <Section title="When something goes wrong on our side">
        <p>
          Under the Australian Consumer Law, our service must be provided with due care and skill, be fit for its
          purpose and match its description. If it doesn&apos;t:
        </p>
        <ul>
          <li>
            <strong>Charged by mistake</strong> (for example twice, or after you cancelled): we&apos;ll refund the wrong
            charge in full.
          </li>
          <li>
            <strong>A major problem</strong> (the service doesn&apos;t work, or isn&apos;t what we said it was, in a way
            you wouldn&apos;t have accepted had you known): you can cancel and get a refund for the unused part of your
            membership, or compensation for the drop in its value.
          </li>
          <li>
            <strong>A smaller problem:</strong> we&apos;ll fix it within a reasonable time. If we can&apos;t or
            don&apos;t, you can cancel and get a refund for the unused part.
          </li>
        </ul>
        <p>You may also be entitled to compensation for other reasonably foreseeable loss caused by a failure.</p>
      </Section>

      <Section title="If a member has died, or times are hard">
        <p>
          If you&apos;re looking after the affairs of a member who has died, contact us and we&apos;ll cancel their
          membership and refund the unused part of any annual payment. We don&apos;t need paperwork for this. If
          you&apos;re facing hardship, talk to us. We&apos;ll look at refunds case by case.
        </p>
      </Section>

      <Section title="Promotional free months">
        <p>
          Free months from a promotional code have no cash value and can&apos;t be refunded or exchanged. If you&apos;re
          refunded, it&apos;s for the amount you actually paid.
        </p>
      </Section>

      <Section title="How to ask for a refund" id="ask">
        <ul>
          <li>
            {support.email || support.phone ? (
              <>
                {support.email && (
                  <>
                    Email{" "}
                    <a href={`mailto:${support.email}`} className="underline underline-offset-4">
                      {support.email}
                    </a>
                  </>
                )}
                {support.email && support.phone ? " or call " : support.phone ? "Call " : ""}
                {support.phone && <a href={`tel:${support.phone.replace(/\s/g, "")}`}>{support.phone}</a>}
                {support.hours ? ` (${support.hours})` : ""}.
              </>
            ) : (
              "Contact us"
            )}{" "}
            Tell us the email address on your account.
          </li>
          <li>We&apos;ll reply within 2 business days.</li>
          <li>
            Approved refunds go back to the card you paid with. Banks usually take 5 to 10 business days to show them.
          </li>
        </ul>
      </Section>

      <Section title="If you're not happy with our answer">
        <p>
          Please tell us first so we can try to put it right. You can also contact your state or territory consumer
          protection agency (for example NSW Fair Trading) or the ACCC.
        </p>
      </Section>

      <p className="text-sm text-muted-foreground">
        {b.gstRegistered
          ? "Prices are shown including GST. Receipts are tax invoices."
          : "While we're not registered for GST, prices are shown without GST and receipts aren't tax invoices."}
      </p>
    </PageShell>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2" id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
