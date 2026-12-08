import "server-only";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

export interface SendEmailInput {
  userId: string;
  to: string;
  type: string; // notification type, e.g. "listing_approved"
  subject: string;
  react: React.ReactElement;
  payload?: Record<string, Json>;
}

export type SendEmailResult = { status: "sent" | "logged" | "failed"; error?: string };

/** Render and send one email (or log it with no RESEND_API_KEY). Never throws. */
export async function deliverEmail(input: {
  to: string;
  subject: string;
  react: React.ReactElement;
}): Promise<SendEmailResult> {
  let result: SendEmailResult;
  try {
    const [html, text] = await Promise.all([render(input.react), render(input.react, { plainText: true })]);
    const key = process.env.RESEND_API_KEY;
    if (key) {
      const from = process.env.EMAIL_FROM;
      if (!from) throw new Error("EMAIL_FROM is not set");
      const { error } = await new Resend(key).emails.send({
        from,
        to: input.to,
        subject: input.subject,
        html,
        text,
        replyTo: process.env.EMAIL_REPLY_TO || undefined,
      });
      result = error ? { status: "failed", error: error.message } : { status: "sent" };
    } else {
      console.info(`[email:logged] to=${input.to} subject="${input.subject}"\n${text}`);
      result = { status: "logged" };
    }
  } catch (e) {
    result = { status: "failed", error: e instanceof Error ? e.message : String(e) };
  }

  return result;
}

/**
 * Sends a transactional email and records it in `notifications`.
 * With no RESEND_API_KEY (local dev, tests) the email is logged instead of sent.
 * Never throws: callers decide what to tell the admin if it fails.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const result = await deliverEmail(input);

  const { error: logError } = await createAdminClient()
    .from("notifications")
    .insert({
      user_id: input.userId,
      type: input.type,
      channel: "email",
      status: result.status,
      sent_at: result.status === "failed" ? null : new Date().toISOString(),
      // Store the subject, not the address or body: the user's email lives in auth only.
      payload: { subject: input.subject, ...(input.payload ?? {}), ...(result.error ? { error: result.error } : {}) },
    });
  if (logError) console.error("Could not record notification", logError);

  return result;
}
