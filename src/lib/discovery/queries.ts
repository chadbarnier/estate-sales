import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { geocodePlace } from "@/lib/geocode";
import { dateRange, type SaleFilters } from "./filters";
import type { PublicSale } from "./format";

export type ListedSale = PublicSale & { distance_km: number | null };

export interface SearchResult {
  sales: ListedSale[];
  origin: { lat: number; lng: number } | null;
  /** The typed suburb couldn't be found, so distance wasn't applied. */
  placeNotFound: boolean;
}

/**
 * Runs a browse/search. All gating happens in the database (search_sales reads public_sales as the
 * caller), so this returns exactly what the caller may see.
 */
export async function searchSales(f: SaleFilters, opts: { limit?: number; now?: Date } = {}): Promise<SearchResult> {
  const supabase = await createClient();

  let origin = f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null;
  let placeNotFound = false;
  if (!origin && f.near) {
    origin = await geocodePlace(f.near);
    placeNotFound = !origin;
  }
  const range = dateRange(f, opts.now);

  const { data: hits, error } = await supabase.rpc("search_sales", {
    p_q: f.q || undefined,
    p_from: range?.from,
    p_to: range?.to,
    p_open_now: f.when === "now",
    p_lat: origin?.lat,
    p_lng: origin?.lng,
    p_radius_km: origin && f.radius ? f.radius : undefined,
    p_types: f.types.length ? f.types : undefined,
    p_categories: f.categories.length ? f.categories : undefined,
    p_payment: f.payment.length ? f.payment : undefined,
    p_booked_entry: f.entry.includes("booked"),
    p_walk_ins: f.entry.includes("walk_ins"),
    p_access: f.access.length ? f.access : undefined,
    p_has_items: f.items.includes("listed"),
    p_sort: f.sort === "nearest" && !origin ? "soonest" : f.sort,
    p_limit: opts.limit ?? 60,
  });
  if (error) throw error;
  await logSearch(f.q, f.near, hits?.length ?? 0);
  if (!hits?.length) return { sales: [], origin, placeNotFound };

  const { data: rows, error: rowsError } = await supabase
    .from("public_sales")
    .select("*")
    .in(
      "id",
      hits.map((h) => h.sale_id),
    );
  if (rowsError) throw rowsError;
  const byId = new Map((rows ?? []).map((r) => [r.id!, r]));
  const sales = hits.flatMap((h) => {
    const row = byId.get(h.sale_id);
    return row ? [{ ...row, distance_km: h.distance_km }] : [];
  });
  return { sales, origin, placeNotFound };
}

/**
 * Keeps the words and place someone typed, with how many sales matched, for Insights (decision 135).
 * Nothing about the person: no user id, IP or session. Never blocks the search.
 */
async function logSearch(q: string | undefined | null, near: string | undefined | null, results: number) {
  const query = q?.trim().toLowerCase().slice(0, 80) || null;
  const place = near?.trim().toLowerCase().slice(0, 80) || null;
  if (!query && !place) return;
  try {
    await createAdminClient().from("search_log").insert({ query, place, results });
  } catch {
    // Insights can live without one search.
  }
}

export const getPublicSale = cache(async (slug: string): Promise<PublicSale | null> => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("public_sales").select("*").eq("slug", slug).maybeSingle();
  return data;
});

export async function getPublicSaleById(id: string): Promise<PublicSale | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("public_sales").select("*").eq("id", id).maybeSingle();
  return data;
}

/** URL of the blurred cover made for guests (and for share images). Versioned by cover photo. */
export function blurredCoverUrl(sale: Pick<PublicSale, "id" | "cover_photo_id">): string | null {
  return sale.cover_photo_id ? `/api/sales/${sale.id}/cover?v=${sale.cover_photo_id.slice(0, 8)}` : null;
}

/**
 * Cover image for each card. Signed-in viewers get a signed URL of the real photo (the database only
 * gives them `cover_path` when they're signed in); guests get the blurred thumbnail.
 */
export async function coverImages(sales: PublicSale[], signedIn: boolean): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (signedIn) {
    const paths = sales.flatMap((s) => (s.cover_path ? [s.cover_path] : []));
    const signed = await signedPhotoUrls(paths);
    for (const s of sales) {
      const url = s.cover_path ? signed.get(s.cover_path) : undefined;
      if (url) out.set(s.id!, url);
    }
  } else {
    for (const s of sales) {
      const url = blurredCoverUrl(s);
      if (url) out.set(s.id!, url);
    }
  }
  return out;
}

export interface SalePhotoView {
  id: string;
  url: string;
  width: number;
  height: number;
  alt: string | null;
  roomId: string | null;
}

/** All photos for signed-in viewers; the database returns none to guests. */
export async function salePhotos(saleId: string): Promise<SalePhotoView[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_sale_photos", { p_sale_id: saleId });
  if (!data?.length) return [];
  const urls = await signedPhotoUrls(data.map((p) => p.storage_path));
  return data.flatMap((p) => {
    const url = urls.get(p.storage_path);
    return url ? [{ id: p.id, url, width: p.width, height: p.height, alt: p.alt_text, roomId: p.room_id }] : [];
  });
}

export const savedSaleIds = cache(async (userId: string | null): Promise<Set<string>> => {
  if (!userId) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("saved_sales").select("sale_id").eq("user_id", userId);
  return new Set((data ?? []).map((r) => r.sale_id));
});
