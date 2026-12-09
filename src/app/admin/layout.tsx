import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

// Every page under /admin is admin-only; non-admins get a 404.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  const supabase = await createClient();
  const [{ count: review }, { count: care }, { count: help }] = await Promise.all([
    supabase.from("sales").select("id", { count: "exact", head: true }).eq("status", "in_review"),
    supabase.from("care_tasks").select("id", { count: "exact", head: true }).eq("status", "todo"),
    supabase.from("help_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  return (
    <div className="theme-seller min-h-full">
      <AdminNav counts={{ review: review ?? 0, care: care ?? 0, help: help ?? 0 }} />
      {children}
    </div>
  );
}
