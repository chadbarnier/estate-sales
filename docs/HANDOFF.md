# Handoff: Milestone 5 (Memberships) built; next is Milestone 6 (Entry queue)

Paste this into a new chat to continue. Read in this order:

1. This file, then **`docs/TODO.md`** (the working to-do list and the review of M1–M5).
2. `CLAUDE.md` (working rules).
3. `docs/SPEC.md`, the product spec and **source of truth**. Don't edit it; record choices in `DECISIONS.md`.
4. `docs/DECISIONS.md`: 79 numbered decisions where the spec was silent or the environment forced a choice.
5. `docs/plans/milestone-1.md` to `milestone-5.md`, the plan and status for each finished milestone.
6. `docs/legal/refund-policy.md` (refund policy draft, waiting for legal review; its numbers are settings).

Branch: `claude/amazing-mayer-v2ti3w` (M5; M4 planning was on `claude/zen-mendel-f1jpi3`, M1–M3 on `claude/cool-pasteur-a9krz3`) on `chadbarnier/estate-sales`. `main` has only the create-next-app commit; nothing has been merged yet.

## Where things stand (8 Dec 2026)

| Milestone                               | Status                                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundations                          | Done. Criteria ticked in `docs/plans/milestone-1.md`.                                                                      |
| 2. Seller onboarding and listing wizard | Done. Criteria ticked in `docs/plans/milestone-2.md`.                                                                      |
| 3. Discovery                            | Done. Criteria ticked in `docs/plans/milestone-3.md`.                                                                      |
| 4. Catalogue and keep list              | **Done** as a room walkthrough (owner's redirect). Keep list removed 8 Dec (decision 79). See `docs/plans/milestone-4.md`. |
| 5. Memberships (Stripe)                 | **Done** with the test billing provider. See `docs/plans/milestone-5.md`.                                                  |
| 6. Entry queue (booking, door mode)     | **Next.** Not started; show wireframes before building.                                                                    |
| 7. Notifications, share kit, sale day   | Not started.                                                                                                               |
| 8. Admin, privacy and launch readiness  | Not started. Added 8 Dec (decision 77): admin pages, reports, account deletion, privacy pages, rate limits.                |

The spec has 7 milestones. On 8 Dec the owner asked us to place the unassigned work, so there is now an **M8, Admin, privacy and launch readiness** (decision 77): the admin pages (users, sales, reports, partners, settings, metrics), the report button, "Delete my account", privacy and terms pages, data retention and rate limits. Full list in `docs/TODO.md`.

**Review of M1–M5 (8 Dec):** every acceptance criterion passes locally, and the agreed scope is built apart from a few small items. The main risk is what has never run for real: **CI has never run on this work** (it only runs on `main` and on PRs, and nothing has been merged), so iPhone tests have never run, and nothing is deployed. Also: deleting a user currently deletes their payment records too (fix before real payments). All gaps, with owners, are in `docs/TODO.md`.

Verified at the end of M5:

- Lint, typecheck and Prettier.
- 142 Vitest tests.
- Production build.
- SQL tests on real Supabase (`npm run db:test`), including `50_memberships.sql`. (`db:test:stub` wasn't run this time.)
- Playwright on the `android` and `desktop` projects: **53 passed, 9 skipped on purpose** (tests that run on one device only).

The `iphone` (WebKit) project runs in CI only, because the WebKit download is blocked in the cloud sandbox.

## Owner answers so far

- Launch city: **Sydney** (`launch_city`, `launch_bbox`, `launch_timezone` in `app_settings`).
- Founding period: **6 months** from launch (`founding_period_months = 6`). `founding_until` stays empty until a launch date is set.
- Item prices: **not required** (matters for M4).
- Happy with the M3 privacy choices: decisions 30–45, summarised in "Who sees what" below.
- M4: **room-by-room walkthrough instead of item-by-item listing** (decision 46); 5 photos across 2+ rooms; **no keep list**: everything in the photographed rooms is for sale (decision 79, 8 Dec); a pricing questionnaire at the end; the item manager is parked. Wireframes and copy approved: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq.

## Waiting on the owner

None of these block building M6.

0. **Decision 59**: tell us when to stop reviewing new listings (the owner suggested after the first 30 to 50 sales); a settings switch will be added then.
1. **M5**: wireframes, refund policy (in principle) and promo codes approved on 8 Dec (decision 76). Still needed: a lawyer's review of the refund policy, and the Stripe account, ABN and GST.
   - **New:** OK to open a PR to `main` so CI runs for the first time (see `docs/TODO.md`).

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
- **Seller**: `/seller`, `/seller/onboarding/[step]`, `/seller/sales/new`, `/seller/sales/[id]/edit/[step]` (steps include `rooms` and `pricing`), `/seller/sales/[id]/rooms/[roomId]` (plus `/items/[itemId]`), `/seller/sales/[id]/helpers`, `/invite/[token]`.
- **Admin**: `/admin`, `/admin/review`, `/admin/review/[id]`, `/admin/care`.
- **Membership (M5)**: `/membership`, `/membership/welcome`, `/membership/founding`, `/me/membership/cancelled`, `/me/membership/switch`, `/refunds`, `/billing/test/*` (fake provider only), `/admin/billing`, `/admin/billing/[userId]`, `/admin/promo-codes`.
- **API**: `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook`, `/api/sales/[id]/cover` (guest blurred cover), `/api/calendar/[id].ics` (members only), plus the auth routes.

## Not yet built

- **From M3 scope, deferred** (decision 42):
  - Saved searches and alerts → M7.
  - Weekend planner → after M6.
  - Capacity-aware "slots available" → M6.
- **Performance follow-up** (decision 43): add a ~600 px card image on upload before launch.
- **Admin pages, now in M8** (decision 77):
  - `/admin/users`: search, strikes, suspend, read-only impersonation.
  - `/admin/sales`: includes cancelling on the seller's behalf.
  - `/admin/reports`, plus a report button on sales and items.
  - `/admin/partners`, `/admin/settings`, metrics.
- **Seller guide**: `/guide/*` (M7).
- **Buyer pages**: `/how-it-works`.
- **Status cron**: `sales.status` never becomes `live`/`ended` yet. Public pages compute the phase from dates (decision 37); the M7 cron should update the column.

## Milestone 4 in one screen (built)

- **Seller flow**: Basics → Dates → Location → Entry → **Rooms and photos** → **Pricing** → Buyer information → Review. Rooms step: "which rooms?" → photo tips → checklist → each room (reminder that everything in it is for sale, wide photos, optional standout items named by tag, "Leave this room out of the sale" for an empty room). Code: `src/components/wizard/steps/rooms-step.tsx`, `src/app/seller/sales/[id]/rooms/`, `src/app/seller/sales/walkthrough-actions.ts`, `src/lib/walkthrough/` (rooms, tags).
- **Pricing**: `src/lib/listing/pricing.ts` (styles, suggested discounts, buyer sentences), `pricingSchema`, `savePricing`.
- **Helpers**: `src/app/seller/sales/helper-actions.ts`; invite tokens are random, emailed, stored only as a sha256 hash. Helpers edit; only the owner submits, withdraws, invites or deletes.
- **Database**: `supabase/migrations/20261208000000_walkthrough.sql` (`sale_rooms`, `items`, `item_photos`, `sale_helpers`, `public_items`, `public_rooms`, `public_item_photos`, `public_catalogue_summary`, `search_items`, pricing columns), then `20261211000000_remove_keep_list.sql` (decision 79). Item statuses are `draft`, `for_sale`, `sold`; drafts are never public.
- **Buyer side**: "Room by room" on the sale page (`src/components/discovery/room-by-room.tsx`), item pages, "Full catalogue" badge (20+), "Standout items listed" filter, "Most standout items" sort.
- **Parked**: the item-by-item catalogue manager (swipe editor, bulk actions). Sale-day "mark sold" screen is M7 (a button exists on each item page).

## Milestone 5 in one screen (built)

- **Billing goes through `BillingProvider`** (`src/lib/billing/provider.ts`). `BILLING_PROVIDER=fake` (default) or `stripe` (written, never run against Stripe). The fake keeps Stripe-shaped objects in `fake_billing_objects` and signs each event with the Stripe SDK, then hands it in-process to `processWebhook()`, the same code as `POST /api/stripe/webhook` (decision 65). Fake is refused on Vercel production unless `BILLING_FAKE_ALLOWED=1`.
- **Webhook handler** `src/lib/billing/handler.ts`: idempotent (`billing_events`), re-reads the subscription, skips stale writes (`last_event_at`), grace = first failure + 7 days, one trial per person and per card (reused card: trial ends at once, decision 66), promo codes as free months (decision 67), emails through `sendMembershipNotice`.
- **Tier**: `member_tier()` in SQL is the only gate: founding period, `trialing`/`active` (not past the end of a cancelled period), or `past_due` inside grace.
- **Screens**: `/membership` (plans, promo code), test checkout `/billing/test/checkout/[id]`, test portal `/billing/test/portal` with **test tools** (end trial, renew, payment fails, retries run out, trial ending, renewal reminder, refund last payment), `/membership/welcome`, `/membership/founding` (shown once after the founding period, decision 71), `/me` membership card and payment banner (also compact in the header), `/me/membership/cancelled` ("Keep my membership"), `/me/membership/switch` (monthly → yearly with proration), `/refunds`, `/admin/billing` (find by email, refund), `/admin/promo-codes`.
- **Test cards** (fake): `4242 4242 4242 4242` works, `4000 0000 0000 0002` is declined. A card can have one trial, so e2e tests make a unique Luhn-valid card per checkout.
- **Switching to Stripe**: checklist in `docs/plans/milestone-5.md`.

**Owner answers (8 Dec, decision 76):** wireframes approved; refund policy approved in principle, refine as we go; promo codes fine for now; account deletion and admin pages placed in M8 (decision 77). **Still open:** lawyer review; Stripe account, ABN and GST; Stripe renewal-reminder day options (decision 73).

## Milestone 6 (Entry queue): where to start

Before M6, clear the quick items in `docs/TODO.md` section 1 if the owner agrees (PR to `main` so CI runs; `db:test:stub`). Then read the spec sections on the entry queue, booking and door mode, and the M6 acceptance criteria. Write `docs/plans/milestone-6.md` and **draw wireframes for the booking, ticket and door mode screens before building** (owner's process). Member early entry ("members' hour") uses `member_tier()`; a membership that ends keeps entry times already booked (the M5 emails promise this).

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
  - When scanning for a draft item, its id is in the URL you request, so it echoes back; scan for its title and photo path.
- **New in M5:**
  - Supabase's ECR/CloudFront image pulls are blocked by the sandbox proxy; the same images on Docker Hub work, so `supabase start` succeeds after pulling from Docker Hub.
  - Stripe SDK (API 2026-11-18): period dates are on subscription **items**; an invoice's subscription is `invoice.parent.subscription_details.subscription`; `billing_cycle_anchor` in update/preview params is `{ type: "now" }`.
  - The one-trial-per-card rule applies in e2e too: reuse of `4242…` across tests ends the trial at once. Use a unique card per checkout.
  - After a test tool runs, wait for `/billing/test/portal?done=` before navigating, or the action is cut off.
  - SQL tests that count rows must scope to the fixture user; e2e runs leave billing rows behind.
