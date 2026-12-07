import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Item, Sale, SaleDay, SalePhoto, SaleReview, SaleRoom, SellerProfile } from "@/lib/supabase/types";
import type { SellerMode } from "@/lib/seller/copy";

export const getSellerProfile = cache(async (userId: string): Promise<SellerProfile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("seller_profiles").select("*").eq("user_id", userId).maybeSingle();
  return data;
});

export interface FamilyInfo {
  isOwner: boolean;
  /** The owner's seller mode, so helpers see the same tone of copy. */
  mode: SellerMode;
  ownerName: string;
}

export interface SaleForEdit {
  sale: Sale;
  days: SaleDay[];
  photos: SalePhoto[];
  rooms: SaleRoom[];
  items: Item[];
  latestReview: SaleReview | null;
  coords: { lat: number; lng: number } | null;
  family: FamilyInfo;
}

export const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/**
 * Loads a sale for its family: the owner or an active helper. RLS returns nothing to anyone
 * else, which becomes a 404.
 */
export const getFamilySale = cache(async (saleId: string): Promise<SaleForEdit> => {
  if (!isUuid(saleId)) notFound();
  const supabase = await createClient();
  const [
    { data: sale },
    { data: days },
    { data: photos },
    { data: rooms },
    { data: items },
    { data: reviews },
    { data: coords },
    { data: family },
  ] = await Promise.all([
    supabase.from("sales").select("*").eq("id", saleId).maybeSingle(),
    supabase.from("sale_days").select("*").eq("sale_id", saleId).order("day_date"),
    supabase.from("sale_photos").select("*").eq("sale_id", saleId).order("sort").order("created_at"),
    supabase.from("sale_rooms").select("*").eq("sale_id", saleId).order("sort").order("created_at"),
    supabase.from("items").select("*").eq("sale_id", saleId).order("sort").order("created_at"),
    supabase.from("sale_reviews").select("*").eq("sale_id", saleId).order("created_at", { ascending: false }).limit(1),
    supabase.rpc("sale_coordinates", { p_sale_id: saleId }).maybeSingle(),
    supabase.rpc("sale_family_info", { p_sale_id: saleId }).maybeSingle(),
  ]);
  if (!sale || !family) notFound();
  return {
    sale,
    days: days ?? [],
    photos: photos ?? [],
    rooms: rooms ?? [],
    items: items ?? [],
    latestReview: reviews?.[0] ?? null,
    coords: coords?.lat != null && coords.lng != null ? { lat: coords.lat, lng: coords.lng } : null,
    family: { isOwner: family.is_owner, mode: family.seller_mode as SellerMode, ownerName: family.owner_name },
  };
});

/** Distinct rooms with at least one photo (the submit rule counts these). */
export function photoRoomCount(photos: readonly { room_id: string | null }[]): number {
  return new Set(photos.flatMap((p) => (p.room_id ? [p.room_id] : []))).size;
}

export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  in_review: "Being reviewed",
  scheduled: "Approved",
  live: "Open now",
  ended: "Finished",
  cancelled: "Cancelled",
  rejected: "Not published",
};

export function isEditable(status: string) {
  return status === "draft" || status === "scheduled" || status === "live";
}
