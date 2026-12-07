import "server-only";

export interface GeocodeInput {
  street: string;
  suburb: string;
  state: string;
  postcode: string;
}

export type GeocodeResult = { lat: number; lng: number } | null;

/**
 * Server-side geocoding for addresses typed by hand (Places autocomplete supplies
 * coordinates itself). Uses the Google Geocoding API when GOOGLE_MAPS_SERVER_KEY is set.
 * GEOCODER_FAKE=1 (tests/dev only) returns a stable point near Sydney so the flow can be
 * exercised without a key; it is refused in production.
 */
export async function geocodeAddress(a: GeocodeInput): Promise<GeocodeResult> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (key) {
    const address = `${a.street}, ${a.suburb} ${a.state} ${a.postcode}, Australia`;
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", address);
    url.searchParams.set("components", `country:AU|postal_code:${a.postcode}`);
    url.searchParams.set("region", "au");
    url.searchParams.set("key", key);
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { status: string; results: { geometry: { location: GeocodeResult } }[] };
    return body.status === "OK" ? (body.results[0]?.geometry.location ?? null) : null;
  }

  if (process.env.GEOCODER_FAKE === "1") {
    if (process.env.VERCEL_ENV === "production") throw new Error("GEOCODER_FAKE must not be used in production");
    // Deterministic point within ~10 km of Sydney CBD, derived from the postcode.
    const n = Number(a.postcode) || 2000;
    return { lat: -33.87 - ((n * 37) % 100) / 1000, lng: 151.1 + ((n * 53) % 100) / 1000 };
  }

  return null;
}

/**
 * A suburb or postcode typed in the browse filters ("near Marrickville"). Same providers as above.
 * Results are rounded to 2 decimal places: it's a search origin, not an address.
 */
export async function geocodePlace(place: string): Promise<GeocodeResult> {
  const text = place.trim();
  if (!text) return null;
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (key) {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", `${text}, Australia`);
    url.searchParams.set("components", "country:AU");
    url.searchParams.set("region", "au");
    url.searchParams.set("key", key);
    const res = await fetch(url, { next: { revalidate: 60 * 60 * 24 } });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      status: string;
      results: { geometry: { location: { lat: number; lng: number } } }[];
    };
    const loc = body.status === "OK" ? body.results[0]?.geometry.location : null;
    return loc ? { lat: Math.round(loc.lat * 100) / 100, lng: Math.round(loc.lng * 100) / 100 } : null;
  }
  if (process.env.GEOCODER_FAKE === "1") {
    if (process.env.VERCEL_ENV === "production") throw new Error("GEOCODER_FAKE must not be used in production");
    // Fixed point in Marrickville, so tests can rely on it.
    return { lat: -33.91, lng: 151.16 };
  }
  return null;
}
