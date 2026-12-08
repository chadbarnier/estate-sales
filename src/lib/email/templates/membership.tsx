import { Button, Text } from "@react-email/components";
import { EmailLayout, button, p } from "./layout";

/**
 * Membership emails (M5). Plain and calm: say what happened, the date and amount, and how to change it.
 * While not registered for GST these are receipts, never tax invoices (decision 61).
 */
export type MembershipEmailKind =
  | "welcome"
  | "trial_ending"
  | "trial_not_available"
  | "renewal_reminder"
  | "payment_received"
  | "payment_failed"
  | "cancelled"
  | "ended"
  | "refund_issued";

export interface MembershipEmailProps {
  kind: MembershipEmailKind;
  appName: string;
  /** e.g. "Yearly" */
  planName: string;
  /** e.g. "A$79 a year" */
  priceText: string;
  /** Formatted date relevant to the email: trial end, renewal, access until, grace until. */
  date: string | null;
  /** Formatted amount for payment, refund and reminder emails. */
  amount: string | null;
  accountUrl: string;
  refundsUrl: string;
  gstRegistered: boolean;
  refundWindowDays: number;
  testMode: boolean;
}

export function membershipSubject(kind: MembershipEmailKind, appName: string): string {
  switch (kind) {
    case "welcome":
      return `Welcome to ${appName} membership`;
    case "trial_ending":
      return "Your free trial ends soon";
    case "trial_not_available":
      return "Your membership has started";
    case "renewal_reminder":
      return "Your membership renews soon";
    case "payment_received":
      return "Receipt for your membership";
    case "payment_failed":
      return "We couldn't take your membership payment";
    case "cancelled":
      return "Your membership is cancelled";
    case "ended":
      return "Your membership has ended";
    case "refund_issued":
      return "Your refund is on its way";
  }
}

export function MembershipEmail(props: MembershipEmailProps) {
  const { kind, appName, planName, priceText, date, amount, accountUrl, refundsUrl } = props;
  const subject = membershipSubject(kind, appName);
  return (
    <EmailLayout
      preview={subject}
      appName={appName}
      footer={`You're getting this email about your ${appName} membership.`}
    >
      {props.testMode && <Text style={{ ...p, fontWeight: 600 }}>Test mode: no real payment was taken.</Text>}
      {kind === "welcome" && (
        <>
          <Text style={p}>Thank you for joining. Member features are on now.</Text>
          {date ? (
            <Text style={p}>
              Your free trial runs until {date}. After that it&apos;s {priceText}, and it renews until you cancel.
              Cancel before then and you won&apos;t be charged. We&apos;ll email you a few days before it ends.
            </Text>
          ) : (
            <Text style={p}>
              Your plan is {planName}, {priceText}. It renews until you cancel.
            </Text>
          )}
        </>
      )}
      {kind === "trial_ending" && (
        <Text style={p}>
          Your free trial ends on {date}. Unless you cancel before then, your first payment of{" "}
          {priceText.replace(/ a (year|month)/, "")} will be taken that day and your {planName.toLowerCase()} membership
          will carry on.
        </Text>
      )}
      {kind === "trial_not_available" && (
        <Text style={p}>
          Thank you for joining. The free trial is one per person and per card, and this card has had one before, so
          your {planName.toLowerCase()} membership started today at {priceText}. If that&apos;s not what you wanted,
          reply to this email and we&apos;ll sort it out.
        </Text>
      )}
      {kind === "renewal_reminder" && (
        <Text style={p}>
          Your yearly membership renews on {date}, and {amount} will be taken from your card. If you&apos;d rather not
          renew, you can turn off renewal in your account before then.
        </Text>
      )}
      {kind === "payment_received" && (
        <Text style={p}>
          We&apos;ve received {amount} for your {planName.toLowerCase()} membership. Thank you.
          {props.gstRegistered ? "" : " This is a receipt, not a tax invoice."}
        </Text>
      )}
      {kind === "payment_failed" && (
        <Text style={p}>
          Your payment of {amount} didn&apos;t go through. You keep member features until {date} while we try again.
          Updating your card fixes it.
        </Text>
      )}
      {kind === "cancelled" && (
        <Text style={p}>
          Your membership is cancelled and you won&apos;t be charged again. You keep member features until {date}. Entry
          times you&apos;ve already booked stay booked. Changed your mind? You can keep your membership from your
          account any time before then.
        </Text>
      )}
      {kind === "ended" && (
        <Text style={p}>
          Your membership has ended, so your account is now a free account. Entry times you&apos;ve already booked stay
          booked. You&apos;re welcome back any time.
        </Text>
      )}
      {kind === "refund_issued" && (
        <Text style={p}>
          We&apos;ve refunded {amount} to the card you paid with. Banks usually take 5 to 10 business days to show it.
        </Text>
      )}

      <Button href={accountUrl} style={button}>
        {kind === "payment_failed" ? "Update your card" : "Your account"}
      </Button>
      {(kind === "payment_received" || kind === "renewal_reminder") && (
        <Text style={{ ...p, marginTop: 24 }}>
          Yearly payments can be refunded in full within {props.refundWindowDays} days. See our refund policy:{" "}
          {refundsUrl}
        </Text>
      )}
    </EmailLayout>
  );
}
