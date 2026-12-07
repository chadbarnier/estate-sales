"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorState, formValues, getAll, getOne, type FormState } from "@/lib/forms";
import { MAX_UPLOAD_BYTES, processPhoto, thumbPhoto } from "@/lib/photos/process";
import { SALE_PHOTOS_BUCKET } from "@/lib/photos/storage";
import { buildRooms, COUNTED_ROOMS, isRoomKind, nextRoom, ROOM_KIND_LABELS } from "@/lib/walkthrough/rooms";
import { CATEGORIES } from "@/lib/listing/options";
import { isUuid } from "@/lib/seller/data";

const NOT_EDITABLE =
  "This sale can't be changed right now. If it's being reviewed, you can take it back to make changes.";
const SAVE_FAILED = "We couldn't save that just now. Please try again.";

async function context(saleId: string, ...ids: string[]) {
  if (!isUuid(saleId) || ids.some((id) => !isUuid(id))) redirect("/seller");
  const user = await requireUser(`/seller/sales/${saleId}/edit/rooms`);
  const supabase = await createClient();
  return { user, supabase };
}

const roomsPath = (saleId: string) => `/seller/sales/${saleId}/edit/rooms`;
const roomPath = (saleId: string, roomId: string) => `/seller/sales/${saleId}/rooms/${roomId}`;

function refresh(saleId: string) {
  revalidatePath(`/seller/sales/${saleId}`, "layout");
  revalidatePath("/seller");
}

// --- Rooms --------------------------------------------------------------------

export async function createRooms(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const counts = Object.fromEntries(COUNTED_ROOMS.map((c) => [c.kind, Number(getOne(values, c.kind) ?? 0) || 0]));
  const plan = buildRooms(counts, getAll(values, "extras"));
  if (plan.length === 0) return errorState({ extras: "Choose at least one room." }, values);

  const { data: existing } = await supabase.from("sale_rooms").select("sort").eq("sale_id", saleId);
  const offset = Math.max(0, ...(existing ?? []).map((r) => r.sort));
  const { error } = await supabase
    .from("sale_rooms")
    .insert(plan.map((r) => ({ ...r, sort: r.sort + offset, sale_id: saleId })));
  if (error) return errorState({}, values, error.code === "42501" ? NOT_EDITABLE : SAVE_FAILED);
  refresh(saleId);
  redirect(`${roomsPath(saleId)}?tips=1`);
}

export async function addRoom(saleId: string, formData: FormData) {
  const { supabase } = await context(saleId);
  const kind = String(formData.get("kind") ?? "other");
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 40);
  if (!isRoomKind(kind)) return;
  const { data: existing } = await supabase.from("sale_rooms").select("sort").eq("sale_id", saleId);
  const sort = Math.max(0, ...(existing ?? []).map((r) => r.sort)) + 10;
  await supabase.from("sale_rooms").insert({ sale_id: saleId, kind, name: name || ROOM_KIND_LABELS[kind], sort });
  refresh(saleId);
}

export async function renameRoom(saleId: string, roomId: string, formData: FormData) {
  const { supabase } = await context(saleId, roomId);
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 40);
  if (name) await supabase.from("sale_rooms").update({ name }).eq("id", roomId).eq("sale_id", saleId);
  refresh(saleId);
}

export async function removeRoom(saleId: string, roomId: string) {
  const { supabase } = await context(saleId, roomId);
  // Photos and items stay with the sale (their room becomes "not in a room").
  await supabase.from("sale_rooms").delete().eq("id", roomId).eq("sale_id", saleId);
  refresh(saleId);
  redirect(roomsPath(saleId));
}

/** Marks a room done (or "nothing for sale here") and goes to the next room still to do. */
export async function finishRoom(saleId: string, roomId: string, status: "done" | "nothing_for_sale" | "todo") {
  const { supabase } = await context(saleId, roomId);
  const { data, error } = await supabase
    .from("sale_rooms")
    .update({ status })
    .eq("id", roomId)
    .eq("sale_id", saleId)
    .select("id");
  if (error || !data?.length) redirect(roomsPath(saleId));
  refresh(saleId);
  if (status === "todo") redirect(roomPath(saleId, roomId));
  const { data: rooms } = await supabase.from("sale_rooms").select("id, status, sort").eq("sale_id", saleId);
  const next = nextRoom(rooms ?? [], roomId);
  redirect(next ? roomPath(saleId, next.id) : roomsPath(saleId));
}

/** Puts a photo taken before rooms existed into a room. */
export async function movePhotoToRoom(saleId: string, photoId: string, formData: FormData) {
  const { supabase } = await context(saleId, photoId);
  const roomId = String(formData.get("room_id") ?? "");
  if (!isUuid(roomId)) return;
  await supabase.from("sale_photos").update({ room_id: roomId }).eq("id", photoId).eq("sale_id", saleId);
  refresh(saleId);
}

// --- Items --------------------------------------------------------------------

export type ItemResult = { ok: true; itemId: string } | { ok: false; message: string };

async function storeItemPhoto(
  supabase: Awaited<ReturnType<typeof createClient>>,
  saleId: string,
  itemId: string,
  file: File,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, message: "That photo is too large. Please try a smaller one." };
  let photo, thumb;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    [photo, thumb] = await Promise.all([processPhoto(input), thumbPhoto(input)]);
  } catch {
    return { ok: false, message: "We couldn't read that file. Please choose a JPEG or PNG photo." };
  }
  const base = `${saleId}/items/${itemId}/${randomUUID()}`;
  const storage = createAdminClient().storage.from(SALE_PHOTOS_BUCKET);
  const [a, b] = await Promise.all([
    storage.upload(`${base}.jpg`, photo.data, { contentType: "image/jpeg", upsert: false }),
    storage.upload(`${base}-t.jpg`, thumb, { contentType: "image/jpeg", upsert: false }),
  ]);
  if (a.error || b.error) {
    await storage.remove([`${base}.jpg`, `${base}-t.jpg`]);
    return { ok: false, message: "The upload didn't finish. Please try again." };
  }
  const { count } = await supabase
    .from("item_photos")
    .select("id", { count: "exact", head: true })
    .eq("item_id", itemId);
  const { error } = await supabase.from("item_photos").insert({
    item_id: itemId,
    storage_path: `${base}.jpg`,
    thumb_path: `${base}-t.jpg`,
    width: photo.width,
    height: photo.height,
    sort: count ?? 0,
  });
  if (error) {
    await storage.remove([`${base}.jpg`, `${base}-t.jpg`]);
    return {
      ok: false,
      message: error.message.includes("6 photos") ? "An item can have up to 6 photos." : "The upload didn't finish.",
    };
  }
  return { ok: true };
}

/**
 * A photo of one thing. Without item_id it starts a new item in the room: a draft standout item,
 * or (kind=keep) a not-for-sale entry. With item_id it adds another photo to that item.
 */
export async function uploadItemPhoto(saleId: string, formData: FormData): Promise<ItemResult> {
  const { supabase } = await context(saleId);
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Please choose a photo." };
  const { data: canEdit } = await supabase.rpc("owns_editable_sale", { p_sale_id: saleId });
  if (!canEdit) return { ok: false, message: NOT_EDITABLE };

  let itemId = String(formData.get("item_id") ?? "");
  let created = false;
  if (!isUuid(itemId)) {
    const roomId = String(formData.get("room_id") ?? "");
    const keep = formData.get("kind") === "keep";
    const { data: count } = await supabase
      .from("items")
      .select("sort")
      .eq("sale_id", saleId)
      .order("sort", { ascending: false })
      .limit(1);
    const { data, error } = await supabase
      .from("items")
      .insert({
        sale_id: saleId,
        room_id: isUuid(roomId) ? roomId : null,
        status: keep ? "keep" : "draft",
        sort: (count?.[0]?.sort ?? 0) + 1,
      })
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        message: error?.message.includes("up to") ? "This sale has as many items as it can hold." : SAVE_FAILED,
      };
    }
    itemId = data.id;
    created = true;
  }

  const stored = await storeItemPhoto(supabase, saleId, itemId, file);
  if (!stored.ok) {
    if (created) await supabase.from("items").delete().eq("id", itemId);
    return stored;
  }
  refresh(saleId);
  return { ok: true, itemId };
}

export type SaveItemResult = { ok: true; status: string } | { ok: false; message: string };

const CATEGORY_VALUES = new Set<string>(CATEGORIES.map((c) => c.value));

/** Name, category and price for a standout item. With a name and category it's for sale; else a draft. */
export async function saveItemDetails(saleId: string, itemId: string, formData: FormData): Promise<SaveItemResult> {
  const { supabase } = await context(saleId, itemId);
  const title = String(formData.get("title") ?? "")
    .trim()
    .slice(0, 80);
  const tag =
    String(formData.get("tag") ?? "")
      .trim()
      .slice(0, 40) || null;
  const categoryRaw = String(formData.get("category") ?? "");
  const category = CATEGORY_VALUES.has(categoryRaw) ? categoryRaw : null;
  const priceRaw = String(formData.get("price") ?? "").replace(/[$,\s]/g, "");
  let price_cents: number | null = null;
  if (priceRaw) {
    if (!/^\d+(\.\d{1,2})?$/.test(priceRaw) || Number(priceRaw) > 100000) {
      return { ok: false, message: "Please enter a price in dollars, like 40 or 12.50, or leave it blank." };
    }
    price_cents = Math.round(Number(priceRaw) * 100);
  }
  const make_offer = formData.get("make_offer") === "on";

  const { data: current } = await supabase
    .from("items")
    .select("status")
    .eq("id", itemId)
    .eq("sale_id", saleId)
    .single();
  if (!current) return { ok: false, message: NOT_EDITABLE };
  const status =
    current.status === "keep" || current.status === "sold" ? current.status : title && category ? "for_sale" : "draft";

  const { data, error } = await supabase
    .from("items")
    .update({ title: title || null, tag, category, price_cents: make_offer ? null : price_cents, make_offer, status })
    .eq("id", itemId)
    .eq("sale_id", saleId)
    .select("status");
  if (error) return { ok: false, message: SAVE_FAILED };
  if (!data?.length) return { ok: false, message: NOT_EDITABLE };
  refresh(saleId);
  return { ok: true, status: data[0]!.status };
}

export async function setItemSold(saleId: string, itemId: string, sold: boolean) {
  const { supabase } = await context(saleId, itemId);
  await supabase
    .from("items")
    .update({ status: sold ? "sold" : "for_sale" })
    .eq("id", itemId)
    .eq("sale_id", saleId)
    .in("status", sold ? ["for_sale"] : ["sold"]);
  refresh(saleId);
}

export async function deleteItem(saleId: string, itemId: string, returnTo?: string) {
  const { supabase } = await context(saleId, itemId);
  const { data: photos } = await supabase.from("item_photos").select("storage_path, thumb_path").eq("item_id", itemId);
  const { data } = await supabase.from("items").delete().eq("id", itemId).eq("sale_id", saleId).select("id");
  if (data?.length && photos?.length) {
    await createAdminClient()
      .storage.from(SALE_PHOTOS_BUCKET)
      .remove(photos.flatMap((p) => [p.storage_path, p.thumb_path]));
  }
  refresh(saleId);
  if (returnTo?.startsWith(`/seller/sales/${saleId}/`)) redirect(returnTo);
}

// --- Not for sale (keep items) ------------------------------------------------

/**
 * Adds or updates a not-for-sale entry: `public_label` is what buyers see ("Sewing machine"),
 * `keep_note` is for the family only. An optional photo helps the family know which one.
 */
export async function saveKeepItem(
  saleId: string,
  roomId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await context(saleId, roomId);
  const values = formValues(formData);
  const itemId = getOne(values, "item_id") ?? "";
  const label = (getOne(values, "public_label") ?? "").trim();
  const note = (getOne(values, "keep_note") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!label) errors.public_label = "Please say what it is, so buyers know to leave it.";
  else if (label.length > 60) errors.public_label = "Please keep this under 60 characters.";
  if (note.length > 200) errors.keep_note = "Please keep this under 200 characters.";
  if (Object.keys(errors).length) return errorState(errors, values);

  const fields = { title: label, public_label: label, keep_note: note || null, status: "keep" as const };
  let id = itemId;
  if (isUuid(itemId)) {
    const { data, error } = await supabase
      .from("items")
      .update(fields)
      .eq("id", itemId)
      .eq("sale_id", saleId)
      .select("id");
    if (error || !data?.length) return errorState({}, values, error ? SAVE_FAILED : NOT_EDITABLE);
  } else {
    const { data, error } = await supabase
      .from("items")
      .insert({ ...fields, sale_id: saleId, room_id: roomId })
      .select("id")
      .single();
    if (error || !data) return errorState({}, values, error?.code === "42501" ? NOT_EDITABLE : SAVE_FAILED);
    id = data.id;
  }

  const file = formData.get("photo");
  if (file instanceof File && file.size > 0) {
    const stored = await storeItemPhoto(supabase, saleId, id, file);
    if (!stored.ok) return errorState({ photo: stored.message }, values);
  }
  refresh(saleId);
  redirect(`${roomPath(saleId, roomId)}/not-for-sale`);
}
