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
