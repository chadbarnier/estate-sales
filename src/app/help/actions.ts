"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { HELP_MAX, helpTopic } from "@/lib/help/format";

export type HelpFormState = { ok: boolean; error?: string; sent?: number } | null;

const UUID = /^[0-9a-f-]{36}$/i;
const FALLBACK = "We couldn't send that. Please try again.";

function said(error: { code?: string; message: string }): string {
  return error.code === "P0001" || error.code === "P0002" || error.code === "42501" ? error.message : FALLBACK;
}

function text(formData: FormData): string | { error: string } {
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { error: "Please tell us what's happening." };
  if (body.length > HELP_MAX) return { error: "Please keep it under 1,000 characters." };
  return body;
}

/** "What's happening?" goes to our team with the sale attached (the database checks the person is involved). */
export async function askForHelp(_prev: HelpFormState, formData: FormData): Promise<HelpFormState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please sign in to send us a message." };
  const body = text(formData);
  if (typeof body !== "string") return { ok: false, ...body };
  const sale = String(formData.get("sale_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("ask_for_help", {
    p_body: body,
    p_topic: helpTopic(formData.get("topic")),
    p_sale_id: UUID.test(sale) ? sale : undefined,
  });
  if (error) return { ok: false, error: said(error) };
  revalidatePath("/help");
  revalidatePath("/admin", "layout");
  return { ok: true, sent: Date.now() };
}

export async function replyToHelp(requestId: string, _prev: HelpFormState, formData: FormData): Promise<HelpFormState> {
  const user = await getCurrentUser();
  if (!user || !UUID.test(requestId)) return { ok: false, error: FALLBACK };
  const body = text(formData);
  if (typeof body !== "string") return { ok: false, ...body };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reply_to_help", { p_request_id: requestId, p_body: body });
  if (error) return { ok: false, error: said(error) };
  revalidatePath("/help");
  revalidatePath("/admin", "layout");
  return { ok: true, sent: Date.now() };
}

export async function closeHelp(requestId: string) {
  if (!UUID.test(requestId)) return;
  const supabase = await createClient();
  await supabase.rpc("close_help_request", { p_request_id: requestId });
  revalidatePath("/help");
  revalidatePath("/admin", "layout");
}

/** Admins: offer a hand to someone who asked for set-up help in onboarding, then tick off the care task. */
export async function messageFromCareTask(
  taskId: string,
  _prev: HelpFormState,
  formData: FormData,
): Promise<HelpFormState> {
  await requireAdmin();
  const body = text(formData);
  if (typeof body !== "string") return { ok: false, ...body };
  const supabase = await createClient();
  const { data: task } = await supabase.from("care_tasks").select("seller_id, sale_id").eq("id", taskId).maybeSingle();
  if (!task) return { ok: false, error: FALLBACK };
  const { error } = await supabase.rpc("start_help_conversation", {
    p_user_id: task.seller_id,
    p_body: body,
    p_sale_id: task.sale_id ?? undefined,
    p_topic: "setup",
  });
  if (error) return { ok: false, error: said(error) };
  await supabase
    .from("care_tasks")
    .update({ status: "done", notes: "Messaged in the app." })
    .eq("id", taskId)
    .eq("status", "todo");
  revalidatePath("/admin", "layout");
  return { ok: true, sent: Date.now() };
}
