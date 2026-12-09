# Handoff: start Milestone 6 (Entry queue)

Paste this into a new chat to continue the project. It's written so a fresh session can start Milestone 6 without the earlier conversations.

**Repo:** `chadbarnier/estate-sales`. **Branch with all the work:** `claude/amazing-mayer-v2ti3w` (M5, the M1–M5 review and the keep-list removal; it contains everything before it). `main` still only has the create-next-app commit: nothing has been merged yet. Develop on the branch the session gives you, starting from `claude/amazing-mayer-v2ti3w`.

> **Update (9 Dec, later): M6 follow-ups from the owner are built** (decisions 131–136, plan `docs/plans/milestone-6-followups.md`): opening times on the hour or half hour and arrivals every 15 or 30 minutes; no phone numbers anywhere, replaced by **"Ask for help"** in the app (`/help`, admin queue `/admin/help`); bookings are for **up to 2 adults** and children come free; the door records who came and **"They've left"**, and buyers can tap **"I've left"**; a search log with no user details; admin **Insights** (`/admin/insights`) and the family's **"After your sale"** on Bookings. Migration `20261212070000_followups.sql`, SQL tests `62_followups.sql`. Verified: Vitest 169, all SQL tests, Playwright Android and desktop 64 passed. A pull request to `main` is open for review.

> **Update (9 Dec): Milestone 6 is built** on `claude/gifted-cori-42m5dp`, following the approved wireframes (decisions 102–123) and decisions 124–130. All five acceptance criteria have passing tests: SQL (`supabase/tests/60_entry_queue.sql`, `61_entry_queue_v2.sql`, `concurrency.sh`), Vitest (`tests/unit/entry.test.ts`) and Playwright (`tests/e2e/entry.spec.ts`, Android and desktop). What's left is in `docs/TODO.md` under "Left after Milestone 6". Next: Milestone 7, once the owner has reviewed M6.

> **Update (8 Dec, later session):** the brand branch `claude/loving-allen-8cwatl` has been merged into the work branch. It changed the spec for M6 (buyer "I'm here" check-in, Running late, roll call with early birds, "missed bookings" instead of strikes in copy, address reveal by tier) and added `docs/brand/` and `docs/DISCUSSION.md`. Its decisions are now **81–89** in `DECISIONS.md`. Where this file disagrees with `docs/SPEC.md`, the spec wins; the M6 plan (`docs/plans/milestone-6.md`) is the up-to-date reading.

## Read first, in this order

1. **This file.**
2. `CLAUDE.md`: the working rules (plan before code, migrations with RLS, server-side rules, settings not constants, 390 px first, tests per criterion, fake clock, kind copy, stop after the milestone).
3. `docs/SPEC.md`: the product spec and **source of truth**. Don't edit it; record choices in `docs/DECISIONS.md`. For M6 read **"Entry queue and timed entry"** in full, plus "Membership tiers and permissions" (first-hour rules), "Data model" (`slots`, `bookings`, `waitlist`, `walk_in_counts`, `strikes`), "Routes, screens and API" and "Non-functional requirements" (booking integrity, offline).
4. **`docs/TODO.md`**: the working to-do list and the review of M1–M5 (gaps, what's parked on purpose, work for M6, M7 and M8, what waits on the owner).
5. `docs/DECISIONS.md`: 80 numbered decisions. The ones that matter most for M6 are listed below.
6. `docs/plans/milestone-1.md` to `milestone-5.md`: how earlier milestones were planned and what changed while building.

## Where things stand (8 Dec 2026)

| Milestone                               | Status                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundations                          | Done.                                                                                                                                                         |
| 2. Seller onboarding and listing wizard | Done.                                                                                                                                                         |
| 3. Discovery                            | Done.                                                                                                                                                         |
| 4. Catalogue and keep list              | Done as a **room walkthrough** (owner's redirect, decision 46). **No keep list** since 8 Dec (decision 79): everything in the photographed rooms is for sale. |
| 5. Memberships (Stripe)                 | Done with a **test billing provider**; the Stripe provider is written and off until there's an account (decision 60).                                         |
| **6. Entry queue**                      | **Next. Not started.**                                                                                                                                        |
| 7. Notifications, share kit, sale day   | Not started.                                                                                                                                                  |
| 8. Admin, privacy and launch readiness  | Not started. Added 8 Dec (decision 77): admin pages, reports, "Delete my account", privacy pages, rate limits.                                                |

All acceptance criteria for M1–M5 pass locally. Last full verification (8 Dec, after removing the keep list):

- Lint, typecheck, Prettier, production build: clean.
- Vitest: **142** tests passed.
- SQL tests on real local Supabase (`npm run db:test`): all passed (`00`–`50`).
- Playwright, `android` and `desktop` projects: **53 passed, 9 skipped on purpose** (tests that only need one device).
- **Not run:** the `iphone` (WebKit) project (CI-only; the WebKit download is blocked in the sandbox), `npm run db:test:stub`, and **CI itself has never run on this work** (it runs only on `main` and on PRs). See "First things to raise with the owner".

## Owner and working style

- The owner (Chad) is non-technical-friendly but detail-minded. Write summaries in plain English, short, with the decision you need from them stated clearly.
- **Process the owner agreed:** show **rough wireframes before building big screens**. For M6 that means the booking flow, the ticket, the seller's entry settings/bookings page and **door mode**. M4 and M5 wireframes live on one design canvas: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq (artifact slug `c3c22c01-8914-43e1-ad16-08528d49d0b4`; boards are `project/*.dc.html` plus `project/canvas.json`). Add a page "Entry queue (M6)" there. Note: the M4 boards still show the old "not for sale" screens; the build is the current design.
- The owner simplifies when something feels convoluted (they removed the keep list for that reason). Prefer the simplest flow that keeps sellers safe and buyers clear.
- Copy rules: plain and kind, "your family's things" not "inventory", no exclamation marks or urgency words in bereavement mode (a unit test checks seller copy against `URGENCY_PATTERNS` in `src/lib/seller/copy.ts`).
- Owner answers so far: launch city **Sydney**; founding period **6 months** from launch (`founding_until` empty until a launch date); item prices not required; free accounts save **3** sales (decision 63); plan changes monthly → yearly only (64); M5 wireframes, refund policy (in principle) and promo codes approved (76); admin pages and account deletion in **M8** (77); **no keep list** (79).

### First things to raise with the owner (at the start of the session)

1. **OK to open a pull request from the work branch to `main`?** That's the only way CI runs (including the iPhone tests the launch checklist needs). Don't open it without a yes.
2. Confirm the M6 open questions below (or accept the recommendations), and approve the M6 wireframes before the screens are built.

## Milestone 6: what the spec asks for

**Scope (spec):** slot generation, `book_slot` function, members' hour, waitlist, cancellations, strikes, booking tickets with QR, door mode with offline sync, walk-in counter.

**Acceptance criteria:**

- [ ] 50 concurrent bookings on a 10-person slot produce exactly 10 bookings.
- [ ] Door mode checks in 20 bookings offline and syncs with no duplicates.

**Seller settings per sale day** (already stored, see "What already exists"): slot length 10/15/20/30 min (default 15); people per slot 2–40 (10); max party 1–4 (2); first-hour members' window on Day 1, 60–90 min (60); booked entry ends 2 h after opening, any time, or all day; walk-ins after booked entry (on); slots on Day 2+ (off, walk-in only).

**Booking rules (spec, numbered as there):**

1. Booking opens **72 h** before the sale for paid members and **48 h** for free members, **or at address reveal, whichever is later** for that user.
2. **One booking per user per sale** (covers the whole party). A user may switch slots if there's room.
3. Paid members may book any slot; free members only slots outside the first-hour window.
4. **24 h before opening**, unbooked first-hour capacity opens to free members.
5. Cancelling is free up to **2 h** before the slot. Later cancellations and no-shows are a **strike**.
6. **3 strikes in 90 days** blocks booking for **30 days** (walk-in still fine). Strikes are shown to the user only.
7. Full slot → join its **waitlist**; when a spot frees, the first person is offered it (push and SMS in the spec) and has **15 minutes** to accept.
8. Booking shows the full address straight away if reveal has passed; otherwise the reveal time.

**Check-in:** each booking has a **QR code and a 4-character code** (in the app and the confirmation email; Wallet passes only "if time allows"). Door mode scans QR or takes a typed code, shows "Now admitting 9:15 – 9:30", the checked-in count and a big "Admit walk-in" counter. Check-in from **10 min before** to **15 min after** the slot start; later = no-show (can still walk in). **Door mode works offline**: downloads the list when opened, syncs check-ins when back online.

**Live status for buyers:** on sale day the listing shows "Open now · admitting 9:45 slot · walk-ins from 11:00". (Seller-posted updates are M7.)

**Edge cases:** capacity can't drop below existing bookings in any slot; a cancelled sale notifies all bookers; all times UTC with the sale's IANA timezone (DST-safe).

**Also tied to M6 elsewhere in the spec:**

- Address can't be edited once any slot is booked; changing dates after bookings exist **notifies attendees and frees their slots** ("Editing after publish").
- A paid member whose subscription lapses **keeps slots already booked** (the M5 "cancelled" and "ended" emails already promise this).
- `/me` shows strikes; `/me/bookings/[id]` is the ticket; `/seller/sales/[id]/entry` is slot settings and bookings by slot.
- API: `GET /api/door/[saleDayId]/manifest`, `POST /api/door/[saleDayId]/sync` (seller and helpers only). No-shows every 15 min: the spec says `GET /api/cron/no-shows` on Vercel Cron; we run it on Supabase `pg_cron` instead (decision 80).
- Booking confirmation email (QR, code, slot). Reminders, address-revealed and waitlist push/SMS belong to M7's notification system.
- Search filter "Slots available" becomes capacity-aware (today it means "booked entry offered", decision 42). Weekend planner (paid) comes after M6 (needs bookings; travel time needs a Google Distance Matrix key).
- Booking rate limits are a spec NFR, now planned for M8 (Postgres-based, no new service).

## What already exists for M6

- **`sale_days`** (migration `20261206010000_sellers_and_listings.sql`) already has `slots_enabled` (Day 1 on by default, others off), `slot_minutes`, `slot_capacity`, `max_party`, `booked_entry_until` (null = all day; defaults to opening + 2 h), `walk_ins`. **`sales.first_hour_minutes`** (60–90).
- **Wizard step "Entry times"** (`src/components/wizard/steps/entry-step.tsx`, `save_sale_entry()` in SQL) saves those settings. `save_sale_days()` (the Dates step) **deletes days that are no longer listed** and keeps entry settings; M6 must stop it from dropping or moving days that have bookings without the spec's "notify and free slots" handling.
- **`profiles.strikes`** and **`profiles.booking_blocked_until`** exist and are protected by a trigger (users can't change them; admin changes are logged to `admin_audit`, decisions 4 and 6). The spec's separate `strikes` table doesn't exist yet.
- **`app_settings`**: `first_hour_default_minutes` (60), `address_reveal_default_hours` (48), `slot_defaults` (`{"slot_minutes":15,"slot_capacity":10,"max_party":2}`). Add the M6 numbers as settings too (suggested names below).
- **`member_tier()`** in SQL is the single gate for guest / free / paid (founding period, active or trialing subscription, or past-due within grace). Use it inside `book_slot`; never trust the client.
- **`public_sales`** exposes `booked_entry`, `walk_ins`, `members_hour`, `first_hour_minutes` and per-day `booked_entry_until`; the sale page has a "Getting in" section that says "Booking opens here before the sale" (`src/app/sales/[slug]/page.tsx`). Badges include "Members' hour" (`src/lib/discovery/format.ts`). `reveal_at` logic and address gating are in `public_sales` (see "Who sees what").
- **Helpers** (`sale_helpers`) can edit a sale; use the same "owner or accepted helper" check for door mode (`owns_editable_sale()` is owner-or-helper but only while the sale is editable; `is_sale_helper(sale_id)` exists for a door-mode check that also works on a live sale).
- **Email** goes through `sendEmail` (`src/lib/email/send.ts`), logged in `notifications`; without a Resend key emails are only logged (look in Mailpit locally for Supabase Auth mail, and in `notifications` for app mail).
- **Service worker** (Serwist, `src/app/sw.ts`) caches **static assets only** and serves pages network-only (decision 11), on purpose, because pages contain personal data. Door mode's offline support needs a deliberate exception (see design notes).
- **`/me/weekend`** lists saved sales; bookings will join it.

## Suggested design (to confirm in `docs/plans/milestone-6.md`)

These are recommendations, not decisions yet. Put them in the plan, confirm with the owner where marked, and record what you choose in `DECISIONS.md` (next number: **81**).

**Data (one migration, RLS and policies in the same file):**

- `slots` (spec columns: `sale_day_id`, `starts_at`, `ends_at`, `capacity`, `members_only`) generated from `sale_days` by a SQL function. Generate when entry settings or dates are saved and when a sale is approved; regenerate freely while there are no bookings; once bookings exist, allow only changes that keep every booking valid (capacity never below booked people; no change of slot length or times).
- `bookings` (spec columns plus a per-sale **unique 4-character code** from an unambiguous alphabet, e.g. no 0/O/1/I). Partial unique index `(sale_id, user_id) where status in ('booked','checked_in')`. Capacity counts **people** (`party_size`), not bookings.
- `waitlist`, `walk_in_counts`, `strikes` as in the spec. Keep `profiles.strikes` as a cached count or derive it from the table; one source of truth.
- **`book_slot(slot_id, party_size)`** security definer: locks the slot row `FOR UPDATE`, checks tier and the time windows (rules 1, 3, 4), the block from strikes, max party, capacity and the one-booking rule; switching slots is a move inside the same transaction. Also `cancel_booking`, `join_waitlist`, `accept_waitlist_offer`, `check_in` (by code), `mark_no_shows(now)`.
- Settings (suggested keys): `booking_open_paid_hours` 72, `booking_open_free_hours` 48, `first_hour_release_hours` 24, `free_cancel_hours` 2, `checkin_early_minutes` 10, `checkin_late_minutes` 15, `strike_limit` 3, `strike_window_days` 90, `strike_block_days` 30, `waitlist_hold_minutes` 15.
- Public reads go through a function or view that shows **counts only** (places left per slot, members-only flag), never who booked.

**Screens (wireframe these first):**

- Sale page booking panel: slots by day with places left, members' hour shown as locked for free members until it opens to them, waitlist button on full slots, your booking with "Change time" and "Cancel".
- `/me/bookings/[id]` ticket: big QR, the 4-character code, slot, party size, address (or reveal time), directions, add to calendar, cancel (with the 2-hour strike warning in plain words).
- `/me`: strikes (only to the user) and any booking block, explained kindly.
- `/seller/sales/[id]/entry`: settings plus bookings by slot (counts and codes; buyer names only if needed — see questions).
- **Door mode** (big buttons, phone held at a door): "Now admitting", scan or type a code, admitted count, "Admit walk-in" counter, offline indicator and "last synced".

**Door mode offline (acceptance criterion 2):**

- A dedicated door page that the service worker caches (the shell only) as an explicit exception to decision 11, plus the manifest stored in IndexedDB on the device.
- The manifest holds the minimum: booking code, slot time, party size, status. Recommendation: **no buyer names or contact details** offline.
- Check-ins and walk-in counts queue locally with a client-made id each; `POST /sync` is idempotent (same id twice does nothing), and server-side check-in is "first one wins", so two devices at the same door can't double count.
- Test with Playwright `context.setOffline(true)`: check in 20 codes offline, go online, sync (twice), and assert 20 checked-in bookings and no duplicates.

**Concurrency test (acceptance criterion 1):** a test that opens many separate database connections (e.g. a Node script or Vitest integration test with `pg`, each connection with its own JWT claims) and calls `book_slot` 50 times at once on a 10-person slot with party size 1; assert exactly 10 bookings and 40 clean "full" refusals. Also a plain SQL test file `supabase/tests/60_entry_queue.sql` for every rule with a fixed `now()`. Playwright covers the booking flow and the ticket at 390 px.

**Time-based jobs (decision 80: Supabase, not Vercel Cron):** no-shows, strikes and expiring waitlist offers run on Supabase's `pg_cron`, every 15 minutes (waitlist expiry every minute or so is fine too). Write each job as a SQL function that takes `now` (tested with a fixed clock) and is safe to run twice, and schedule it with `cron.schedule(...)`. Jobs that must send email (e.g. "a spot opened up for you") call a protected app route, `/api/cron/*`, through `pg_net`, with `CRON_SECRET` read from Supabase Vault, never written in a migration. Where it's cheap, also apply rules lazily (treat an expired offer as expired when read). Two things to check early: that local Supabase has `pg_cron` and `pg_net` enabled (`supabase/config.jsonc` / `create extension`), and that `npm run db:test:stub` (plain Postgres) still works, e.g. by creating the schedules in a separate migration that skips itself when `pg_cron` isn't installed.

**Emails in M6:** booking confirmation (code, QR image or link, slot, address or reveal time), booking cancelled, waitlist spot offered. Push and SMS come with M7 (SMS also needs the Twilio go-ahead).

## Open questions for M6 (recommendations in brackets)

1. **Waitlist offers without push or SMS**: until M7, offers can only go by email, and 15 minutes is short for email. [Keep 15 minutes from the spec as a setting; show the offer prominently on the sale page and `/me`; revisit with M7.]
2. **What door mode shows about each booking**: [code, slot and party size only; no names, so a lost phone leaks nothing.]
3. **Booking codes**: unique per sale or across the site? [Per sale, 4 characters; the QR carries the booking id as well.]
4. **No-show timing**: a no-show is "15 minutes after slot start without check-in". Should a seller be able to undo one (e.g. door mode was offline)? [Yes: a check-in that syncs late cancels the no-show and its strike.]
5. **Helpers on the door**: spec says seller or helper. [Yes, accepted helpers can open door mode.]
6. **Seller changes dates after bookings**: spec says notify and free slots. [Allow it, cancel affected bookings without strikes, email attendees; address changes blocked once anyone has booked.]
7. **Wallet passes**: "if time allows". [Skip in M6.]
8. **Weekend planner**: bookings will show in `/me/weekend` for everyone; the ordered planner with travel time is paid and needs a Distance Matrix key. [After M6, as the spec says.]

## Suggested order for the session

1. Raise the two items under "First things to raise with the owner".
2. Write `docs/plans/milestone-6.md`: scope, rules table with settings, data model, screens, offline design, tests, open questions.
3. Draw the M6 wireframes on the canvas (page "Entry queue (M6)") and ask for approval. **While waiting**, build the database layer, which doesn't depend on the screens: migration, `book_slot` and friends, SQL tests with a fixed clock, and the 50-concurrent-bookings test.
4. After approval: buyer booking panel, ticket and `/me` changes; seller entry page; door mode with offline sync and its Playwright test; emails; the capacity-aware "Slots available" filter; the live status banner.
5. Run everything (commands below), tick the criteria in the plan, update `DECISIONS.md`, `TODO.md` and this file, commit and push, then **stop** and summarise for the owner with any spec questions (CLAUDE.md rule).

## Who sees what (privacy model, M3, still current)

| Data                                                            | Guest                          | Signed in, before reveal                                     | Signed in, reveal → sale ends | After the sale ends   |
| --------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------ | ----------------------------- | --------------------- |
| Title, description, highlights, categories, dates, suburb       | Yes                            | Yes                                                          | Yes                           | Yes (page up 30 days) |
| Payment, pricing, access flags, trailer, entry flags            | Yes                            | Yes                                                          | Yes                           | Yes                   |
| Photos                                                          | One 48 px server-blurred cover | All (signed URLs)                                            | All                           | All                   |
| Family display name, house rules, wet weather                   | No                             | Yes                                                          | Yes                           | Yes                   |
| Map                                                             | No map, sign-up prompt         | 600 m circle around the fuzzed point                         | Exact pin                     | Circle                |
| Street, exact lat/lng, parking, access notes, large-item pickup | No                             | No                                                           | **Yes**                       | No                    |
| Standout items                                                  | Count and categories only      | Paid: from publish (≤ 7 days before); free: from 48 h before | Same                          | Same                  |

- `reveal_at` = first day's opening − `address_reveal_hours` (24, 48 or 72).
- Owners and helpers read their own sale's raw tables through RLS. Everyone else reads only through `public_sales`, `public_items` and the public functions.
- Link previews, JSON-LD, the sitemap and metadata use guest-level fields only.
- M6 must keep this: a booking reveals the address at reveal time, not earlier (spec rule 8), and nobody sees who else booked.

## Key decisions to know (full list in `DECISIONS.md`)

- **4, 6**: users can't change their own `strikes` or `booking_blocked_until`; admin changes are audited by triggers.
- **11**: the service worker caches static assets only (door mode needs a deliberate exception).
- **21**: sellers can edit after approval without another review.
- **30, 69**: `member_tier()` is the only tier gate; it now includes subscriptions and the grace period.
- **37**: a sale's public phase comes from dates; `sales.status` doesn't move to `live`/`ended` until M7's cron.
- **42**: "Slots available" means "booked entry offered" until M6.
- **46, 79**: room walkthrough; no keep list.
- **59**: every listing is reviewed by an admin for now.
- **60–75**: memberships with a test billing provider (see the M5 section).
- **77, 78**: M8 holds admin pages and account deletion; until then deletion requests are handled by hand (steps in `TODO.md`).
- **80**: scheduled jobs run in Supabase (`pg_cron`, plus `pg_net` for jobs that send messages), not Vercel Cron.

## Waiting on the owner (none of these block M6)

1. OK to open a PR to `main` so CI runs (see above).
2. Accounts and keys: hosted Supabase and Vercel; Google Maps (browser key with Maps JavaScript + Places (New); server key for Geocoding; Distance Matrix later); Resend plus a domain; Stripe (after an ABN); Twilio (paid, needs a go-ahead; until then `NEXT_PUBLIC_SMS_VERIFY=false`); PostHog (confirm).
3. Product name and domain (`NEXT_PUBLIC_APP_NAME` is a placeholder, "Estate Sales").
4. Who signs the condolence cards.
5. Launch date (sets `founding_until`).
6. Design direction (inspiration, logo, colours, fonts). The look lives in `src/app/globals.css` and the shadcn tokens, so restyling stays cheap. Screenshots of every built screen were requested and aren't done yet.
7. A lawyer's review of terms, privacy policy, refund policy (`docs/legal/refund-policy.md`) and the subscription flow, before launch.
8. When to stop reviewing every listing (decision 59).

## Running it locally (what works in the cloud sandbox)

```bash
npm ci
# Docker isn't running in a fresh container: start it first.
service docker start   # or: dockerd &
SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN=local-dev npx supabase start \
  -x realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta
# Copy the printed URL and keys into .env.local (see .env.example), plus for local testing:
#   GEOCODER_FAKE=1  NEXT_PUBLIC_SMS_VERIFY=true
#   (no support phone or email: help is "Ask for help" in the app, decision 132)
# Billing runs on the fake provider by default (BILLING_PROVIDER unset or "fake").
npm run dev                      # or: npm run build && npm start
```

Checks and tests:

```bash
npm run lint && npm run typecheck && npm test && npm run format:check
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:test
# Plain Postgres + PostGIS, no Docker. In a fresh container:
#   apt-get install -y postgresql-16-postgis-3 && service postgresql start
#   su postgres -c "psql -c \"alter user postgres password 'postgres'\""
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/estate_test npm run db:test:stub
npm run build
set -a; source .env.local; set +a
E2E_AUTH=1 PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --project=android --project=desktop --trace off
```

- After a migration: `npm run db:reset`, then `npm run db:types` (the generated file is oddly formatted and excluded from Prettier; that's expected).
- Playwright reuses a server on :3000. **Rebuild and `pkill -f next-server`** after code changes, or tests hit the old build.
- Mailpit (Supabase Auth emails): http://127.0.0.1:54324. App emails are rows in `notifications`.
- Test SMS number `0491 570 006`, code `123456` (`test_otp` in `supabase/config.jsonc`). After changing `config.jsonc`: `supabase stop`, then `supabase start`.
- Fake billing test cards: `4242 4242 4242 4242` works, `4000 0000 0000 0002` is declined. One trial per card, so tests use a unique Luhn-valid card per checkout.

## Hosted setup still to do

- **Supabase (hosted)**: project in Sydney (`ap-southeast-2`); enable `pg_cron` and `pg_net`, and put `CRON_SECRET` and the site URL in Vault for jobs that call the app; `npx supabase link`, then `npx supabase db push`; run `supabase/seed.sql` once; Auth settings (site URL and redirect URLs incl. `https://*.vercel.app/**`, email templates from `supabase/templates/*.html`, phone confirmations on if SMS is enabled, Google provider when ready); make yourself admin with `npm run make-admin -- you@example.com` against the hosted project.
- **Vercel**: import the repo (Next.js preset); env vars from `.env.example` for Production and Preview; never set `GEOCODER_FAKE` or `BILLING_FAKE_ALLOWED` on Production; scheduled jobs run in Supabase (`pg_cron`, decision 80), so Vercel Pro isn't needed for crons. Check Vercel's terms on commercial use of the free plan before launch.
- **Stripe**: switch-over checklist in `docs/plans/milestone-5.md`.

## Architecture in one screen

- **Next.js 15 App Router**: Server Components and server actions; route handlers only for webhooks, door-mode sync and the `/api/cron/*` routes that Supabase `pg_cron` calls through `pg_net`. Tailwind v4 and shadcn/ui (`src/components/ui`). Serwist PWA. Sentry with no personal data (decision 12).
- **Supabase**: Postgres 17 with PostGIS and pg_trgm (in the `extensions` schema); RLS on every table, policies in the same migration; security definer functions for every status change; triggers protect system columns; `supabase/tests/00_rls_enabled.sql` fails if any table has RLS off.
- **Migrations** (`supabase/migrations/`): `…_foundations` (profiles, roles, `app_settings`, `admin_audit`); `…_sellers_and_listings` (seller profiles, sales, sale days, photos, care tasks, reviews, notifications, submit/review functions, `save_sale_days`, `save_sale_entry`); `…_discovery` (`member_tier`, `public_sales`, search, saved sales); `…_walkthrough` (rooms, items, helpers, catalogue windows, pricing); `…_saved_sales_free_limit`; `…_memberships` (billing tables, new `member_tier`); `…_remove_keep_list`.
- **Auth**: `src/lib/auth.ts` (`getCurrentUser`, `requireUser`, `requireAdmin`; admin pages 404 rather than 403). Call them in every protected page **and** action.
- **Code by area**: `src/lib/discovery/` (filters, formatting, calendar, share, queries); `src/lib/walkthrough/` (rooms, tags); `src/lib/listing/` (options, schemas, steps, completeness, pricing); `src/lib/billing/` (provider, fake, stripe, handler, webhook, state, refunds); `src/lib/seller/` (data access, copy); `src/lib/photos/` (shrink on the phone, process with sharp, signed URLs); `src/lib/email/` (send, templates); `src/lib/time.ts` (display helpers); `src/lib/settings.ts` (typed `app_settings`).
- **Time and tests**: sale-local times become `timestamptz` in SQL using the sale's timezone. SQL tests rely on `now()` being fixed inside a transaction; Vitest pins the clock or passes `now`; Playwright sets sale times relative to the real clock (the server's clock can't be faked from the browser, decision 55).
- **Photos**: private bucket `sale-photos`, server writes only, EXIF and GPS stripped, read through signed URLs.
- **Seller copy** goes through `sellerCopy(key, mode)`; bereavement mode has no urgency or exclamation marks.

## Routes built so far

- **Public**: `/`, `/sales` (list, map, filters), `/sales/[slug]` (plus OG and Twitter images), `/sales/[slug]/items/[itemId]` (members), `/search` (→ `/sales?q=`), `/sell`, `/membership`, `/membership/welcome`, `/membership/founding`, `/refunds`, `/login`, `/signup`, `/sitemap.xml`, `/robots.txt`.
- **Buyer**: `/me` (account, membership card, payment banner), `/me/weekend`, `/me/membership/cancelled`, `/me/membership/switch`.
- **Seller**: `/seller`, `/seller/onboarding/[step]`, `/seller/sales/new`, `/seller/sales/[id]`, `/seller/sales/[id]/edit/[step]` (basics, dates, location, entry, rooms, pricing, buyer-info, review), `/seller/sales/[id]/rooms/[roomId]` (+ `/items/[itemId]`), `/seller/sales/[id]/helpers`, `/invite/[token]`.
- **Admin**: `/admin`, `/admin/review`, `/admin/review/[id]`, `/admin/care`, `/admin/billing`, `/admin/billing/[userId]`, `/admin/promo-codes`.
- **Test billing (fake provider only)**: `/billing/test/checkout/[id]`, `/billing/test/portal`.
- **API**: `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook`, `/api/sales/[id]/cover`, `/api/calendar/[id].ics`, `/auth/callback`, `/auth/confirm`.

## Milestones 4 and 5 in brief

- **M4**: seller flow Basics → Dates → Location → Entry → **Rooms and photos** → **Pricing** → Buyer information → Review. Rooms: "which rooms?" → photo tips (first tip: everything in the photos is for sale) → checklist → each room (wide photos, optional standout items named by tag, "Leave this room out of the sale" when empty). Minimum to submit: 5 photos across 2 rooms. Standout items are the catalogue for the tier windows; "Full catalogue" badge at 20+. Item statuses: `draft`, `for_sale`, `sold` (drafts never public). Helpers are invited by email, tokens stored hashed; helpers edit, only the owner submits. Parked: item-by-item manager, camera quick-add, bulk actions.
- **M5**: all billing through `BillingProvider` (`fake` now, `stripe` later). The fake keeps Stripe-shaped objects and signs real-format webhook events, handled by the same code as `POST /api/stripe/webhook`. Handler is idempotent and order-proof; grace 7 days; one trial per person and per card; promo codes are our own table (free months). Screens: plans, test checkout and portal (with test tools), welcome, founding offer, `/me` card, 2-click cancel, switch to yearly, refunds page, admin billing and promo codes. Membership emails for every change.

## Gotchas learned the hard way

- `sales.cover_photo_id` is a second foreign key to `sale_photos`, so embeds must say `sale_photos!sale_photos_sale_id_fkey(...)`.
- Magic links for brand-new users use `type=email` (not `magiclink`) in `/auth/confirm`.
- React resets action forms automatically; `StepForm` submits through `onSubmit` with `startTransition`.
- `"use server"` files may only export async functions; constants go in `src/lib/...`.
- The Next.js route announcer is also `role="alert"`; tests scope alerts to `getByRole("main")`.
- `pkill -f next-server` stops a stale production server; `pkill -f "next start"` doesn't.
- Unquoted values with spaces in `.env.local` break `source .env.local`.
- Inside a **security definer** function, `current_user` is the owner, not `authenticated`; check the caller with `auth.uid()`. Wrap `auth.uid()` comparisons in `coalesce(..., false)` for guests.
- New views are granted to `anon` and `authenticated` by default: `revoke all` then `grant select`.
- `ts_rank` is in `pg_catalog`; trigram functions are under `extensions.`.
- `en-AU` dates put a comma after the weekday ("Sat, 12 Dec").
- Leak checks must also fetch the **RSC payload** (header `RSC: 1`), and shouldn't search for a value the URL itself echoes back.
- Server components can't pass functions to client components; pass strings. A `<form>` inside a `<p>` breaks hydration.
- PostgREST `insert().select().order()` fails; sort in JS.
- Supabase's ECR/CloudFront image pulls are blocked by the sandbox proxy; the Docker Hub images work, so `supabase start` succeeds.
- Stripe SDK (API 2026-11-18): period dates are on subscription **items**; an invoice's subscription is `invoice.parent.subscription_details.subscription`; `billing_cycle_anchor` is `{ type: "now" }`.
- After a billing test tool runs, wait for `/billing/test/portal?done=` before navigating.
- SQL tests that count rows must scope to their fixture user; e2e runs leave rows behind.
- Deleting a user currently cascades to their payment records and trial claims (fix listed in `TODO.md` before real payments).
- `save_sale_days()` deletes days that aren't in the list: guard it once bookings exist (M6).

## Git

- Commit and push only to the session's branch; never open a PR without the owner's yes.
- Commit messages end with the session's attribution lines. Don't put model names in commits or files.
- Never commit `.env.local` or keys. Keep `.env.example` current (M6 will likely add `CRON_SECRET`; the same value goes in Supabase Vault).
