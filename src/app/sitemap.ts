import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteConfig } from "@/lib/site";

// Rendered per request, so builds never need the database.
export const dynamic = "force-dynamic";

// Public pages plus every upcoming sale (read as a guest: no user on this client).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig().url;
  const { data } = await createAdminClient()
    .from("public_sales")
    .select("slug, published_at, phase")
    .neq("phase", "ended")
    .limit(5000);
  return [
    { url: new URL("/", base).toString(), changeFrequency: "daily", priority: 1 },
    { url: new URL("/sales", base).toString(), changeFrequency: "hourly", priority: 0.9 },
    { url: new URL("/sell", base).toString(), changeFrequency: "monthly", priority: 0.5 },
    ...(data ?? []).map((s) => ({
      url: new URL(`/sales/${s.slug}`, base).toString(),
      lastModified: s.published_at ?? undefined,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
