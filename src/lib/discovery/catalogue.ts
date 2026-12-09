import "server-only";
import { createClient } from "@/lib/supabase/server";
import { signedPhotoUrls } from "@/lib/photos/storage";
import type { Database } from "@/lib/supabase/database.types";

export type PublicRoom = Database["public"]["Functions"]["public_rooms"]["Returns"][number];
export type PublicItem = Database["public"]["Views"]["public_items"]["Row"] & { thumbUrl: string | null };

/** Rooms with photos or not-for-sale labels. Never the family's notes, keep titles or keep photos. */
export async function publicRooms(saleId: string): Promise<PublicRoom[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_rooms", { p_sale_id: saleId });
  return data ?? [];
}

async function withThumbs(rows: Database["public"]["Views"]["public_items"]["Row"][]): Promise<PublicItem[]> {
  const urls = await signedPhotoUrls(rows.flatMap((r) => (r.thumb_path ? [r.thumb_path] : [])));
  return rows.map((r) => ({ ...r, thumbUrl: r.thumb_path ? (urls.get(r.thumb_path) ?? null) : null }));
}

/** Standout items the viewer may see now; the database applies the tier windows. */
export async function publicItems(saleId: string): Promise<PublicItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_items")
    .select("*")
    .eq("sale_id", saleId)
    .order("sold")
    .order("sort")
    .limit(500);
  return withThumbs(data ?? []);
}

export async function publicItemsByIds(ids: string[]): Promise<PublicItem[]> {
  if (!ids.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("public_items").select("*").in("id", ids);
  const byId = new Map((data ?? []).map((r) => [r.id!, r]));
  return withThumbs(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])));
}

export async function catalogueSummary(saleId: string): Promise<{ category: string; item_count: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_catalogue_summary", { p_sale_id: saleId });
  return data ?? [];
}

export async function publicItem(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const [{ data: item }, { data: photos }] = await Promise.all([
    supabase.from("public_items").select("*").eq("id", id).maybeSingle(),
    supabase.rpc("public_item_photos", { p_item_id: id }),
  ]);
  if (!item) return null;
  const urls = await signedPhotoUrls((photos ?? []).map((p) => p.storage_path));
  return {
    item,
    photos: (photos ?? []).flatMap((p) => {
      const url = urls.get(p.storage_path);
      return url ? [{ id: p.id, url, width: p.width, height: p.height }] : [];
    }),
  };
}

export async function memberTier(): Promise<"guest" | "free" | "paid"> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("member_tier");
  return (data as "guest" | "free" | "paid" | null) ?? "guest";
}

export type ItemHit = PublicItem & { saleSlug: string; saleTitle: string; distanceKm: number | null };

/** Founding members can search standout items across sales; everyone else gets nothing back. */
export async function searchItems(opts: {
  q: string;
  categories: string[];
  origin: { lat: number; lng: number } | null;
  radius: number | null;
  limit?: number;
}): Promise<ItemHit[]> {
  if (!opts.q && !opts.categories.length) return [];
  const supabase = await createClient();
  const { data: hits } = await supabase.rpc("search_items", {
    p_q: opts.q || undefined,
    p_lat: opts.origin?.lat,
    p_lng: opts.origin?.lng,
    p_radius_km: opts.origin && opts.radius ? opts.radius : undefined,
    p_categories: opts.categories.length ? opts.categories : undefined,
    p_limit: opts.limit ?? 12,
  });
  if (!hits?.length) return [];
  const [items, { data: sales }] = await Promise.all([
    publicItemsByIds(hits.map((h) => h.item_id)),
    supabase
      .from("public_sales")
      .select("id, slug, title")
      .in("id", [...new Set(hits.map((h) => h.sale_id))]),
  ]);
  const saleById = new Map((sales ?? []).map((s) => [s.id!, s]));
  const distance = new Map(hits.map((h) => [h.item_id, h.distance_km]));
  return items.flatMap((item) => {
    const sale = saleById.get(item.sale_id!);
    return sale?.slug
      ? [{ ...item, saleSlug: sale.slug, saleTitle: sale.title ?? "", distanceKm: distance.get(item.id!) ?? null }]
      : [];
  });
}
