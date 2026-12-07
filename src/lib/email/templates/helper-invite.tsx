import { Button, Text } from "@react-email/components";
import { EmailLayout, button, p } from "./layout";

export interface HelperInviteEmailProps {
  appName: string;
  inviterName: string;
  saleTitle: string;
  inviteUrl: string;
  expiresDays: number;
  /** "review": the owner asks family to check what's marked not for sale. */
  purpose: "help" | "review";
}

// Tone: plain and kind; no exclamation marks or urgency. Often sent within a family after a death.
export function helperInviteSubject(inviterName: string, saleTitle: string): string {
  return `${inviterName} would like your help with ${saleTitle}`;
}

export function HelperInviteEmail(props: HelperInviteEmailProps) {
  const { appName, inviterName, saleTitle, inviteUrl, expiresDays, purpose } = props;
  return (
    <EmailLayout preview={helperInviteSubject(inviterName, saleTitle)} appName={appName}>
      <Text style={p}>Hello,</Text>
      <Text style={p}>
        {inviterName} is setting up &ldquo;{saleTitle}&rdquo; on {appName} and would like your help.
      </Text>
      <Text style={p}>
        {purpose === "review"
          ? "They'd like you to look over the rooms and say if there's anything you'd like kept, before the sale is listed."
          : "You'll be able to add photos of the rooms, name things and say what isn't for sale."}
      </Text>
      <Button href={inviteUrl} style={button}>
        Open the sale
      </Button>
      <Text style={p}>
        Please sign in with this email address. The link works for {expiresDays} days. If you weren&apos;t expecting
        this, you can ignore it.
      </Text>
    </EmailLayout>
  );
}
