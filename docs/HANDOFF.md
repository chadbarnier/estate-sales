# Handoff: Milestone 5 (Memberships), planned and wireframed, ready to build

Paste this into a new chat to continue. Read in this order:

1. This file.
2. `CLAUDE.md` (working rules).
3. `docs/SPEC.md`, the product spec and **source of truth**. Don't edit it; record choices in `DECISIONS.md`.
4. `docs/DECISIONS.md`: 64 numbered decisions where the spec was silent or the environment forced a choice.
5. `docs/plans/milestone-1.md` to `milestone-4.md`, the plan and status for each finished milestone.
6. **`docs/plans/milestone-5.md`** (the M5 plan) and **`docs/legal/refund-policy.md`** (refund policy draft; its numbers become settings).

Branch: `claude/zen-mendel-f1jpi3` (M1–M3 were on `claude/cool-pasteur-a9krz3`) on `chadbarnier/estate-sales`. `main` has only the create-next-app commit; nothing has been merged yet.

## Where things stand (7 Dec 2026)

| Milestone                               | Status                                                                              |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| 1. Foundations                          | Done. Criteria ticked in `docs/plans/milestone-1.md`.                               |
| 2. Seller onboarding and listing wizard | Done. Criteria ticked in `docs/plans/milestone-2.md`.                               |
| 3. Discovery                            | Done. Criteria ticked in `docs/plans/milestone-3.md`.                               |
| 4. Catalogue and keep list              | **Done** as a room walkthrough (owner's redirect). See `docs/plans/milestone-4.md`. |
| 5. Memberships (Stripe)                 | **Next.** Plan and wireframes done; not built. See "Milestone 5" below.             |
| 6. Entry queue (booking, door mode)     | Not started.                                                                        |
| 7. Notifications, share kit, sale day   | Not started.                                                                        |

The spec has **7 milestones**. Admin user management, sales list, reports, partners, settings and metrics pages aren't assigned to any milestone. They're listed under "Not yet built" below; decide with the owner where they go. Decision 21 says "M8" for admin take-down; read that as "admin work still to place".

Verified at the end of M4:

- Lint, typecheck and Prettier.
- 120 Vitest tests.
- Production build.
- SQL tests on real Supabase (`npm run db:test`), including `40_walkthrough.sql`.
- Playwright on the `android` and `desktop` projects: **39 passed, 9 skipped on purpose** (tests that run on one device only).

The `iphone` (WebKit) project runs in CI only, because the WebKit download is blocked in the cloud sandbox.

## Owner answers so far

- Launch city: **Sydney** (`launch_city`, `launch_bbox`, `launch_timezone` in `app_settings`).
- Founding period: **6 months** from launch (`founding_period_months = 6`). `founding_until` stays empty until a launch date is set.
- Item prices: **not required** (matters for M4).
- Happy with the M3 privacy choices: decisions 30–45, summarised in "Who sees what" below.
- M4: **room-by-room walkthrough instead of item-by-item listing** (decision 46); 5 photos across 2+ rooms; not-for-sale things have a public label and a private family note; a pricing questionnaire at the end; the item manager is parked. Wireframes and copy approved: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq.

## Waiting on the owner

None of these block building M5 with the fake billing provider.

0. **Decision 59**: tell us when to stop reviewing new listings (the owner suggested after the first 30 to 50 sales); a settings switch will be added then.
1. **M5 wireframes** (canvas page "Memberships (M5)", same link as M4): the owner reviewed them on 7 Dec, said they "all look pretty good", and asked for two changes, both made (decisions 63, 64). Confirm a final go-ahead at the start of the next chat.
   - **Refund policy draft** `docs/legal/refund-policy.md`: review its "Still to decide" list; needs a lawyer before launch.
   - **Promo codes**: confirm the approach in the M5 plan (none at launch; partner, sale and goodwill codes later, free months only).
   - Stripe account, ABN and GST registration: not set up (7 Dec). Not needed to build M5 (decisions 60, 61).

2. **Design direction.** The owner is collecting inspiration: sites or apps they like, brand feel, any logo, colours or fonts. Agreed process:
   - The look (colours, type, logo) lives in one theme, `src/app/globals.css` plus shadcn tokens, so restyling stays cheap at any point.
   - Layout and flow are expensive to change later, so **show rough wireframes before building each big screen**: the M5 membership and checkout screens, the M6 booking and ticket screens, and door mode.
   - The owner would also like **screenshots of every built screen** (phone and desktop), seeded with realistic sales, as one page. Not done yet. A good first task, or do it alongside the M4 wireframes.
3. Product name. It's `NEXT_PUBLIC_APP_NAME`, placeholder "Estate Sales".
4. Who signs the condolence cards.
5. Go-ahead for Twilio (paid) as the Supabase Auth SMS provider. Until then `NEXT_PUBLIC_SMS_VERIFY=false`.
6. Google Maps keys: a browser key (**Maps JavaScript API + Places API (New)**) and a server key (Geocoding). Without them:
   - Address entry is manual.
   - `/sales` shows no map; the list works.
   - "Near a suburb" distance is off; "use my location" still works.
   - **The map code is written but has never run against real Google Maps.** Test it as soon as there's a key.
7. Resend API key and a verified sending domain. Without a key, emails are logged to `notifications`, not sent.
8. Launch date.
9. Rate limiting for auth, booking and search (spec NFR) needs a service such as Upstash. Ask before adding it, because it's another service.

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

- **Public**: `/`, `/sales` (list and map, filters; paid members also get standout item results), `/sales/[slug]/items/[itemId]` (members), `/sales/[slug]` (plus `opengraph-image` and `twitter-image`), `/search` (redirects to `/sales?q=`), `/sell`, `/login`, `/signup`, `/sitemap.xml`, `/robots.txt`.
- **Buyer**: `/me`, `/me/weekend`.
- **Seller**: `/seller`, `/seller/onboarding/[step]`, `/seller/sales/new`, `/seller/sales/[id]/edit/[step]` (steps include `rooms` and `pricing`), `/seller/sales/[id]/rooms/[roomId]` (plus `/items/[itemId]` and `/not-for-sale`), `/seller/sales/[id]/helpers`, `/invite/[token]`.
- **Admin**: `/admin`, `/admin/review`, `/admin/review/[id]`, `/admin/care`.
- **API**: `/api/sales/[id]/cover` (guest blurred cover), `/api/calendar/[id].ics` (members only), plus the auth routes.

## Not yet built

- **From M3 scope, deferred** (decision 42):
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

## Milestone 4 in one screen (built)

- **Seller flow**: Basics → Dates → Location → Entry → **Rooms and photos** → **Pricing** → Buyer information → Review. Rooms step: "which rooms?" → photo tips → checklist → each room (wide photos, optional standout items named by tag, "anything not for sale?"). Code: `src/components/wizard/steps/rooms-step.tsx`, `src/app/seller/sales/[id]/rooms/`, `src/app/seller/sales/walkthrough-actions.ts`, `src/lib/walkthrough/` (rooms, tags).
- **Pricing**: `src/lib/listing/pricing.ts` (styles, suggested discounts, buyer sentences), `pricingSchema`, `savePricing`.
- **Helpers**: `src/app/seller/sales/helper-actions.ts`; invite tokens are random, emailed, stored only as a sha256 hash. Helpers edit; only the owner submits, withdraws, invites or deletes.
- **Database**: `supabase/migrations/20261208000000_walkthrough.sql` (`sale_rooms`, `items`, `item_photos`, `sale_helpers`, `public_items`, `public_rooms`, `public_item_photos`, `public_catalogue_summary`, `search_items`, pricing columns). Keep items: only `public_label` is ever exposed.
- **Buyer side**: "Room by room" on the sale page (`src/components/discovery/room-by-room.tsx`), item pages, "Full catalogue" badge (20+), "Standout items listed" filter, "Most standout items" sort.
- **Parked**: the item-by-item catalogue manager (swipe editor, bulk actions). Sale-day "mark sold" screen is M7 (a button exists on each item page).

## Milestone 5 (Memberships): where to start

**State (7 Dec 2026):** plan written, wireframes drawn and reviewed, refund policy drafted. **No M5 code yet.** Last commit `e31b223`; the only M5 change in code is the saved-sales limit migration (below).

**Read first:** `docs/plans/milestone-5.md` (design, considerations table, Stripe switch-over checklist, promo codes), `docs/legal/refund-policy.md`, decisions 60–64.

**Owner decisions so far:**

- **No Stripe account yet** (decision 60). Build a `BillingProvider` interface with a `fake` provider (default; test checkout and portal at `/billing/test/*`, every screen marked "Test mode: no real payment is taken") that sends Stripe-shaped, signed events to the real `POST /api/stripe/webhook`. Write the `stripe` provider with the `stripe` npm package (free, no account) but leave it off (`BILLING_PROVIDER=stripe` later). Refuse `fake` on production unless `BILLING_FAKE_ALLOWED=1`.
- **No ABN or GST registration** (decision 61): `gst_registered` setting, false. Prices read "A$8 a month" / "A$79 a year" with no GST wording; receipts, not tax invoices.
- **Refunds** (decision 62): monthly no part-months; annual full refund within 14 days of any charge (renewals too); ACL remedies; unused annual refunded when a member dies; hardship case by case. Settings: `trial_days` 14, `trial_reminder_days` 3, `annual_refund_window_days` 14, `renewal_reminder_days` 14, `price_change_notice_days` 30.
- **Free accounts save 3 sales** (decision 63). Done: migration `20261209000000_saved_sales_free_limit.sql`, `/me/weekend` fallback. The SQL trigger's fallback is still 10 (the setting row always exists).
- **Plan changes: monthly → yearly only** (decision 64). Our own "Switch to yearly" button; Stripe prorates (credit for unused days, charge the rest now, year starts that day). The fake provider copies that sum. No yearly → monthly; Stripe portal plan switching is turned off when live.
- **Promo codes**: approach proposed in the plan (none at launch; partner, sale and goodwill codes later, free months only, one per account, replaces the trial). **Owner hasn't confirmed yet.**
- Listings still need admin approval (decision 59), possibly only for the first 30–50 sales.

**Still open with the owner** (ask, don't block): final wireframe go-ahead; refund "still to decide" list (pro-rata annual refunds after 14 days, keep prices once GST-registered); promo code approach; lawyer review before launch.

**Wireframes:** https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq, page "Memberships (M5)" (artifact slug `c3c22c01-8914-43e1-ad16-08528d49d0b4`; boards are `project/*.dc.html` plus `project/canvas.json`). 12 screens: 1 Membership plans · 2 Checkout (test) · 3 Welcome · 4 Founding period ended offer · 5 Your account: membership · 6 Manage membership (yearly member: update card, receipts, cancel; monthly members also see "Switch to yearly") · 6b Switch to yearly with proration · 7 Cancelled (2 taps, "Keep my membership" undoes it) · 8 Payment failed, 7-day grace banner · 9 Upgrade prompts (standout items, item search, 3 saved sales, members' hour) · 10 Admin billing and refunds · 11 Admin promo codes. Build to these; copy on them is the proposed copy.

**Suggested build order:**

1. `docs/plans/milestone-5.md`: tick off design, add a short build checklist.
2. Migration: `subscriptions` (spec columns + `provider`, `trial_end`, `cancel_at_period_end`, `grace_until`, hashed `card_fingerprint`), `billing_events` (event id, idempotency), `promo_codes`, `profiles.founding_offer_seen_at`, the settings above plus `plan_monthly_cents` 800, `plan_annual_cents` 7900, `payment_grace_days` 7. RLS: users read their own subscription; only the service role writes. Update `member_tier()` (founding, or `trialing`/`active`, or `past_due` with `grace_until` in the future). SQL tests with a fixed `now()`.
3. `src/lib/billing/`: `BillingProvider` interface, `fake` and `stripe` implementations, event handler (idempotent, re-reads the subscription, ignores stale updates). Vitest for event handling, ordering, proration sum, trial-once rule.
4. Routes: `POST /api/stripe/checkout`, `/portal`, `/webhook`; `/billing/test/checkout` and `/billing/test/portal` (with the test tools: declined card, end trial, renew, payment fails, refund).
5. Screens: `/membership`, welcome, `/me` membership card and grace banner, cancel flow, switch to yearly, founding offer, upgrade prompts in the existing locked states, `/refunds` page (Part 1 of the policy), admin billing and promo code pages.
6. Emails through `sendEmail`: welcome, trial ending (3 days), renewal reminder (14 days), payment failed, cancelled, refund issued.
7. Playwright: subscribe (fake) → paid features appear within a minute; cancel in ≤2 clicks from `/me`; payment fails → banner → grace ends → free; monthly → yearly. Then stop, summarise, list spec questions.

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
- **New in M4:**
  - Server components can't pass functions to client components (e.g. a `goTo` callback); pass strings.
  - A `<form>` inside a `<p>` breaks hydration; use a `<div>`.
  - PostgREST `insert().select().order()` fails ("column does not exist"); sort in JS.
  - Test fixtures' sale highlights ("Teak sideboard") show on the sale page; don't reuse them as item names in leak checks.
  - When scanning for a keep item, its id is in the URL you request, so it echoes back; scan for the note and photo path.
