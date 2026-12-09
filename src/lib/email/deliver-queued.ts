import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteConfig } from "@/lib/site";
import { deliverEmail } from "./send";
import { EntryEmail, entryEmail } from "./templates/entry";

const BATCH = 50;
const SELLER_TYPES = new Set(["nobody_here", "nobody_here_admin", "help_request"]);

/**
 * Sends queued email notifications (the database queues them; pg_cron calls the app every minute).
 * Each row is claimed by moving it out of `queued` first, so two runs never send the same email.
 * Push waits for Milestone 7; in-app rows are read in the app.
 */
export async function deliverQueuedEmails(): Promise<{ sent: number; failed: number; skipped: number }> {
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("notifications")
    .select("id, user_id, type, payload")
    .eq("channel", "email")
    .eq("status", "queued")
    .order("created_at")
    .limit(BATCH);
  const site = siteConfig();
  const tzCache = new Map<string, string>();
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of rows ?? []) {
    // Claim the row: only one run gets it.
    const { data: claimed } = await admin
      .from("notifications")
      .update({ status: "sending" })
      .eq("id", row.id)
      .eq("status", "queued")
      .select("id");
    if (!claimed?.length) continue;

    const payload = (row.payload ?? {}) as Record<string, unknown>;
    const saleId = typeof payload.sale_id === "string" ? payload.sale_id : null;
    let tz = saleId ? tzCache.get(saleId) : undefined;
    if (saleId && !tz) {
      const { data } = await admin.from("sales").select("timezone").eq("id", saleId).maybeSingle();
      tz = data?.timezone ?? "Australia/Sydney";
      tzCache.set(saleId, tz);
    }
    const content = entryEmail(row.type, payload, tz ?? "Australia/Sydney");
    const { data: user } = await admin.auth.admin.getUserById(row.user_id);
    const to = user?.user?.email;
    if (!content || !to) {
      await admin
        .from("notifications")
        .update({ status: "failed", payload: { ...payload, error: "no template or address" } })
        .eq("id", row.id);
      skipped += 1;
      continue;
    }
    const result = await deliverEmail({
      to,
      subject: content.subject,
      react: EntryEmail({ content, appName: site.name, siteUrl: site.url, forSeller: SELLER_TYPES.has(row.type) }),
    });
    await admin
      .from("notifications")
      .update({
        status: result.status,
        sent_at: result.status === "failed" ? null : new Date().toISOString(),
        payload: { ...payload, subject: content.subject, ...(result.error ? { error: result.error } : {}) },
      })
      .eq("id", row.id);
    if (result.status === "failed") failed += 1;
    else sent += 1;
  }
  return { sent, failed, skipped };
}
