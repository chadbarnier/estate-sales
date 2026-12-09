import { Button, Text } from "@react-email/components";
import { EmailLayout, button, p } from "./layout";
import { displayTime, shortDate, todayIn } from "@/lib/time";

/**
 * Entry queue emails, built from a queued notification's payload. Plain and kind: no urgency, no
 * exclamation marks, and never "strike" or "penalty".
 */
export interface EntryEmailContent {
  subject: string;
  preview: string;
  lines: string[];
  cta: { label: string; path: string } | null;
}

type Payload = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export const ENTRY_EMAIL_TYPES = [
  "booking_confirmed",
  "booking_changed",
  "waitlist_offer",
  "sale_delayed",
  "booking_paused",
  "booking_tentative",
  "booking_cancelled_by_sale",
  "sale_cancelled",
  "nobody_here",
  "nobody_here_admin",
  "help_request",
] as const;

export function entryEmail(type: string, payload: Payload, tz: string): EntryEmailContent | null {
  const sale = str(payload.sale_title) || "the sale";
  // "Sat 12 Dec at 8:30am", in the sale's own timezone.
  const at = (k: string) => {
    const v = str(payload[k]);
    return v ? `${shortDate(todayIn(tz, new Date(v)))} at ${displayTime(v, tz)}` : "";
  };
  const time = (k: string) => (str(payload[k]) ? displayTime(str(payload[k]), tz) : "");
  const ticket = str(payload.booking_id)
    ? { label: "See your ticket", path: `/me/bookings/${str(payload.booking_id)}` }
    : null;
  const party = typeof payload.party_size === "number" ? payload.party_size : null;

  switch (type) {
    case "booking_confirmed":
      return {
        subject: `You're booked: ${sale}, ${at("starts_at")}`,
        preview: `Your code is ${str(payload.code)}.`,
        lines: [
          `You're booked to arrive at ${sale} at ${at("starts_at")}${party ? `, for ${party}` : ""}.`,
          `Your code is ${str(payload.code)}. Show it at the door; a screenshot of this email works too.`,
          "If you can't make it, cancel from your ticket and your place goes to someone on the waitlist.",
        ],
        cta: ticket,
      };
    case "booking_changed":
      return {
        subject: `Your new time: ${sale}, ${at("starts_at")}`,
        preview: `Your code is still ${str(payload.code)}.`,
        lines: [`Your time at ${sale} is now ${at("starts_at")}.`, `Your code is still ${str(payload.code)}.`],
        cta: ticket,
      };
    case "waitlist_offer":
      return {
        subject: `A place came up at ${sale}`,
        preview: `${time("starts_at")}, held for you until ${time("expires_at")}.`,
        lines: [
          `Someone can't make it, so there's a place for you at ${at("starts_at")}${party ? `, for ${party}` : ""}.`,
          `It's held for you until ${time("expires_at")}. If it doesn't suit, tap "Not this time" and you'll keep your place in line.`,
        ],
        cta: { label: "Answer the offer", path: "/me/bookings" },
      };
    case "sale_delayed": {
      const minutes = typeof payload.minutes === "number" ? payload.minutes : null;
      return {
        subject: `${sale} is opening a little late`,
        preview: `Your new time is ${time("new_time")}.`,
        lines: [
          `The family has had to push the start back${minutes ? ` ${minutes} minutes` : ""}. Unfortunately, these things happen. The order of the line will still be honoured, and we're sorry for the wait.`,
          `Your new time is ${time("new_time")}. It may be a little busier than usual when the doors open.`,
          "If you can't make the new time, you can give up your place from your ticket. It won't count against you.",
        ],
        cta: ticket,
      };
    }
    case "booking_paused":
      return {
        subject: "Booking is paused on your account for now",
        preview: "You're still welcome to walk in to any sale.",
        lines: [
          `You've missed a few booked times lately, so booking is paused until ${at("until")}.`,
          "You're still welcome at any sale as a walk-in, after the booked times.",
          "If we've got this wrong, just reply and tell us what happened.",
        ],
        cta: { label: "Keeping your bookings", path: "/me/bookings#keeping" },
      };
    case "booking_tentative":
      return {
        subject: `${sale} has moved: please confirm your place`,
        preview: `Reply by ${at("reply_by")}.`,
        lines: [
          `The family has moved their sale. We've held you a place at ${at("starts_at")}.`,
          `Please keep it or let it go by ${at("reply_by")}. If we don't hear from you, the place goes to someone else.`,
        ],
        cta: ticket && { label: "Keep or let go", path: ticket.path },
      };
    case "booking_cancelled_by_sale":
    case "sale_cancelled":
      return {
        subject: `${sale} won't go ahead`,
        preview: "Your booking has been cancelled.",
        lines: [
          `We're sorry: ${sale} won't go ahead as planned, so your booking has been cancelled.`,
          "Nothing counts against you. There are other sales nearby this weekend.",
        ],
        cta: { label: "Find a sale", path: "/sales" },
      };
    case "nobody_here":
      return {
        subject: `Someone's at the door for ${sale}`,
        preview: "A buyer says nobody has let them in yet.",
        lines: [
          "A buyer with a booking says they're at the door and nobody has let them in yet.",
          "If you're running behind, open door mode on your phone, or tap “Not ready to open?” on Bookings and we'll tell everyone.",
        ],
        cta: str(payload.sale_id)
          ? { label: "Open Bookings", path: `/seller/sales/${str(payload.sale_id)}/entry` }
          : null,
      };
    case "nobody_here_admin":
      return {
        subject: `Check on ${sale}: buyers can't get in`,
        preview: `${String(payload.reports ?? "Several")} buyers say nobody is at the door.`,
        lines: [
          `${String(payload.reports ?? "Several")} buyers with bookings say nobody has let them in at ${sale}.`,
          "Please message the family from Help messages, and call them if they don't reply.",
        ],
        cta: { label: "Open Help messages", path: "/admin/help" },
      };
    case "help_request":
      // To admins (132). The person reads our reply in the app, so there's no email back to them.
      return {
        subject: `${payload.sale_day ? "Sale day: " : ""}Help message from ${str(payload.from) || "someone"}`,
        preview: str(payload.excerpt),
        lines: [
          `${str(payload.from) || "Someone"} sent a message${str(payload.sale_title) ? ` about ${sale}` : ""}:`,
          `“${str(payload.excerpt)}”`,
          "Reply in Help messages; they'll get it as an app notification.",
        ],
        cta: { label: "Open Help messages", path: "/admin/help" },
      };
    default:
      return null;
  }
}

export function EntryEmail({
  content,
  appName,
  siteUrl,
  forSeller,
}: {
  content: EntryEmailContent;
  appName: string;
  siteUrl: string;
  forSeller?: boolean;
}) {
  return (
    <EmailLayout
      preview={content.preview}
      appName={appName}
      footer={forSeller ? undefined : `You're getting this email because you booked a time with ${appName}.`}
    >
      {content.lines.map((l, i) => (
        <Text key={i} style={p}>
          {l}
        </Text>
      ))}
      {content.cta && (
        <Button href={new URL(content.cta.path, siteUrl).toString()} style={button}>
          {content.cta.label}
        </Button>
      )}
    </EmailLayout>
  );
}
