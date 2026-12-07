import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const SALE_PHOTOS_BUCKET = "sale-photos";

/** Short-lived URLs for the private bucket. Only call after checking the viewer may see the sale. */
export async function signedPhotoUrls(paths: string[], expiresIn = 60 * 60): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await createAdminClient().storage.from(SALE_PHOTOS_BUCKET).createSignedUrls(paths, expiresIn);
  if (error) throw error;
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}
