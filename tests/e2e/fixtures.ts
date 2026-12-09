import sharp from "sharp";
import { adminClient } from "./supabase";

export function isoDateFromToday(days: number): string {
  const sydneyToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
  const d = new Date(`${sydneyToday}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A JPEG with camera EXIF including GPS, like a phone photo. */
export async function phonePhoto(seed: number): Promise<Buffer> {
  return sharp({
    create: { width: 1200, height: 900, channels: 3, background: { r: (seed * 40) % 255, g: 140, b: 90 } },
  })
    .jpeg()
    .withMetadata({
      exif: {
        IFD0: { Make: "TestCam", Model: "Phone" },
        IFD3: {
          GPSLatitudeRef: "S",
          GPSLatitude: "33/1 54/1 0/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "151/1 9/1 0/1",
        },
      },
    })
    .toBuffer();
}

export async function makeSeller(userId: string, extra: Record<string, unknown> = {}) {
  const { error } = await adminClient()
    .from("seller_profiles")
    .upsert({
      user_id: userId,
      sale_reason: "downsizing",
      onboarding_completed_at: new Date().toISOString(),
      ...extra,
    });
  if (error) throw error;
}

export async function makeAdmin(userId: string) {
  const { error } = await adminClient().from("profiles").update({ role: "admin" }).eq("id", userId);
  if (error) throw error;
}

/** A complete listing already waiting for review (set up directly with the service role). */
export async function makeSaleInReview(ownerId: string, title: string) {
  const db = adminClient();
  const { data: sale, error } = await db
    .from("sales")
    .insert({
      owner_id: ownerId,
      title,
      sale_type: "estate",
      description: "Furniture, tools and kitchenware.",
      categories: ["furniture"],
      street: "1 Test Street",
      suburb: "Marrickville",
      state: "NSW",
      postcode: "2204",
      location: "SRID=4326;POINT(151.155 -33.911)",
      payment_methods: ["cash"],
      pricing_style: "priced",
      status: "in_review",
      submitted_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;
  const day = isoDateFromToday(10);
  await db.from("sale_days").insert({
    sale_id: sale.id,
    day_date: day,
    opens_at: `${day}T08:00:00+11:00`,
    closes_at: `${day}T15:00:00+11:00`,
  });
  await db.from("sale_photos").insert(
    [1, 2, 3, 4, 5].map((n) => ({
      sale_id: sale.id,
      storage_path: `${sale.id}/fixture-${n}.jpg`,
      width: 1600,
      height: 1200,
      sort: n,
    })),
  );
  return sale.id as string;
}

export interface PublishedSale {
  id: string;
  slug: string;
  street: string;
  title: string;
  photoPaths: string[];
}

/**
 * An approved, public sale with real photos in Storage. `opensInMs` sets the first opening time
 * relative to now; with the default 48 h reveal, the address is revealed at opening − 48 h.
 */
export async function makePublishedSale(
  ownerId: string,
  opts: {
    title: string;
    street: string;
    opensInMs: number;
    /** Round the opening down to the hour or half hour, as real sales are (decision 131). */
    tidy?: boolean;
    lat?: number;
    lng?: number;
    extra?: Record<string, unknown>;
  },
): Promise<PublishedSale> {
  const db = adminClient();
  const slug = `${opts.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
  const { data: sale, error } = await db
    .from("sales")
    .insert({
      owner_id: ownerId,
      title: opts.title,
      sale_type: "estate",
      description: "Furniture, tools and kitchenware from a family home.",
      highlights: ["Teak sideboard"],
      categories: ["furniture", "tools_workshop"],
      display_name: "The Fixture family",
      street: opts.street,
      suburb: "Marrickville",
      state: "NSW",
      postcode: "2204",
      location: `SRID=4326;POINT(${opts.lng ?? 151.15523} ${opts.lat ?? -33.91187})`,
      parking_notes: `Park on ${opts.street.split(" ").slice(1).join(" ")}`,
      payment_methods: ["cash", "card"],
      pricing_style: "priced",
      access_flags: ["single_level", "wheelchair"],
      status: "scheduled",
      published_at: new Date().toISOString(),
      slug,
      ...opts.extra,
    })
    .select("id")
    .single();
  if (error) throw error;

  const raw = Date.now() + opts.opensInMs;
  const opens = new Date(opts.tidy ? raw - (raw % (30 * 60_000)) : raw);
  const closes = new Date(opens.getTime() + 6 * 3600_000);
  const dayDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(opens);
  const { error: dayError } = await db.from("sale_days").insert({
    sale_id: sale.id,
    day_date: dayDate,
    opens_at: opens.toISOString(),
    closes_at: closes.toISOString(),
    slots_enabled: true,
  });
  if (dayError) throw dayError;

  const photoPaths: string[] = [];
  const photoIds: string[] = [];
  for (let n = 1; n <= 5; n++) {
    const path = `${sale.id}/fixture-${n}.jpg`;
    const { error: upError } = await db.storage
      .from("sale-photos")
      .upload(path, await phonePhoto(n), { contentType: "image/jpeg", upsert: true });
    if (upError) throw upError;
    const { data: photo, error: phError } = await db
      .from("sale_photos")
      .insert({ sale_id: sale.id, storage_path: path, width: 1200, height: 900, sort: n })
      .select("id")
      .single();
    if (phError) throw phError;
    photoPaths.push(path);
    photoIds.push(photo.id);
  }
  await db.from("sales").update({ cover_photo_id: photoIds[0] }).eq("id", sale.id);
  return { id: sale.id, slug, street: opts.street, title: opts.title, photoPaths };
}

export async function deleteSales(ids: string[]) {
  const db = adminClient();
  for (const id of ids) {
    const { data } = await db.storage.from("sale-photos").list(id);
    if (data?.length) await db.storage.from("sale-photos").remove(data.map((f) => `${id}/${f.name}`));
    const { data: items } = await db
      .from("item_photos")
      .select("storage_path, thumb_path, items!inner(sale_id)")
      .eq("items.sale_id", id);
    if (items?.length)
      await db.storage.from("sale-photos").remove(items.flatMap((p) => [p.storage_path, p.thumb_path]));
    await db.from("sales").delete().eq("id", id);
  }
}

export interface WalkthroughFixture {
  roomIds: string[];
  itemId: string;
  draftId: string;
  draftPhotoPath: string;
}

/**
 * Two rooms over a published sale's photos, a standout item ("Rosewood bureau") in the lounge, and an
 * unfinished draft item (a photo and a working title, not yet on sale) that only the family may see.
 */
export async function addWalkthrough(saleId: string, draftTitle: string): Promise<WalkthroughFixture> {
  const db = adminClient();
  const { data: rooms, error } = await db
    .from("sale_rooms")
    .insert([
      { sale_id: saleId, kind: "living", name: "Lounge", sort: 10, status: "done" },
      { sale_id: saleId, kind: "garage", name: "Garage", sort: 20, status: "done" },
    ])
    .select("id, sort");
  if (error) throw error;
  const roomIds = rooms.sort((a, b) => a.sort - b.sort).map((r) => r.id as string);
  const { data: photos } = await db.from("sale_photos").select("id").eq("sale_id", saleId).order("sort");
  for (const [i, p] of (photos ?? []).entries()) {
    await db
      .from("sale_photos")
      .update({ room_id: roomIds[i < 3 ? 0 : 1] })
      .eq("id", p.id);
  }

  const upload = async (path: string, seed: number) => {
    const { error: e } = await db.storage
      .from("sale-photos")
      .upload(path, await phonePhoto(seed), { contentType: "image/jpeg", upsert: true });
    if (e) throw e;
  };

  const { data: item, error: itemError } = await db
    .from("items")
    .insert({
      sale_id: saleId,
      room_id: roomIds[0],
      title: "Rosewood bureau",
      category: "furniture",
      status: "for_sale",
    })
    .select("id")
    .single();
  if (itemError) throw itemError;
  const itemPath = `${saleId}/items/${item.id}/fixture`;
  await upload(`${itemPath}.jpg`, 7);
  await upload(`${itemPath}-t.jpg`, 7);
  await db.from("item_photos").insert({
    item_id: item.id,
    storage_path: `${itemPath}.jpg`,
    thumb_path: `${itemPath}-t.jpg`,
    width: 1200,
    height: 900,
  });

  const { data: draft, error: draftError } = await db
    .from("items")
    .insert({ sale_id: saleId, room_id: roomIds[0], title: draftTitle, status: "draft" })
    .select("id")
    .single();
  if (draftError) throw draftError;
  const draftPath = `${saleId}/items/${draft.id}/fixture`;
  await upload(`${draftPath}.jpg`, 8);
  await upload(`${draftPath}-t.jpg`, 8);
  await db.from("item_photos").insert({
    item_id: draft.id,
    storage_path: `${draftPath}.jpg`,
    thumb_path: `${draftPath}-t.jpg`,
    width: 1200,
    height: 900,
  });
  return { roomIds, itemId: item.id, draftId: draft.id, draftPhotoPath: draftPath };
}
