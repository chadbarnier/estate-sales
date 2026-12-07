import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { SALE_PHOTOS_BUCKET } from "./storage";
import { blurPhoto } from "./process";

/**
 * Blurred cover of a publicly listed sale, or null. Uses the service role, so it checks the sale is
 * in public_sales (as a guest would see it) before touching the private file.
 */
export async function blurredCover(saleId: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/i.test(saleId)) return null;
  const db = createAdminClient();
  const { data: sale } = await db.from("public_sales").select("cover_photo_id").eq("id", saleId).maybeSingle();
  if (!sale?.cover_photo_id) return null;
  const { data: photo } = await db
    .from("sale_photos")
    .select("storage_path")
    .eq("id", sale.cover_photo_id)
    .eq("sale_id", saleId)
    .maybeSingle();
  if (!photo) return null;
  const { data: file, error } = await db.storage.from(SALE_PHOTOS_BUCKET).download(photo.storage_path);
  if (error || !file) return null;
  return blurPhoto(Buffer.from(await file.arrayBuffer()));
}
