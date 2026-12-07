import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Sale, SaleDay, SalePhoto, SaleReview, SellerProfile } from "@/lib/supabase/types";

export const getSellerProfile = cache(async (userId: string): Promise<SellerProfile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("seller_profiles").select("*").eq("user_id", userId).maybeSingle();
  return data;
});

export interface SaleForEdit {
  sale: Sale;
  days: SaleDay[];
  photos: SalePhoto[];
  latestReview: SaleReview | null;
  coords: { lat: number; lng: number } | null;
}

/** Loads a sale the current user owns (RLS returns nothing otherwise → 404). */
export const getOwnSale = cache(async (saleId: string, userId: string): Promise<SaleForEdit> => {
  if (!/^[0-9a-f-]{36}$/i.test(saleId)) notFound();
  const supabase = await createClient();
  const [{ data: sale }, { data: days }, { data: photos }, { data: reviews }, { data: coords }] = await Promise.all([
    supabase.from("sales").select("*").eq("id", saleId).eq("owner_id", userId).maybeSingle(),
    supabase.from("sale_days").select("*").eq("sale_id", saleId).order("day_date"),
    supabase.from("sale_photos").select("*").eq("sale_id", saleId).order("sort").order("created_at"),
    supabase.from("sale_reviews").select("*").eq("sale_id", saleId).order("created_at", { ascending: false }).limit(1),
    supabase.rpc("sale_coordinates", { p_sale_id: saleId }).maybeSingle(),
  ]);
  if (!sale) notFound();
  return {
    sale,
    days: days ?? [],
    photos: photos ?? [],
    latestReview: reviews?.[0] ?? null,
    coords: coords?.lat != null && coords.lng != null ? { lat: coords.lat, lng: coords.lng } : null,
  };
});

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
