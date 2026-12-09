import "server-only";
import { createClient } from "@/lib/supabase/server";
import { helpTopic, type HelpThread } from "./format";

/** Help conversations the caller can read: their own, or every one for admins (RLS decides). */
export async function helpThreads(opts: { userId?: string; status?: HelpThread["status"][]; limit?: number } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("help_requests")
    .select(
      "id, user_id, sale_id, topic, status, started_by_admin, created_at, last_message_at, sales(title), help_messages(id, from_admin, body, created_at)",
    )
    .order("last_message_at", { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  if (opts.status) q = q.in("status", opts.status);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((r): HelpThread => ({
    id: r.id,
    user_id: r.user_id,
    sale_id: r.sale_id,
    sale_title: r.sales?.title ?? null,
    topic: helpTopic(r.topic),
    status: r.status as HelpThread["status"],
    started_by_admin: r.started_by_admin,
    created_at: r.created_at,
    last_message_at: r.last_message_at,
    messages: [...(r.help_messages ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
  }));
}
