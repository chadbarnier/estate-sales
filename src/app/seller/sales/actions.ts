"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSellerProfile } from "@/lib/seller/data";
import { getSettings } from "@/lib/settings";
import { errorState, formValues, getAll, getOne, indexedRows, type FormState, type FormValues } from "@/lib/forms";
import {
  basicsSchema,
  buyerInfoSchema,
  datesSchema,
  entrySchema,
  fieldErrors,
  locationSchema,
  pricingSchema,
} from "@/lib/listing/schemas";
import { nextStep, type StepSlug } from "@/lib/listing/steps";
import { labelMissing } from "@/lib/listing/completeness";
import { geocodeAddress } from "@/lib/geocode";
import { MAX_UPLOAD_BYTES, processPhoto } from "@/lib/photos/process";
import { SALE_PHOTOS_BUCKET } from "@/lib/photos/storage";
import { todayIn } from "@/lib/time";

const NOT_EDITABLE =
  "This sale can't be changed right now. If it's being reviewed, you can withdraw it to make changes.";
const SAVE_FAILED = "We couldn't save that just now. Please try again.";

function assertUuid(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/seller");
}

async function context(saleId: string) {
  assertUuid(saleId);
  const user = await requireUser(`/seller/sales/${saleId}/edit/basics`);
  const supabase = await createClient();
  return { user, supabase };
}

function afterSave(saleId: string, step: StepSlug, values: FormValues): never {
  revalidatePath("/seller", "layout");
  if (getOne(values, "intent") === "exit") redirect("/seller");
  redirect(`/seller/sales/${saleId}/edit/${nextStep(step) ?? "review"}`);
}

// ---------------------------------------------------------------------------

export async function createSale() {
  const user = await requireUser("/seller");
  const profile = await getSellerProfile(user.id);
  if (!profile) redirect("/seller/onboarding");

  const settings = await getSettings();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales")
    .insert({
      owner_id: user.id,
      timezone: settings.launchTimezone,
      suburb: profile.sale_suburb,
      postcode: profile.sale_postcode,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Could not create sale");
  redirect(`/seller/sales/${data.id}/edit/basics`);
}

export async function saveBasics(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const parsed = basicsSchema.safeParse({
    ...values,
    highlights: getAll(values, "highlights"),
    categories: getAll(values, "categories"),
  });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);

  const { data, error } = await supabase.from("sales").update(parsed.data).eq("id", saleId).select("id");
  if (error) return errorState({}, values, SAVE_FAILED);
  if (!data?.length) return errorState({}, values, NOT_EDITABLE);
  afterSave(saleId, "basics", values);
}

export async function saveDates(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const { data: sale } = await supabase.from("sales").select("timezone").eq("id", saleId).single();
  const parsed = datesSchema(todayIn(sale?.timezone)).safeParse({ days: indexedRows(values, "days") });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);

  const { error } = await supabase.rpc("save_sale_days", { p_sale_id: saleId, p_days: parsed.data.days });
  if (error) return errorState({}, values, error.code === "42501" ? NOT_EDITABLE : SAVE_FAILED);
  afterSave(saleId, "dates", values);
}

export async function saveLocation(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const parsed = locationSchema.safeParse({
    ...values,
    lat: getOne(values, "lat") || undefined,
    lng: getOne(values, "lng") || undefined,
  });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);
  const { street, suburb, state, postcode, address_reveal_hours } = parsed.data;

  // Coordinates from Places autocomplete are used only if the address wasn't edited afterwards.
  const placeMatches = getOne(values, "place_address") === `${street}|${suburb}|${state}|${postcode}`;
  const coords =
    placeMatches && parsed.data.lat != null && parsed.data.lng != null
      ? { lat: parsed.data.lat, lng: parsed.data.lng }
      : await geocodeAddress({ street, suburb, state, postcode });
  if (!coords) {
    return errorState(
      { street: "We couldn't find this address on the map. Please check the street, suburb and postcode." },
      values,
    );
  }

  const { data, error } = await supabase
    .from("sales")
    .update({
      street,
      suburb,
      state,
      postcode,
      address_reveal_hours,
      location: `SRID=4326;POINT(${coords.lng} ${coords.lat})`,
    })
    .eq("id", saleId)
    .select("id");
  if (error) return errorState({}, values, SAVE_FAILED);
  if (!data?.length) return errorState({}, values, NOT_EDITABLE);
  afterSave(saleId, "location", values);
}

export async function saveEntry(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const days = indexedRows(values, "days").map((d) => ({
    ...d,
    slots_enabled: d.slots_enabled === "on",
    walk_ins: d.walk_ins === "on",
  }));
  const parsed = entrySchema.safeParse({ first_hour_minutes: getOne(values, "first_hour_minutes"), days });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);

  const { error } = await supabase.rpc("save_sale_entry", {
    p_sale_id: saleId,
    p_first_hour_minutes: parsed.data.first_hour_minutes,
    p_days: parsed.data.days.map(({ booked, ...d }) => ({
      ...d,
      booked_minutes: booked === "all" ? null : Number(booked),
    })),
  });
  if (error) return errorState({}, values, error.code === "42501" ? NOT_EDITABLE : SAVE_FAILED);
  afterSave(saleId, "entry", values);
}

export async function saveBuyerInfo(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const parsed = buyerInfoSchema.safeParse({
    ...values,
    payment_methods: getAll(values, "payment_methods"),
    access_flags: getAll(values, "access_flags"),
    trailer_needed: getOne(values, "trailer_needed") === "on",
  });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);

  const { data, error } = await supabase.from("sales").update(parsed.data).eq("id", saleId).select("id");
  if (error) return errorState({}, values, SAVE_FAILED);
  if (!data?.length) return errorState({}, values, NOT_EDITABLE);
  afterSave(saleId, "buyer-info", values);
}

export async function savePricing(saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await context(saleId);
  const values = formValues(formData);
  const parsed = pricingSchema.safeParse({
    pricing_style: getOne(values, "pricing_style"),
    offers_welcome: getOne(values, "offers_welcome") === "on",
    price_cap: getOne(values, "price_cap"),
    bundle_deals: getOne(values, "bundle_deals") === "on",
    last_hour: getOne(values, "last_hour") === "on",
    fill_a_bag: getOne(values, "fill_a_bag") === "on",
    fill_a_bag_amount: getOne(values, "fill_a_bag_amount"),
    discounts: indexedRows(values, "day"),
  });
  if (!parsed.success) return errorState(fieldErrors(parsed.error), values);

  const { data, error } = await supabase.from("sales").update(parsed.data.sale).eq("id", saleId).select("id");
  if (error) return errorState({}, values, SAVE_FAILED);
  if (!data?.length) return errorState({}, values, NOT_EDITABLE);
  for (const d of parsed.data.discounts) {
    await supabase
      .from("sale_days")
      .update({ discount_pct: d.discount_pct })
      .eq("sale_id", saleId)
      .eq("day_date", d.date);
  }
  afterSave(saleId, "pricing", values);
}

// --- Photos -----------------------------------------------------------------

export type PhotoResult = { ok: true } | { ok: false; message: string };

export async function uploadSalePhoto(saleId: string, formData: FormData): Promise<PhotoResult> {
  const { supabase } = await context(saleId);
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Please choose a photo." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, message: "That photo is too large. Please try a smaller one." };

  // Ownership and editability first (RLS-checked), before touching storage.
  const { data: canEdit } = await supabase.rpc("owns_editable_sale", { p_sale_id: saleId });
  if (!canEdit) return { ok: false, message: NOT_EDITABLE };

  let photo;
  try {
    photo = await processPhoto(Buffer.from(await file.arrayBuffer()));
  } catch {
    return { ok: false, message: "We couldn't read that file. Please choose a JPEG or PNG photo." };
  }

  const roomId = String(formData.get("room_id") ?? "");
  const room_id = /^[0-9a-f-]{36}$/i.test(roomId) ? roomId : null;
  const path = `${saleId}/${randomUUID()}.jpg`;
  const storage = createAdminClient().storage.from(SALE_PHOTOS_BUCKET);
  const { error: uploadError } = await storage.upload(path, photo.data, {
    contentType: photo.contentType,
    upsert: false,
  });
  if (uploadError) return { ok: false, message: "The upload didn't finish. Please try again." };

  const { count } = await supabase
    .from("sale_photos")
    .select("id", { count: "exact", head: true })
    .eq("sale_id", saleId);
  const { error } = await supabase
    .from("sale_photos")
    .insert({
      sale_id: saleId,
      storage_path: path,
      width: photo.width,
      height: photo.height,
      sort: count ?? 0,
      room_id,
    });
  if (error) {
    await storage.remove([path]);
    return {
      ok: false,
      message: error.message.includes("40 photos")
        ? "A sale can have up to 40 photos."
        : "The upload didn't finish. Please try again.",
    };
  }

  revalidatePath(`/seller/sales/${saleId}`, "layout");
  return { ok: true };
}

export async function updatePhotoAlt(saleId: string, photoId: string, formData: FormData): Promise<PhotoResult> {
  const { supabase } = await context(saleId);
  const alt =
    String(formData.get("alt_text") ?? "")
      .trim()
      .slice(0, 200) || null;
  const { error } = await supabase
    .from("sale_photos")
    .update({ alt_text: alt })
    .eq("id", photoId)
    .eq("sale_id", saleId);
  if (error) return { ok: false, message: SAVE_FAILED };
  revalidatePath(`/seller/sales/${saleId}`, "layout");
  return { ok: true };
}

export async function movePhoto(saleId: string, photoId: string, direction: "up" | "down"): Promise<PhotoResult> {
  const { supabase } = await context(saleId);
  const { data: photos } = await supabase
    .from("sale_photos")
    .select("id, sort")
    .eq("sale_id", saleId)
    .order("sort")
    .order("created_at");
  if (!photos) return { ok: false, message: SAVE_FAILED };
  const i = photos.findIndex((p) => p.id === photoId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= photos.length) return { ok: true };
  [photos[i], photos[j]] = [photos[j]!, photos[i]!];
  // Renumber so sort values are unique and contiguous.
  for (const [index, p] of photos.entries()) {
    if (p.sort !== index) await supabase.from("sale_photos").update({ sort: index }).eq("id", p.id);
  }
  revalidatePath(`/seller/sales/${saleId}`, "layout");
  return { ok: true };
}

export async function setCoverPhoto(saleId: string, photoId: string): Promise<PhotoResult> {
  const { supabase } = await context(saleId);
  const { data, error } = await supabase
    .from("sales")
    .update({ cover_photo_id: photoId })
    .eq("id", saleId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: error ? SAVE_FAILED : NOT_EDITABLE };
  revalidatePath(`/seller/sales/${saleId}`, "layout");
  return { ok: true };
}

export async function deleteSalePhoto(saleId: string, photoId: string): Promise<PhotoResult> {
  const { supabase } = await context(saleId);
  const { data, error } = await supabase
    .from("sale_photos")
    .delete()
    .eq("id", photoId)
    .eq("sale_id", saleId)
    .select("storage_path");
  if (error || !data?.length) return { ok: false, message: error ? SAVE_FAILED : NOT_EDITABLE };
  await createAdminClient()
    .storage.from(SALE_PHOTOS_BUCKET)
    .remove(data.map((d) => d.storage_path));
  revalidatePath(`/seller/sales/${saleId}`, "layout");
  return { ok: true };
}

// --- Submit / withdraw --------------------------------------------------------

export type SubmitState =
  | { status: "idle" }
  | { status: "missing"; items: { label: string; step: string }[] }
  | { status: "error"; message: string };

export async function submitSale(saleId: string, _prev: SubmitState): Promise<SubmitState> {
  const { supabase } = await context(saleId);
  const { data, error } = await supabase.rpc("submit_sale_for_review", { p_sale_id: saleId });
  if (error) return { status: "error", message: error.code === "22023" ? error.message : SAVE_FAILED };
  if (data && data.length > 0) return { status: "missing", items: labelMissing(data) };
  revalidatePath("/seller", "layout");
  redirect(`/seller?submitted=${saleId}`);
}

export async function withdrawSale(saleId: string) {
  const { supabase } = await context(saleId);
  await supabase.rpc("withdraw_sale_from_review", { p_sale_id: saleId });
  revalidatePath("/seller", "layout");
  redirect(`/seller/sales/${saleId}/edit/review`);
}
