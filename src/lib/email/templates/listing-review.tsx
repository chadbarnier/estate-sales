import { Button, Text } from "@react-email/components";
import { EmailLayout, button, p } from "./layout";

export type ReviewOutcome = "approve" | "request_changes" | "reject";

export interface ListingReviewEmailProps {
  outcome: ReviewOutcome;
  appName: string;
  firstName: string | null;
  saleTitle: string;
  message: string | null;
  dashboardUrl: string;
  revealHours: number;
}

// Tone: plain and kind; no exclamation marks or urgency, whatever the seller's mode.
export function listingReviewSubject(outcome: ReviewOutcome, saleTitle: string): string {
  switch (outcome) {
    case "approve":
      return `Your sale is approved: ${saleTitle}`;
    case "request_changes":
      return `A small change before your sale goes up: ${saleTitle}`;
    case "reject":
      return `About your sale listing: ${saleTitle}`;
  }
}

export function ListingReviewEmail(props: ListingReviewEmailProps) {
  const { outcome, appName, firstName, saleTitle, message, dashboardUrl, revealHours } = props;
  const greeting = firstName ? `Hi ${firstName},` : "Hello,";

  return (
    <EmailLayout preview={listingReviewSubject(outcome, saleTitle)} appName={appName}>
      <Text style={p}>{greeting}</Text>

      {outcome === "approve" && (
        <>
          <Text style={p}>
            Thank you for listing &ldquo;{saleTitle}&rdquo;. We&apos;ve looked it over and it&apos;s approved, so people
            can now find it.
          </Text>
          <Text style={p}>
            To keep your home safe, the street address stays hidden until {revealHours} hours before the sale opens, and
            then only signed-in members can see it.
          </Text>
        </>
      )}

      {outcome === "request_changes" && (
        <Text style={p}>
          Thank you for listing &ldquo;{saleTitle}&rdquo;. Before it goes up, we&apos;d like to ask for a small change.
          Everything else is saved as it was.
        </Text>
      )}

      {outcome === "reject" && (
        <Text style={p}>
          Thank you for listing &ldquo;{saleTitle}&rdquo;. We&apos;re sorry, but we can&apos;t publish this listing.
        </Text>
      )}

      {message && (
        <Text style={{ ...p, borderLeft: "3px solid #4a1942", paddingLeft: 12, whiteSpace: "pre-wrap" }}>
          {message}
        </Text>
      )}

      <Button href={dashboardUrl} style={button}>
        {outcome === "request_changes" ? "Update your listing" : "Go to your sale"}
      </Button>

      <Text style={{ ...p, marginTop: 24 }}>
        {outcome === "reject"
          ? "If you think we've got this wrong, or you'd like to talk it through, just reply to this email."
          : "If you have any questions, just reply to this email."}
      </Text>
    </EmailLayout>
  );
}
