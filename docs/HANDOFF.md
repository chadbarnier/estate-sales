# Handoff: start Milestone 7 (Notifications, share kit and sale-day mode)

Paste this into a new chat to continue the project. It's written so a fresh session can start Milestone 7 without the earlier conversations. Written 9 Dec 2026, after Milestone 6 and the owner's M6 follow-ups.

**Repo:** `chadbarnier/estate-sales`.

**Branch with all the work:** `claude/gifted-cori-42m5dp`. It holds M1–M6 and the M6 follow-ups.

**Pull request:** a PR from that branch to `main` is open: "Milestones 1–6 and the M6 follow-ups". `main` still has only M1–M2. Ask the owner whether it has been merged:

- If it has been merged, start from `main`.
- If not, start from `claude/gifted-cori-42m5dp`.

Develop on the branch the session gives you.

## Read first, in this order

1. **This file.**
2. `CLAUDE.md`: the working rules.
   - Plan before code.
   - Migrations with RLS and their policies in the same file.
   - Rules enforced on the server.
   - Settings in `app_settings`, not constants.
   - 390 px first.
   - A test for each criterion, with a fake clock.
   - Kind copy.
   - Stop after the milestone.
3. `docs/SPEC.md`: the source of truth. Don't edit it; record choices in `docs/DECISIONS.md`. For M7, read in full:
   - **"Notifications"**: the table of 12 events, sale-day mode, Getting paid, quiet hours.
   - **"Sharing, social graphics and signage"**: the share kit, captions, share buttons, seller stats.
   - **"Discovery" → "Saved searches and alerts"**, plus the tier table in "Membership tiers and permissions".
   - "Seller onboarding and care": the tone rules, bereavement mode (no marketing) and the seller guide line.
   - "Data model":
     - `saved_searches`, `sale_updates`, `share_events`, `page_views`, `push_subscriptions`
     - `notifications`, which already exists
   - "Routes, screens and API": the `/api/cron/*` and `/api/share/[saleId]/[asset]` routes, `/me/searches` and `/guide/*`.
   - "Build milestones": M7 and its design references.
4. **`docs/TODO.md`**: the working to-do list. Read "Left after Milestone 6" and the M7 list under "Already assigned to later milestones".
5. `docs/DECISIONS.md`: **136** numbered decisions. The ones that matter for M7 are listed below.
6. `docs/plans/milestone-6.md` and `docs/plans/milestone-6-followups.md`: the latest plans, and the format to copy for `docs/plans/milestone-7.md`.
7. Design references:
   - `docs/brand/app-brand.html`:
     - 01–03: seller colour and type
     - 05: the calm side (home after going live, the gentle checklist, share)
     - 07: captions, ready to copy
     - 08: guides, stories and hauls
   - `docs/brand/share-captions.md`: the six approved captions.
   - `docs/brand/ephemera-kit.html`: the locked visual rules.

## Where things stand (9 Dec 2026)

| Milestone                                 | Status                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1. Foundations                            | Done.                                                                                                 |
| 2. Seller onboarding and listing wizard   | Done.                                                                                                 |
| 3. Discovery                              | Done.                                                                                                 |
| 4. Catalogue                              | Done as a **room walkthrough** (decision 46). No keep list (79).                                      |
| 5. Memberships                            | Done with a **test billing provider**. Stripe is written and stays off until there's an account (60). |
| 6. Entry queue                            | **Done**, plus the owner's follow-ups (131–136). All five acceptance criteria pass.                   |
| **7. Notifications, share kit, sale day** | **Next. Not started**, apart from the pieces listed under "What already exists for M7".               |
| 8. Admin, privacy and launch readiness    | Not started (decision 77).                                                                            |

Last full verification (9 Dec, after the follow-ups):

- Lint, typecheck, Prettier and the production build: clean.
- Vitest: **169** passed.
- SQL tests (`npm run db:test`, `00`–`62`) on a freshly reset local Supabase: all passed.
- Playwright `android` and `desktop`: **64 passed, 12 skipped on purpose**.
- The `iphone` (WebKit) project runs only in CI, because the WebKit download is blocked in the cloud sandbox.
- **CI:** every check on the PR is green (lint, typecheck, unit tests, build, migrations from scratch plus the database tests, and end-to-end on **iPhone**, Android and desktop).
- **Deployed (9 Dec):** PR #1 is merged and Milestones 1–6 are live at https://estate-sales-mu.vercel.app on hosted Supabase (Sydney). The owner has signed in on their phone and is an admin. See "Hosted setup".
- Screens from before deployment: https://claude.ai/artifact/HTP2qTGe7MG3q76LMrhktd

## Owner and working style

- The owner (Chad) prefers plain English and is detail-minded.
  - Keep summaries short, and say clearly what decision you need.
  - Ask with the `AskUserQuestion` tool, offering a recommended option first.
- **Wireframes before big screens.** All the wireframes live on one design canvas: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq (slug `c3c22c01-8914-43e1-ad16-08528d49d0b4`).
  - The boards are `project/*.dc.html` plus `project/canvas.json`.
  - Add a page "Notifications, sharing and sale day (M7)".
  - The brand drawings in `docs/brand/app-brand.html` count as approved designs where they exist (decision 98). Wireframe only what they don't cover.
- **The owner simplifies.** Examples: the keep list was removed, phone numbers were replaced by "Ask for help", and bookings became adults only. Offer the simplest flow that keeps sellers safe.
- **The owner can't see code.** Screenshots at 390 px, taken by a throwaway Playwright spec, worked well. Publish them on one page.
- **Copy rules:**
  - Plain and kind.
  - "Your family's things", never "inventory".
  - No urgency words or exclamation marks in bereavement mode. A unit test checks seller copy against `URGENCY_PATTERNS` in `src/lib/seller/copy.ts`.
  - Buyer copy never says "strike" or "penalty".
  - **No phone numbers anywhere** (decision 132). Help is "Ask for help" at `/help`.
- **Owner answers so far:**
  - Launch city: Sydney.
  - Founding period: 6 months from launch.
  - No item prices (82, 101).
  - Free accounts save 3 sales (63).
  - Admin pages and account deletion come in M8 (77).
  - Wireframes and brand drawings approved for M6.
  - The M6 follow-ups: tidy times (131), help in the app (132), up to 2 adults with children free (133), leaving (134), Insights (136).

### First things to raise with the owner

1. **Is the PR merged?** All its checks were green on 9 Dec. If it's merged, branch from `main`.
2. **The M7 open questions below.** Get answers, or agreement to the recommendations, before writing the plan.
3. **Twilio (paid) is needed for SMS.** Without a go-ahead, M7 ships with SMS built but switched off, as M6 did. Recommended: no SMS for launch (decision 103 already prefers app notifications).

## Milestone 7: what the spec asks for

**Scope:**

- Email, SMS and web push
- Cron jobs, alerts and digests
- Share-kit PNGs and PDFs, plus ready-made captions
- Sale-day updates and the Getting paid card
- Seller stats and the post-sale survey
- Seller guide pages

**Acceptance criteria:**

- [ ] Each notification in the Notifications table fires once, at the right time, in tests with a mocked clock.
- [ ] Share-kit assets never include the street address.

**The 12 notifications** (spec table) and what exists today:

| Event                             | Recipient                  | Channels               | Timing                                | Today                                                                                                                                                                       |
| --------------------------------- | -------------------------- | ---------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listing approved / needs changes  | Seller                     | Email, push            | On admin action                       | Email sent directly from the review action (M2). Push missing.                                                                                                              |
| New booking digest                | Seller                     | Email                  | Daily 6pm until sale                  | Missing.                                                                                                                                                                    |
| Sale reminder + door mode link    | Seller                     | Email, SMS             | 24 h and 2 h before opening           | Missing.                                                                                                                                                                    |
| Booking confirmation (code, slot) | Buyer                      | Email, push            | On booking                            | `booking_confirmed` is queued for email and sent by the cron route. Push is queued but not sent. There's no QR code (decision 90).                                          |
| Address revealed                  | Buyers who saved or booked | Push, email            | At reveal time (by tier, decision 81) | Missing. Free members' reveal is `free_address_reveal_hours` before opening.                                                                                                |
| Slot reminder                     | Buyer                      | Push, SMS (opt-in)     | 2 h before slot                       | Missing.                                                                                                                                                                    |
| Waitlist spot available           | Buyer                      | Push, SMS              | On release, 15-min hold               | `waitlist_offer` is queued for push, in-app and email (email only when there's no push, decision 103). The push rows wait for M7.                                           |
| Sale changed or cancelled         | Booked + saved buyers      | Push, email, SMS       | On change                             | `booking_changed`, `booking_cancelled_by_sale` and `sale_cancelled` are queued for booked buyers. **Saved-only buyers aren't told yet.** Some `sms` rows are queued (TODO). |
| Seller sale-day update            | Booked + saved buyers      | Push                   | On post                               | Missing. The live banner on the sale page (`src/components/entry/live-banner.tsx`) shows door status only.                                                                  |
| Saved search / keyword alert      | Buyer                      | Push or email (choice) | Instant (paid), daily digest (free)   | Missing. No `saved_searches` table yet.                                                                                                                                     |
| Trial ending, payment failed      | Buyer                      | Email                  | 3 days before / on failure            | Done in M5 (membership emails from the billing handler). Check that they fire once with a mocked clock.                                                                     |
| Post-sale survey                  | Seller                     | Email                  | Day after last sale day               | Missing.                                                                                                                                                                    |

Also queued by M6 and the follow-ups, outside the spec table. These need push too:

- `marked_absent`, `sale_delayed`, `booking_paused`, `booking_tentative` and `waitlist_offer_lapsed`
- `nobody_here` and `nobody_here_admin`
- `help_request` (to admins: push only on a sale day)
- `help_reply` (in-app and push)

**Quiet hours:** no push or SMS from 9pm to 7am local time. The one exception is waitlist offers in the 2 hours before a slot.

**Bereavement mode:** no marketing at all.

## What already exists for M7

**Notifications.** Table `public.notifications`:

- Columns: `channel` is `email`, `sms`, `push` or `in_app`. `status` is `queued`, `sending`, `sent`, `failed` or `logged`.
- The owner and admins can read rows.
- The partial index `notifications_queued_idx` covers queued rows.

**Functions:**

- `queue_notification(user, type, payload, channels[])` writes one queued row per channel. It's internal: closed to `anon` and `authenticated` (decision 124).
- `urgent_channels(user)` returns push and in_app, plus email when `has_push(user)` is false.
- `has_push(user)` already looks for a `public.push_subscriptions` table through dynamic SQL and returns false while that table doesn't exist. **Create that table in M7, and `has_push` starts working.**
- `mark_notification_read(id)`.

**Delivery:**

- `src/lib/email/deliver-queued.ts` claims queued **email** rows (`queued` → `sending`, decision 129) and sends them with `entryEmail()` from `src/lib/email/templates/entry.tsx`.
- `SELLER_TYPES` changes the greeting for seller and admin emails.
- Push and SMS rows are never touched.

**Cron:**

- `supabase/migrations/20261212010000_entry_queue_jobs.sql` sets up `pg_cron` and `pg_net` (decision 80: Supabase, not Vercel Cron).
- `call_app_job(path)` POSTs to `<app_url>/api/cron/<path>` with `Authorization: Bearer <cron_secret>`, both read from **Vault**. It does nothing when they're missing, or when nothing is queued.
- Jobs so far:
  - `entry-missed-bookings` (every 5 min)
  - `entry-expire-holds` (every minute)
  - `deliver-notifications` (every minute; it skips when no email is queued, so **widen that check to push and sms in M7**)
- `src/app/api/cron/notifications/route.ts` checks `CRON_SECRET` with a timing-safe compare and returns 404 otherwise.
- Every job must be safe to run twice. The migration does nothing where `pg_cron` doesn't exist (`db:test:stub`).

**Sale status:**

- `sales.status` still never moves to `live` or `ended` (decision 37). The public phase comes from dates in `public_sales`.
- M7's cron was meant to move it. Decide whether it's still needed. Recommended: yes, a small idempotent job, because Insights and the seller dashboard would read more simply.

**Sharing:**

- `src/lib/discovery/share.ts` and `src/components/discovery/share-buttons.tsx`:
  - The Web Share API with fallback buttons.
  - Every link carries `?ref=<channel>` (facebook, whatsapp, messenger, sms, email, copy, native), but **nothing counts them yet**.
- OG and Twitter images exist: `src/app/sales/[slug]/opengraph-image.tsx` and `twitter-image.tsx`. They use guest-level fields only.
- `/api/sales/[id]/cover` serves the blurred guest cover.
- Add to calendar: `/api/calendar/[file]` (.ics).

**Stats:**

- `admin_insights()` and `/admin/insights` (decision 136).
- `sale_summary()` and "After your sale" on the seller's Bookings page:
  - Bookings, who came, adults and children, walk-ins, cancellations.
  - Only for days that have ended.
- `search_log` records typed searches without user details (135).
- There are no `page_views` or `share_events` yet. The seller's live stats (page views, saves, share clicks by channel) are M7.

**Guides:** `/guide/buying` exists (decision 121, static). The seller guide `/guide/*` doesn't exist yet.

**Help:**

- `/help` and `/admin/help`, with `help_requests` and `help_messages` (decision 132).
- Admin replies queue `help_reply` as in-app and push. Push makes these reach people's phones.

**Seller on the day:**

- `/seller/sales/[id]/entry` (Bookings) leads on sale day with "Open door mode", "Not ready to open?" and "Need help?" (decisions 111, 118, 119).
- Door mode is at `/seller/sales/[id]/door/[dayId]`. It works offline.
- The spec's "sale-day mode" adds big buttons for Getting paid, Mark items sold and Post an update. Build them **around** the existing Bookings page; don't replace it.

**Settings:**

- `app_settings` holds the typed settings (see `src/lib/settings.ts`).
- `supabase/seed.sql` still has an unused `support_contact` row; remove it when you touch the seed.
- New M7 values go here:
  - quiet hours
  - the updates-per-day limit (4)
  - the caption length (140)
  - digest times
  - the reminder offsets
  - the alert limits (free 1, paid 20)

## Suggested design (confirm in `docs/plans/milestone-7.md`)

### 1. One notification pipeline

- Everything goes through `queue_notification`.
  - **The admin review email should move onto it**, so every event is a queued row and the test for "fires once" is the same everywhere.
- **Add a dedupe key**, for example `notifications.dedupe_key text unique`, set to `type:subject:user:channel` (such as `slot_reminder:<booking>:<user>:push`). Scheduled jobs then insert with `on conflict do nothing`.
  - This is how "fires once" holds when a job runs twice or a row is re-queued.
  - The dedupe key is a suggestion, not an existing column.
- **Scheduled events** (reveal, slot reminder, seller reminders, digests, survey) are SQL functions taking `p_now` (through `trusted_now`, as M6 does). `pg_cron` calls them.
  - They find what's due in a window, for example "reminders due between the last run and now".
  - SQL tests call them with a fixed `now` to prove the timing and the once-only rule.
- **Delivery** is one route, `/api/cron/notifications`, sending email, push and (when enabled) SMS in batches. Each channel claims rows the same way email does.
  - Rename or generalise `deliverQueuedEmails` to `deliverQueued`.
- **Preferences:**
  - A `notification_prefs` table (or columns on `profiles`): per type group and per channel, plus a `marketing` flag.
  - `queue_notification` drops channels the user turned off. Delivery re-checks them.
  - Bereavement sellers get only transactional messages.
  - Settings live at `/me` → "Notifications".
- **Quiet hours** are applied at delivery. Push and SMS rows due between 9pm and 7am (the sale's or user's timezone, defaulting to `launch_timezone`) wait until 7am.
  - The exception is `waitlist_offer` within 2 hours of the slot.
  - Email isn't held.
- **Unsubscribe** (Spam Act):
  - Every marketing or digest email gets a signed one-click link (`List-Unsubscribe` plus a page).
  - Transactional emails (bookings, changes) don't need one, but link to the settings page.

### 2. Web push

- `push_subscriptions (id, user_id, endpoint unique, keys jsonb, user_agent, created_at, last_ok_at)`, with RLS so the owner manages their own rows.
- Send with the **`web-push`** npm library and VAPID keys. It's free, so no new paid service.
- New environment variables, to add to `.env.example`:
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
  - `VAPID_PRIVATE_KEY`
  - `VAPID_SUBJECT` (`mailto:` for the operator's address, set by the owner)
- Serwist service worker:
  - Add `push` and `notificationclick` handlers.
  - The payload carries only a title, short body and URL. **No addresses or names in push payloads.**
  - Delete a subscription when the push service returns 404 or 410.
- Ask for permission only at a moment that explains why: joining the waitlist (decision 103 already asks), booking, or turning alerts on. Never on first load.
- iPhone: web push works only when the app is added to the Home Screen (iOS 16.4+). Show a short "Add to Home Screen" note to iPhone users on those prompts.

### 3. SMS

- Write `SmsProvider` like `BillingProvider`: a `fake` provider that only logs, and a `twilio` provider later. Off unless `SMS_PROVIDER=twilio`.
- Decide with the owner what to do with the old queued `sms` rows (TODO). Recommended:
  - Mark them `logged`.
  - Stop queuing `sms` until Twilio is approved.

### 4. Saved searches and alerts

- `saved_searches` as in the spec. Limits come from `app_settings`: free 1 with a daily digest, paid up to 20 with instant push or email.
- Keyword alerts are paid only.
- Matching is a SQL function reusing the discovery search (full-text plus trigram) and the radius. It runs when a sale or item becomes visible to that user, **respecting the visibility timeline**: a free member's item alert waits for the free catalogue window.
- `/me/searches` lists the saved searches, and the "Save this search" button goes on `/sales`.
- The digest job runs daily (the spec says 7am AEST). Make the time a setting.

### 5. Share kit

**Route:**

- `GET /api/share/[saleId]/[asset]`, for the seller and helpers only.
- PNGs are drawn with `next/og` (`ImageResponse`, already used for OG images): the post (1080²), the story (1080×1920) and the Facebook event cover (1920×1005).
- PDFs: the A4 street sign and the A5 flyer.
- **Never pass the address into an asset builder.** Give the builders a typed input that has no address field. Tests then assert that the rendered text and the PDF text contain neither the street nor the exact coordinates.

**PDF library:**

- Add `pdf-lib` or `@react-pdf/renderer`. Both are free; note the choice in DECISIONS.
- Check it builds on Vercel (the bundle size for serverless functions).

**QR codes:**

- Add the free `qrcode` package. The code points to the sale page with `?ref=qr`.
- Decision 90 removed QR codes from **tickets**, not from signs.

**Templates and regeneration:**

- Three templates. The spec says the seller chooses in wizard **step 8**. The wizard's last step today is `review`.
  - Recommended: a "Share your sale" screen after approval, with the template choice there and not in the wizard (open question 4).
- Generate on request and cache: set `Cache-Control`, keyed by the sale's `updated_at`. That's the "regenerated on edit" without a job.

**Captions:**

- The six from `docs/brand/share-captions.md`, filled in by a pure function in `src/lib/share/captions.ts`.
- Unit-test that no caption contains the street, a price, "!" or urgency words.
- In bereavement mode, "Friends and neighbours" comes first.

**Counting:**

- `share_events` counts a click on a share button (sale, channel).
- `page_views (sale_id, day, views)` counts views of the sale page, incremented server-side with an upsert that holds no user data.
- A visit with `?ref=` also writes `share_events.ref`.
- Seller stats on `/seller/sales/[id]`: page views, saves, bookings by time, share clicks by channel and check-ins. Reuse `src/components/insights/bits.tsx`.

### 6. Sale-day mode and updates

On sale days the seller's Bookings page shows four big buttons:

- Open door mode
- Getting paid
- Mark items sold (links into the rooms or items the seller already has)
- Post an update

**Post an update:**

- `sale_updates` holds the presets from the spec, or custom text of up to 140 characters, with a limit of 4 per day enforced in SQL.
- Updates show on the sale page next to the live banner.
- They're pushed to booked and saved buyers (respecting quiet hours and preferences).
- Presets mention discounts, so check them against decision 82 (no item prices; percentages are a pricing style and are allowed).
- In bereavement mode, use no urgency wording in the presets ("Last hour: 50% off" may need softer copy; ask the owner).

**Getting paid:**

- The PayID name and number, plus optional bank details.
- Stored readable **only by the seller and helpers** (RLS). Never in `public_sales`, never in any buyer response, never in door mode's offline cache.
- A full-screen card, with the reminder to check the money has arrived before things leave.
- Add a leak test like M3's: fetch the sale page HTML and its RSC payload, and assert the PayID isn't there.

### 7. Reminders, survey and guides

- **Seller reminders** at 24 h and 2 h before opening, linking to door mode.
- **Buyer slot reminder** 2 h before the slot (push; SMS only if enabled).
- **The new booking digest** to sellers at 6pm daily until the sale, and only if there are new bookings.
- **The post-sale survey:**
  - Emailed the day after the last sale day.
  - A short form at `/seller/sales/[id]/survey`: a 1–5 rating and a comment.
  - Results go on Insights (the spec target is 4.5/5).
  - Bereavement copy is gentle.
- **The seller guide** at `/guide/*`, as static pages:
  - Preparing the house, pricing, staffing on the day, payments, safety (two people present, cash in a bum bag, lock off rooms), leftovers, and prohibited items.
  - The spec says MDX. Plain TSX pages like `/guide/buying` are simpler; record whichever you pick.
- **Family stories and hauls** (app brand 08) are marketing content. Check with the owner whether they're in M7 or after launch.

## Open questions for M7 (recommendations in brackets)

1. **SMS:** Twilio now, or launch without SMS? [Without. Build the provider with a fake; email and push cover everything.]
2. **Push on iPhone** needs the app on the Home Screen. OK to show an "Add to Home Screen" tip, and to fall back to email when there's no push? [Yes. This is decision 103's rule, extended to every urgent message.]
3. **Who gets "Sale changed or cancelled":** booked buyers only (today), or saved buyers too, as the spec says? [Both, as the spec says. Saved-only buyers get push and email, not SMS.]
4. **Share kit templates:** choose them in the wizard (spec step 8) or on a "Share your sale" screen after approval? [After approval: the wizard stays shorter and assets need an approved listing anyway.]
5. **Sale-day presets in bereavement mode:** keep "Last hour: 50% off" and "Day 2: everything 25% off"? [Keep them, but word them without urgency, for example "From 3pm, everything half price".]
6. **The new booking digest at 6pm:** for every seller, or only when there are new bookings? [Only when there's something new.]
7. **Alert digest time:** the spec says 7am AEST. Use the launch timezone, Australia/Sydney, including daylight saving? [Yes, as a setting.]
8. **Seller guide format:** MDX or plain pages? [Plain pages, with no new build tooling.]
9. **Family stories and hauls:** M7, or after launch? [After launch, since they need real sales.]
10. **The weekend planner** (paid; travel times need Google Distance Matrix, which has a cost): M7 or later? [Later. Show bookings and saved sales in time order without travel times first.]
11. **Renewal reminders** from our own cron instead of Stripe's (decision 73)? [Ours, since it's one more scheduled email on the same pipeline.]

## Suggested order for the session

1. Check the PR and CI, and raise the items under "First things to raise".
2. Write `docs/plans/milestone-7.md`. It should cover:
   - Scope
   - The notification matrix: event, trigger, channels, timing, dedupe key, test
   - Data model and settings
   - Screens with their design references
   - Tests and open questions
3. Wireframe what the brand drawings don't cover, and ask for approval:
   - notification settings
   - saved searches
   - Share your sale
   - Getting paid
   - Post an update
   - survey
4. **While waiting, build the database layer:**
   - prefs, the dedupe key, `push_subscriptions`, `saved_searches`, `sale_updates`, `share_events`, `page_views` and payment details
   - the scheduled functions with `p_now`
   - the `pg_cron` jobs
   - SQL tests with a fixed clock for every row of the notification table. This is acceptance criterion 1.
5. Delivery: generalise the cron route to push (with `web-push` and VAPID) and the fake SMS. Then quiet hours, unsubscribe and preferences.
6. Screens:
   - notification settings
   - push permission prompts
   - `/me/searches`
   - Share your sale, with assets, captions and a no-address test (acceptance criterion 2)
   - sale-day buttons, Getting paid and Post an update
   - seller stats
   - the survey
   - `/guide/*`
7. Run everything (commands below) and tick the criteria in the plan. Update `DECISIONS.md` (from 137), `TODO.md` and this file. Take 390 px screenshots for the owner. Commit and push, then **stop** and summarise (CLAUDE.md rule).

## Testing "fires once, at the right time"

- **SQL (`supabase/tests/70_notifications.sql`):** for each scheduled event:
  - Call its function with `p_now` just before the due time: no row.
  - Call it at the due time: one row per channel.
  - Call it again, at the same time and later: still one row.
  - Also check quiet hours, preferences off, the bereavement no-marketing rule, and that a free member's address-reveal waits for the free reveal time.
- **Vitest:**
  - Delivery: claim once, quiet-hours hold, 410 removes the subscription. Use a fake push sender, a fake SMS provider and a pinned clock.
  - Captions: no address, price, "!" or urgency words.
  - The asset input type has no address.
- **Playwright** (sale times relative to the real clock, decision 55):
  - Turning a notification type off in settings.
  - Saving a search.
  - Share your sale: download each asset, and assert the street isn't in the PNG's source data or the PDF's text.
  - Posting an update appears on the sale page.
  - The Getting paid card never appears for buyers.
- Push can't be received in headless Chromium in a useful way. Test the subscription API and the service worker handler as a unit; don't test real delivery.

## Key decisions to know (full list in `DECISIONS.md`)

- **37:** `sales.status` doesn't move to `live` or `ended` until a cron does it. M7 decides.
- **55:** Playwright can't fake the server's clock. Sale times in e2e tests are relative to now; SQL and Vitest use fixed clocks.
- **73:** renewal reminders, Stripe's or ours.
- **80:** scheduled jobs run on Supabase `pg_cron` plus `pg_net`, with the URL and secret in Vault.
- **81:** address reveal by tier. Free members get it `free_address_reveal_hours` before opening.
- **82, 101:** no item prices anywhere.
- **90:** booking codes, no QR code on tickets.
- **92, 102, 103:** waitlist offers go by push and in-app, with email when there's no push. They're written once for every channel.
- **124:** internal functions are closed to `anon` and `authenticated` (`revoke … from public, anon, authenticated`). Do this for every new internal function.
- **127:** door mode's offline list lives on the phone. Never put payment details in it.
- **129:** queued notifications are claimed (`sending`) before sending.
- **132:** no phone numbers; "Ask for help" in the app.
- **133:** bookings are for 1–2 adults, and children come free. Copy says "adults".
- **135, 136:** the search log without people, and Insights. Seller stats should share its building blocks.

## Waiting on the owner (none of these block starting M7)

1. ~~Merge the PR~~ Done 9 Dec.
2. Accounts and keys:
   - ~~Hosted Supabase and Vercel~~ Done 9 Dec (see "Hosted setup").
   - Google Maps: a browser key and a server key.
   - **A domain for Resend.** Resend is set up, but until a domain is verified it only delivers to the owner's own address.
   - Stripe (after an ABN).
   - **Twilio (paid; needs a go-ahead).**
   - PostHog (confirm).
   - VAPID keys can be generated by us (`npx web-push generate-vapid-keys`). They're stored as env vars, never committed.
3. Product name and domain. `NEXT_PUBLIC_APP_NAME` is a placeholder. The share kit prints the app URL, so this matters more now.
4. Who signs the condolence cards.
5. The launch date, which sets `founding_until`.
6. A lawyer's review of the terms, privacy policy, refund policy and subscription flow. M7 adds marketing consent and unsubscribe (Spam Act).
7. When to stop reviewing every listing (decision 59).
8. The answers to "Open questions for M7".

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
- Still true after M6: a booking reveals the address at reveal time, not earlier, and nobody sees who else booked. **M7 must keep it in every notification, push payload, share asset and caption.**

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

## Hosted setup (done 9 Dec 2026)

Decisions H1–H6 in `DECISIONS.md` explain the choices.

**Where everything is:**

- **Vercel:** project `estate-sales`, production at https://estate-sales-mu.vercel.app, built from `main`. Previews build from every branch.
- **Supabase:** project `estate-sales`, ref `jusjppdecwvyaqhxdrap`, Sydney (`ap-southeast-2`), free plan.
- **Resend:** no domain yet. Keys: "Supabase sign-in emails" and "Vercel app" (sending only), "Agent setup" (full access, setup only).

**Vercel environment variables (Production and Preview):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the publishable key), `SUPABASE_SERVICE_ROLE_KEY` (secret), `RESEND_API_KEY` (secret), `EMAIL_FROM` (`Estate Sales <onboarding@resend.dev>`). `NEXT_PUBLIC_SITE_URL` is set on Production only. Nothing else is set yet.

**Supabase, as loaded:**

- Migrations up to `20261212070000_followups` (the 15 from M1–M6), each recorded in `supabase_migrations.schema_migrations`. Seed run once.
- 35 tables in `public`, RLS on every one. `fake_billing_objects` has no policies on purpose.
- `postgis`, `pg_trgm`, `pg_cron` and `pg_net` installed. The 3 cron jobs are active.
- Auth: site URL, the redirect allow list (H1), 6-digit codes, confirmations off, both templates, SMTP through Resend, 30 emails an hour.
- The owner's account is `admin` (recorded in `admin_audit`).

**Applying new migrations (M7 and later):** after the branch merges, apply only the new files in order: through the Management API as in H2 (a Claude cloud session for this repo can, using the network secret for `api.supabase.com`), or with `npx supabase link` and `npx supabase db push` from a machine with the database password. Record each in `supabase_migrations.schema_migrations`. Never re-run old files.

**Still to do:**

- **Preview sign-in:** `NEXT_PUBLIC_SITE_URL` is production-only, so sign-in links from a preview land on production. Fix: fall back to `https://${VERCEL_URL}` when the variable is unset (H1 already allows preview addresses).
- **Notification delivery:** add `CRON_SECRET` in Vercel, then the Vault secrets `app_url` (`https://estate-sales-mu.vercel.app`) and `cron_secret` (same value). Until then `call_app_job` does nothing.
- **Resend domain:** add a sending subdomain (for example `mail.<domain>`), then change `EMAIL_FROM` in Vercel and the sender in Supabase's SMTP settings. Delete the "Agent setup" key when setup is finished.
- **M7:** the VAPID keys in Vercel.
- Google Maps keys (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`). Until then address search fails on the hosted site. `GEOCODER_FAKE=1` is fine on Preview only.
- The Google sign-in provider, when wanted.
- Never set `GEOCODER_FAKE` or `BILLING_FAKE_ALLOWED` on Production.
- Check Vercel's terms on commercial use of the free plan; the spec moves to Vercel Pro and Supabase Pro at launch.

**Stripe:** follow the switch-over checklist in `docs/plans/milestone-5.md`.

## Architecture in one screen

- **Next.js 15 App Router:**
  - Server Components and server actions.
  - Route handlers only for:
    - webhooks
    - door-mode manifest and sync
    - calendar files and the cover image
    - the `/api/cron/*` routes that `pg_cron` calls through `pg_net`
  - Tailwind v4, with shadcn/ui in `src/components/ui`, restyled to the brand (Fig colourway, decision 99).
  - The Serwist PWA. The service worker is `src/app/sw.ts`; door mode's shell is cached (127).
  - Sentry with no personal data.
- **Supabase:**
  - Postgres 17 with PostGIS and pg_trgm, in the `extensions` schema.
  - RLS on every table, with policies in the same migration. `supabase/tests/00_rls_enabled.sql` fails if any table has RLS off.
  - Security definer functions for every status change, using `set search_path = ''`.
  - Internal ones are closed with `revoke … from public, anon, authenticated` (124).
  - `trusted_now(p_now)` accepts a fake clock only from `service_role`.
- **Migrations** (`supabase/migrations/`):
  - `…_foundations`: profiles, roles, `app_settings`, `admin_audit`.
  - `…_sellers_and_listings`: seller profiles, sales, sale days, photos, care tasks, reviews, notifications.
  - `…_discovery`: `member_tier`, `public_sales`, search, saved sales.
  - `…_walkthrough`: rooms, items, helpers, catalogue windows.
  - `…_saved_sales_free_limit`.
  - `…_memberships`: billing tables.
  - `…_remove_keep_list`.
  - `…_entry_queue`: slots, bookings, waitlist, `book_slot`, `queue_notification`.
  - `…_entry_queue_jobs`: `pg_cron`, `call_app_job`.
  - `…_no_item_prices`.
  - `…_safe_temp_deletes`.
  - `…_entry_queue_v2`: one waitlist per day, `urgent_channels`, `has_push`.
  - `…_entry_queue_screens`.
  - `…_internal_functions`.
  - `…_followups`: tidy times, adults, leaving, help, `search_log`, `admin_insights`, `sale_summary`.
- **Auth:** `src/lib/auth.ts` provides `getCurrentUser`, `requireUser` and `requireAdmin`. Admin pages return 404 rather than 403. Call these in every protected page **and** action.
- **Code by area:**

  | Path                   | What's there                                                                       |
  | ---------------------- | ---------------------------------------------------------------------------------- |
  | `src/lib/discovery/`   | filters, formatting, calendar, share links, queries (with `logSearch`)             |
  | `src/lib/walkthrough/` | rooms and photo tips                                                               |
  | `src/lib/listing/`     | options (`SLOT_MINUTES`, `MAX_PARTY`, `HALF_HOURS`), schemas, steps                |
  | `src/lib/billing/`     | billing                                                                            |
  | `src/lib/entry/`       | `format.ts` (ticket phases, door statuses, `applyDoorEvent`), `seller.ts`, queries |
  | `src/lib/help/`        | help requests                                                                      |
  | `src/lib/insights.ts`  | Insights                                                                           |
  | `src/lib/email/`       | `send.ts`, `deliver-queued.ts`, `templates/*`                                      |
  | `src/lib/seller/`      | seller data access and `copy.ts`                                                   |
  | `src/lib/photos/`      | photos                                                                             |
  | `src/lib/time.ts`      | time helpers                                                                       |
  | `src/lib/settings.ts`  | typed `app_settings`                                                               |

- **Time and tests:**
  - Sale-local times become `timestamptz` in SQL using the sale's timezone.
  - SQL tests rely on `now()` being fixed inside a transaction, or pass `p_now`.
  - Vitest pins the clock.
  - Playwright sets sale times relative to the real clock (55). The `makePublishedSale` fixture in `tests/e2e/fixtures.ts` takes `tidy: true` for on-the-half-hour times.
- **Privacy:**
  - Photos live in a private bucket, have EXIF stripped and are served through signed URLs.
  - Door mode's offline list holds a first name and last initial only (96).
  - The search log has no user details (135).

## Routes built so far

- **Public:**
  - `/`, `/sales`, `/sales/[slug]` (with OG and Twitter images), `/sales/[slug]/items/[itemId]`
  - `/search`, `/sell`, `/membership`, `/membership/welcome`, `/membership/founding`
  - `/refunds`, `/guide/buying`, `/help`
  - `/login`, `/signup`, `/sitemap.xml`, `/robots.txt`, `/~offline`
- **Buyer:**
  - `/me`, `/me/weekend`, `/me/bookings`, `/me/bookings/[id]`, `/me/bookings/[id]/later`
  - `/me/membership/cancelled`, `/me/membership/switch`
- **Seller:**
  - `/seller`, `/seller/onboarding/[step]`, `/seller/sales/new`, `/seller/sales/[id]`
  - `/seller/sales/[id]/edit/[step]`: basics, dates, location, entry, rooms, pricing, buyer-info, review
  - `/seller/sales/[id]/rooms/[roomId]`, plus `/items/[itemId]`
  - `/seller/sales/[id]/helpers`
  - `/seller/sales/[id]/entry` (Bookings, with "After your sale"), `/entry/help`, `/entry/open-late`
  - `/seller/sales/[id]/door/[dayId]` (door mode)
  - `/invite/[token]`
- **Admin:**
  - `/admin`, `/admin/review`, `/admin/review/[id]`
  - `/admin/care`, `/admin/help`, `/admin/insights`
  - `/admin/billing`, `/admin/billing/[userId]`, `/admin/promo-codes`
- **Test billing:** `/billing/test/checkout/[id]` and `/billing/test/portal`.
- **API:**
  - `/api/stripe/{checkout,portal,webhook}`
  - `/api/sales/[id]/cover`
  - `/api/calendar/[file]`
  - `/api/door/[saleDayId]/{manifest,sync}`
  - `/api/cron/notifications`
  - `/auth/callback`, `/auth/confirm`

## Milestone 6 in brief

**Booking:**

- A sale day has times (slots) every 15 or 30 minutes. Each has a number of places, counted in adults.
- `book_slot()` locks the slot, so 50 concurrent bookings on a 10-place slot make exactly 10 (`supabase/tests/concurrency.sh`).
- Members' hour gives paid members the first hour. It opens to everyone 24 h before if it isn't full.
- One waitlist per day, which opens when every time is full. Offers are held for 15 minutes.
- Buyers can move to a later time, walk in instead, or cancel, any time until the day closes.

**The ticket:**

- A 4-character code, with no QR code.
- "I'm here" works from 30 minutes before the slot.
- "Running late" with "I'm on my way" (how long?), and "I've left".
- "You've missed your time" offers the next free time, walking in, or not coming.

**The seller:**

- Bookings page; "Not ready to open?" (delay 15 or 30 minutes).
- "Need help?" covers "Ask for help" and "Nobody's here yet?" reports, which alert the admin.

**Door mode** (offline, IndexedDB queue, idempotent `door_sync`):

- The line for the current time, with statuses Not here yet, Here, Inside, Absent and Left.
- Admit with counts of adults and children.
- Roll call, with early birds when there's room.
- Find a name.
- The walk-in counter, and how many are inside the house.

**Missed bookings:** recorded by cron, only if the family used door mode (125). Copy never says "strike".

**Notifications:** queued rows, with email sent by the cron route. Push and SMS rows wait for M7.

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

- The admin nav has 7 tabs. A row that can't wrap widens the **mobile layout viewport** (it was 523 px on Android) and breaks clicks in e2e tests. Keep nav rows `flex-wrap`, and check new screens at 390 px for horizontal overflow.
- A function marked `stable` can't create temp tables; use CTEs (`admin_insights`).
- E2E runs leave rows behind. If an SQL test like `30_discovery` fails after a Playwright run, `npx supabase db reset` and run it again before debugging.
- In a fresh container after a restart, Docker may not start: remove stale pid files (`/var/run/docker.pid`, `/run/containerd/containerd.pid`), then `dockerd &`.
- When fixing text with `sed`, a replacement containing `&` inserts the match. Use Python for JSX edits.

## Handling a deletion request before M8 (decision 78)

1. Go to `/admin/billing` and find the person by email. If they have a membership, refund if the policy says so, and end it.
2. **Before deleting**, if they ever paid: export their rows from `billing_payments` and `billing_refunds`. Deleting the user currently cascades to these.
3. In Supabase (Authentication → Users), delete the user. Remove their `<sale id>/` folders from the `sale-photos` bucket by hand.
4. Note the request and the date in `admin_audit`.

## Git

- Commit and push only to the session's branch. Never open a PR without the owner's yes.
- Commit messages end with the session's attribution lines. Don't put model names in commits or files.
- Never commit `.env.local` or keys, including VAPID private keys. Keep `.env.example` current.
- Delete any throwaway screenshot spec (`tests/e2e/zz-*.spec.ts`) before committing.
