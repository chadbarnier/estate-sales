# Handoff: end of Milestone 3, start of Milestone 4

Paste this into a new chat to continue. Read in this order:

1. This file.
2. `CLAUDE.md` (working rules).
3. `docs/SPEC.md`, the product spec and **source of truth**. Don't edit it; record choices in `DECISIONS.md`.
4. `docs/DECISIONS.md`: 45 numbered decisions where the spec was silent or the environment forced a choice.
5. `docs/plans/milestone-1.md` to `milestone-3.md`, the plan and status for each finished milestone.

Branch: `claude/cool-pasteur-a9krz3` on `chadbarnier/estate-sales`. `main` has only the create-next-app commit; nothing has been merged yet.

## Where things stand (7 Dec 2026)

| Milestone                               | Status                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| 1. Foundations                          | Done. Criteria ticked in `docs/plans/milestone-1.md`.                                   |
| 2. Seller onboarding and listing wizard | Done. Criteria ticked in `docs/plans/milestone-2.md`.                                   |
| 3. Discovery                            | **Done.** Criteria ticked in `docs/plans/milestone-3.md`.                               |
| 4. Catalogue and keep list              | **Next.** Write `docs/plans/milestone-4.md` first, and agree wireframes with the owner. |
| 5. Memberships (Stripe)                 | Not started.                                                                            |
| 6. Entry queue (booking, door mode)     | Not started.                                                                            |
| 7. Notifications, share kit, sale day   | Not started.                                                                            |

The spec has **7 milestones**. Admin user management, sales list, reports, partners, settings and metrics pages aren't assigned to any milestone. They're listed under "Not yet built" below; decide with the owner where they go. Decision 21 says "M8" for admin take-down; read that as "admin work still to place".

Verified at the end of M3:

- Lint, typecheck and Prettier.
- 103 Vitest tests.
- Production build.
- SQL tests on real Supabase and on plain Postgres with `--stub`.
- Playwright on the `android` and `desktop` projects: **36 passed, 6 skipped on purpose** (tests that run on one device only).

The `iphone` (WebKit) project runs in CI only, because the WebKit download is blocked in the cloud sandbox.

## Owner answers so far

- Launch city: **Sydney** (`launch_city`, `launch_bbox`, `launch_timezone` in `app_settings`).
- Founding period: **6 months** from launch (`founding_period_months = 6`). `founding_until` stays empty until a launch date is set.
- Item prices: **not required** (matters for M4).
- Happy with the M3 privacy choices: decisions 30–45, summarised in "Who sees what" below.

## Waiting on the owner

None of these block M4.

1. **Design direction.** The owner is collecting inspiration: sites or apps they like, brand feel, any logo, colours or fonts. Agreed process:
   - The look (colours, type, logo) lives in one theme, `src/app/globals.css` plus shadcn tokens, so restyling stays cheap at any point.
   - Layout and flow are expensive to change later, so **show rough wireframes before building each big screen**: the M4 catalogue manager and camera quick-add, the M6 booking and ticket screens, and door mode.
   - The owner would also like **screenshots of every built screen** (phone and desktop), seeded with realistic sales, as one page. Not done yet. A good first task, or do it alongside the M4 wireframes.
2. Product name. It's `NEXT_PUBLIC_APP_NAME`, placeholder "Estate Sales".
3. Who signs the condolence cards.
4. Go-ahead for Twilio (paid) as the Supabase Auth SMS provider. Until then `NEXT_PUBLIC_SMS_VERIFY=false`.
5. Google Maps keys: a browser key (**Maps JavaScript API + Places API (New)**) and a server key (Geocoding). Without them:
   - Address entry is manual.
   - `/sales` shows no map; the list works.
   - "Near a suburb" distance is off; "use my location" still works.
   - **The map code is written but has never run against real Google Maps.** Test it as soon as there's a key.
6. Resend API key and a verified sending domain. Without a key, emails are logged to `notifications`, not sent.
7. Launch date.
8. Rate limiting for auth, booking and search (spec NFR) needs a service such as Upstash. Ask before adding it, because it's another service.

## Who sees what (M3 privacy model)

| Data                                                            | Guest                          | Signed in, before reveal             | Signed in, reveal → sale ends | After the sale ends   |
| --------------------------------------------------------------- | ------------------------------ | ------------------------------------ | ----------------------------- | --------------------- |
| Title, description, highlights, categories, dates, suburb       | Yes                            | Yes                                  | Yes                           | Yes (page up 30 days) |
| Payment, pricing, access flags, trailer, entry flags            | Yes                            | Yes                                  | Yes                           | Yes                   |
| Photos                                                          | One 48 px server-blurred cover | All (signed URLs)                    | All                           | All                   |
| Family display name, house rules, wet weather                   | No                             | Yes                                  | Yes                           | Yes                   |
| Map                                                             | No map, sign-up prompt         | 600 m circle around the fuzzed point | Exact pin                     | Circle                |
| Street, exact lat/lng, parking, access notes, large-item pickup | No                             | No                                   | **Yes**                       | No                    |
| Distance in search                                              | To the fuzzed point, whole km  | Same                                 | Same                          | n/a (not listed)      |

- `reveal_at` = first day's opening − `address_reveal_hours` (24, 48 or 72).
- Owners and admins read the raw tables through RLS. Everyone else reads only through `public_sales`.
- Link previews (OG and Twitter images), JSON-LD, the sitemap and metadata use guest-level fields only.

## Hosted setup still to do (GitHub, Vercel, Supabase)

- **Supabase (hosted)**:
  - Create a project in Sydney (`ap-southeast-2`).
  - `npx supabase link`, then `npx supabase db push`. The M3 migration inserts its own new settings.
  - Run `supabase/seed.sql` once for the original `app_settings` rows.
  - Auth settings:
    - Site URL plus redirect URLs (production and `https://*.vercel.app/**`).
    - Copy the email templates from `supabase/templates/*.html`.
    - Turn **Phone confirmations ON** if SMS is enabled.
    - Add the Google provider when ready.
  - Make yourself admin: `npm run make-admin -- you@example.com`, with `.env.local` pointed at the hosted project.
- **Vercel**:
  - Import the repo. The preset is Next.js and no build settings need changing.
  - Add the env vars from `.env.example` for Production and Preview. Never set `GEOCODER_FAKE` on Production.
  - Sentry vars only if wanted.
  - Plan: Vercel Pro is needed for the 5-minute cron (M7).

## Running it locally (what worked in the cloud sandbox)

```bash
npm ci
# Docker: in a fresh cloud container start it first: `service docker start` (or `dockerd &`).
SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN=local-dev npx supabase start \
  -x realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta
# Copy the printed URL and keys into .env.local (see .env.example), plus for local testing:
#   GEOCODER_FAKE=1  NEXT_PUBLIC_SMS_VERIFY=true
#   NEXT_PUBLIC_SUPPORT_PHONE="1800 000 000"  NEXT_PUBLIC_SUPPORT_EMAIL=help@example.com
npm run dev                      # or: npm run build && npm start
```

Tests:

```bash
npm run lint && npm run typecheck && npm test && npm run format:check
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:test
# Plain Postgres + PostGIS (no Docker). In a fresh container:
#   apt-get install -y postgresql-16-postgis-3 && service postgresql start
#   su postgres -c "psql -c \"alter user postgres password 'postgres'\""
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/estate_test npm run db:test:stub
npm run build
set -a; source .env.local; set +a
E2E_AUTH=1 PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --project=android --project=desktop --trace off
```

- Mailpit (local email inbox): http://127.0.0.1:54324.
- Test SMS number: `0491 570 006`, code `123456` (`test_otp` in `config.jsonc`).
- After changing `supabase/config.jsonc`: `supabase stop`, then `supabase start`.
- After a migration: `npm run db:reset`, then `npm run db:types`. The generated file is oddly formatted and is excluded from Prettier; that's expected.
- Playwright reuses a running server on :3000. **Rebuild and `pkill -f next-server`** after code changes, or the tests hit the old build.

## Architecture in one screen

- **Next.js 15 App Router**:
  - Server Components and server actions throughout.
  - Tailwind v4 and shadcn/ui (`src/components/ui`).
  - Serwist PWA, which caches static assets only (decision 11).
  - Sentry, which collects no personal data.
- **Supabase**:
  - Postgres 17 with PostGIS and pg_trgm, both in the `extensions` schema.
  - RLS on every table, with policies in the same migration as the table.
  - Security definer functions for every status change.
  - Triggers protect system columns.
- **Migrations**:
  - `…_foundations.sql`: profiles, roles, `app_settings`, `admin_audit`.
  - `…_sellers_and_listings.sql`: `seller_profiles`, `sales`, `sale_days`, `sale_photos`, `care_tasks`, `sale_reviews`, `notifications`, and the submit and review functions.
  - `…_discovery.sql`:
    - `member_tier()`, the `public_sales` view, `is_public_sale()`, `public_sale_photos()` and `search_sales()`.
    - `sales.search_tsv`, a generated full-text column with English stemming, plus a trigram index.
    - `saved_sales`, plus the free-member limit trigger.
- **Auth**: `src/lib/auth.ts` has `getCurrentUser`, `requireUser` and `requireAdmin`. `requireAdmin` returns a 404, not a 403. Call it in every protected page **and** action.
- **Discovery code**:
  - `src/lib/discovery/`:
    - `filters.ts`: URL to filters, and date ranges. Pure functions.
    - `format.ts`: display helpers and the `PublicSale` type.
    - `calendar.ts`: .ics, Google Calendar and directions links.
    - `share.ts`: share links with `?ref=`.
    - `queries.ts`: server-only database calls.
  - Components: `src/components/discovery/`.
  - Blurred covers: `src/lib/photos/cover.ts` and the `/api/sales/[id]/cover` route.
  - Maps: `src/lib/maps/load.ts`, the one Google script loader, shared with the wizard's address field.
- **Photos**:
  - Private bucket. Only the server writes to it, and pages read photos through signed URLs.
  - Uploads are re-encoded with sharp, which strips EXIF and GPS.
- **Time**:
  - Sale-local times are converted to `timestamptz` in SQL using the sale's timezone.
  - `src/lib/time.ts` has the display helpers.
  - Clock in tests:
    - **SQL tests** rely on `now()` being fixed for the whole transaction.
    - **Vitest** pins the clock with `vi.setSystemTime` or passes `now` into the function.
- **Email**: `src/lib/email/send.ts` uses Resend and React Email. Every send is recorded in `notifications`.
- **Forms**: `StepForm` wraps the multi-step forms. The browse filters are a plain GET form, on purpose (decision 39).
- **Seller copy**: goes through `sellerCopy(key, mode)`. Bereavement mode allows no exclamation marks and no urgency words, and a unit test enforces it.

## Routes built so far

- **Public**: `/`, `/sales` (list and map, filters), `/sales/[slug]` (plus `opengraph-image` and `twitter-image`), `/search` (redirects to `/sales?q=`), `/sell`, `/login`, `/signup`, `/sitemap.xml`, `/robots.txt`.
- **Buyer**: `/me`, `/me/weekend`.
- **Seller**: `/seller`, `/seller/onboarding/[step]`, `/seller/sales/new`, `/seller/sales/[id]/edit/[step]`.
- **Admin**: `/admin`, `/admin/review`, `/admin/review/[id]`, `/admin/care`.
- **API**: `/api/sales/[id]/cover` (guest blurred cover), `/api/calendar/[id].ics` (members only), plus the auth routes.

## Not yet built

- **From M3 scope, deferred** (decision 42):
  - Catalogue filter, "most items" sort and "Full catalogue" badge → M4.
  - Saved searches and alerts → M7.
  - Weekend planner → after M6.
  - Capacity-aware "slots available" → M6.
- **Performance follow-up** (decision 43): add a ~600 px card image on upload before launch.
- **Unassigned admin pages**:
  - `/admin/users`: search, strikes, suspend, read-only impersonation.
  - `/admin/sales`: includes cancelling on the seller's behalf.
  - `/admin/reports`, plus a report button on sales and items.
  - `/admin/partners`, `/admin/settings`, metrics.
- **Seller guide**: `/guide/*` (M7).
- **Buyer pages**: `/how-it-works`, `/membership` (M5).
- **Status cron**: `sales.status` never becomes `live`/`ended` yet. Public pages compute the phase from dates (decision 37); the M7 cron should update the column.

## Milestone 4 (Catalogue and keep list) starting points

- Spec sections: "Item catalogue and keep list"; seller helpers under "User roles"; routes `/seller/sales/[id]/catalogue`, `/seller/sales/[id]/helpers`, `/invite/[token]`, `/sales/[slug]/items/[id]`.
- Acceptance criteria:
  - Keep items never appear to anyone but the seller and helpers.
  - Paid vs free catalogue windows are enforced server-side.
- Data model: spec tables `items`, `item_photos`, `sale_helpers`.
- **Follow the M3 pattern**: closed tables, plus a `public_items` view (named in the spec) that gates by `member_tier()` and the clock:
  - Paid members see items from publish (up to 7 days before the sale).
  - Free members see them 48 h before opening.
  - Guests see the item count and category totals only.
  - Keep items are never shown.
- Settings that already exist: `catalogue_public_hours` (48) and `paid_catalogue_max_days` (7).
- **Helpers change ownership checks**:
  - `owns_editable_sale()` and `can_read_sale()` (M2 migration) currently check `owner_id` only.
  - Helpers may edit the listing and catalogue but not delete the sale or change ownership.
  - Extend those functions carefully and add SQL tests.
- **Item photos**: same pipeline as sale photos, with guest blurring. Item photos probably shouldn't be shown to guests at all, since guests see "count and category totals only".
- **Paid catalogue search across sales**: extend `search_sales` or add `search_items`, reading `public_items`.
- The listing wizard has no "Catalogue" step yet. Add it to `WIZARD_STEPS` in `src/lib/listing/steps.ts` (spec order: after Photos, before Buyer information); the catalogue manager itself is its own route.
- `seller_profiles.helpers_expected` records the onboarding answer (decision 23).
- **Before coding**: write `docs/plans/milestone-4.md` and show the owner wireframes of the catalogue manager (camera quick-add, swipe-through drafts, bulk actions, keep-list checklist).

## Gotchas learned the hard way

- `sales.cover_photo_id` is a second foreign key to `sale_photos`, so embeds must say `sale_photos!sale_photos_sale_id_fkey(...)`.
- Magic links for brand-new users use `type=email` (not `magiclink`) in `/auth/confirm`.
- React resets action forms automatically. `StepForm` submits through `onSubmit` with `startTransition`.
- `"use server"` files may only export async functions. Constants go in `src/lib/...`.
- The Next.js route announcer is also `role="alert"`, so tests scope alerts to `getByRole("main")`.
- `pkill -f next-server` stops a stale production server; `pkill -f "next start"` doesn't.
- Sentry v11: `withSentryConfig` comes from `@sentry/nextjs/config`.
- Unquoted values with spaces in `.env.local` break `source .env.local`.
- **New in M3:**
  - Inside a **security definer** function or trigger, `current_user` is the function owner, not `authenticated`. Check the caller with `auth.uid()` instead.
  - `public_sales` must stay select-only: `revoke all` then `grant select`. Supabase grants every new view to `anon` and `authenticated` by default.
  - Comparing with `auth.uid()` gives NULL for guests; wrap it in `coalesce(..., false)` where a boolean is needed.
  - `ts_rank` lives in `pg_catalog`; trigram functions are under `extensions.`.
  - `en-AU` date formats put a comma after the weekday ("Sat, 12 Dec").
  - When checking responses for leaks, also check the **RSC payload** (request with header `RSC: 1`). Don't search for the secret itself in the page, because the results line echoes the query back.
  - A cloud container may come up without Docker or PostGIS running; see "Running it locally".
