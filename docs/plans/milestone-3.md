# Milestone 3 — Discovery

Spec sections: "Membership tiers and permissions", "Discovery: map, search, filters and alerts", "Sharing, social graphics and signage" (share buttons, OG tags, add to calendar), "Privacy, safety", "Non-functional requirements" (SEO).

## Acceptance criteria

- [x] Guests never receive the street address or unblurred photos in any HTML or API response
- [x] Address appears for signed-in users exactly at reveal time

Status: both pass. `tests/e2e/discovery.spec.ts` scans every guest-facing page (HTML and RSC payload), the OG/Twitter images, sitemap, .ics, and direct REST/Storage calls with the anon key, and checks every image a guest gets is the 48 px server-blurred cover. The reveal test reloads a sale page once a second across a reveal time set 20 s ahead: hidden before, shown on the first load after (within 3 s). `supabase/tests/30_discovery.sql` checks the boundary to the microsecond. Playwright runs on the Android and desktop projects here; iPhone (WebKit) in CI only.

## Scope

In: public sale pages with tier and time gating, fuzzed locations, map + list, filters, keyword search, saved sales and "My weekend", add to calendar (.ics + Google Calendar link), share buttons, directions after reveal, Open Graph / Twitter tags, schema.org `Event` markup, sitemap.

Deferred, because the data doesn't exist yet:

- Catalogue: "Has catalogue" filter, "most items" sort, "Full catalogue" badge, item search for paid members → M4.
- Saved searches and alerts → M7 (needs the cron jobs and notifications).
- Weekend planner (paid: booked slots in time order with travel time) → after M6, because it is built from bookings. M3 builds "My weekend" with saved sales grouped by day.
- "Slots available" filter: M3 filters on "booked entry times offered"; M6 makes it capacity-aware.
- `share_events` and seller stats → M7. Share links already carry `?ref=<channel>`.

## Membership tier before M5

`public.member_tier()` returns `guest`, `free` or `paid` for the caller. Today: `guest` when signed out; `paid` when signed in and `founding_until` (app setting) is today or later in Sydney; otherwise `free`. M5 adds the subscription check inside this one function, so every policy and view that uses it picks up real memberships.

## Database (`…_discovery.sql`)

- **`public_sales` view**: the only way anyone other than the owner/admin reads a sale. Runs with the view owner's rights (sales RLS stays closed to guests), `select` only. Rows: approved sales (`scheduled`/`live`/`ended`) whose last day closed less than 30 days ago. Columns are gated by caller and `now()`:
  - Everyone: title, type, description, highlights, categories, suburb, state, postcode, dates and hours, payment methods, pricing style, access flags, trailer, members' hour, booked entry and walk-in flags, photo count, `reveal_at`, `phase` (upcoming / open / between days / ended).
  - Signed in: display name, house rules, wet weather, fuzzed point (lat/lng), cover photo path.
  - Signed in **and** `reveal_at <= now() < last close`: street, exact lat/lng, parking notes, access notes, large item pickup (free text that often names the street).
  - `reveal_at` = first day's opening − `address_reveal_hours`.
- **`public_sale_photos(sale_id)`**: photo paths for signed-in callers on a public sale; empty for guests.
- **`search_sales(...)`**: keyword, date range, open now, distance (5/10/25/50 km), type, categories, payment, booked entry, walk-ins, access; sort soonest / nearest / newest. Reads `public_sales` for gating. Distance always uses the **fuzzed** point, rounded to whole km. Returns ids, distance and rank; the app then reads the rows from `public_sales`.
- `sales.search_tsv`: generated column (English stemming; title A, highlights + categories B, description C) with a GIN index, plus trigram index on title for typos.
- **`saved_sales`**: owner-only RLS; only public sales can be saved; free members up to `saved_sales_free_limit` (10, app setting; 3 from decision 63), paid unlimited (trigger).
- `member_tier()` as above.

## App

- `/sales`: list + map (toggle on mobile, split on desktop). Filters in a plain GET form, so they work before JavaScript loads and every view is a shareable URL. Search box, sort, "use my location" or a suburb for distance. `/search?q=` redirects here.
- Map: Google Maps JS + marker clustering when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set. Signed-in users see 600 m circles before reveal and exact pins after. Guests get a sign-in prompt instead of a map, as promised to sellers in the M2 privacy preview ("only the suburb"). Without a key the map view explains it's unavailable and the list still works.
- Sale card: cover (blurred for guests), title, suburb, distance, dates, highlight chips, badges (Members' hour, Trailer needed), heart.
- `/sales/[slug]`: gallery (guests: one blurred image, rest hidden), dates and hours, entry summary, address or reveal-time notice, map, buyer information, share, add to calendar and directions (signed in only, directions after reveal), JSON-LD `Event` without street address. Owner sees a "this is how buyers see your sale" note.
- Guest cover image: `/api/sales/[id]/cover` returns a tiny, heavily blurred JPEG made by sharp from the private file. The original bytes are never sent to guests. OG/Twitter image is a generated card (title, suburb, dates over the blurred cover) via `next/og`.
- `/api/calendar/[id].ics` (signed in): one event per day, sale page URL, address only if already revealed for that user. Google Calendar links per day.
- Saved sales: heart button (server action), "My weekend" at `/me/weekend` grouped by sale day.
- Home: search bar, "This weekend" list, link to the map, sign-up prompt for guests.
- `sitemap.xml` of upcoming sales.

## Tests

- SQL: guests see no street/coordinates/photo paths before or after reveal; signed-in boundary at exactly `reveal_at` (transaction-fixed `now()`); hidden again after the sale ends; drafts/in-review/rejected never public; the view is read-only; search filters, distance uses the fuzzed point; saved-sales RLS, public-only and the free limit; `member_tier()` with `founding_until`.
- Vitest: filter parsing, "this weekend / today / next 7 days" ranges in Sydney time with a fake clock, reveal-time wording, .ics output (escaping, UTC, no address before reveal), Google Calendar link, share URLs.
- Playwright: both acceptance criteria (scanning HTML, RSC payloads, OG image, .ics, sitemap and direct REST calls with the anon key for the street and for storage URLs; waiting across a reveal time set a few seconds ahead), browse/filter/search, save → My weekend, add to calendar.
