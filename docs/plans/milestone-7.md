# Milestone 7: Notifications, share kit and sale-day mode (plan)

Source of truth: `docs/SPEC.md`, "Notifications", "Sharing, social graphics and signage", "Discovery" → "Saved searches and alerts", the tier table in "Membership tiers and permissions", "Seller onboarding and care" (tone, bereavement mode, seller guide), "Data model" and "Routes, screens and API". The owner's answers are decisions 137–147.

Design references: `docs/brand/app-brand.html` 01–03 (seller colour and type), 05 (Home after going live, Share your sale, Getting paid), 07 (Captions, ready to copy), 08 (guides). `docs/brand/share-captions.md` (the six approved captions). `docs/brand/ephemera-kit.html` (locked visual rules).

## Scope

- **One notification pipeline**: every event is a queued row through `queue_notification`, with a dedupe key so it fires once. Delivery by email (Resend), web push (`web-push`, VAPID) and SMS (built with a fake provider, off for launch, decision 137).
- **Scheduled jobs** on `pg_cron` (decision 80): reveal, reminders, digests, survey, alerts, membership reminders, sale status.
- **Preferences**: per type group and channel at `/me` → Notifications, a marketing flag, quiet hours (9pm–7am), one-click unsubscribe, no marketing in bereavement mode.
- **Saved searches and keyword alerts**: `/me/searches`, "Save this search" on `/sales`, free daily digest, paid instant.
- **Share kit**: "Share your sale" (`/seller/sales/[id]/share`, decision 140), three templates, post, story and event cover PNGs, A4 sign and A5 flyer PDFs with QR codes, the six captions, share and visit counting.
- **Sale-day mode** on the Bookings page: Open door mode, Getting paid, Mark items sold, Post an update.
- **Seller stats**, **post-sale survey**, **seller guide** `/guide/*` (plain pages, decision 144).
- `sales.status` moves to `live` and `ended` by a small idempotent job (decision 37).

Not in M7: SMS sending for real (137), family stories and hauls (145), weekend planner travel times (146), admin pages and account deletion (M8).

## Acceptance criteria

- [ ] Each notification in the Notifications table fires once, at the right time, in tests with a mocked clock
- [ ] Share-kit assets never include the street address

## The notification matrix

Every row is queued with `dedupe_key`; a second attempt with the same key does nothing (`on conflict do nothing`). Push needs a subscription; where there's none, urgent messages also go by email (138). SMS rows are not queued while SMS is off (137).

| Event                                 | Recipient                     | Channels                        | Trigger and timing                                                                                                                              | Dedupe key                                                                                                   | Test                                                           |
| ------------------------------------- | ----------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Listing approved / needs changes      | Seller                        | email, push                     | `review_sale()` queues (moves off the direct send)                                                                                              | `review:<review id>:<channel>`                                                                               | SQL: one row per channel per review                            |
| New booking summary                   | Seller                        | email                           | `queue_booking_digests(p_now)`, daily 6pm sale-local, only with new bookings since the last one (142), until the last sale day                  | `booking_digest:<sale>:<local date>`                                                                         | SQL: 5:59pm none, 6pm one, rerun one, no new bookings none     |
| Sale reminder + door mode link        | Seller and helpers            | email (sms off)                 | `queue_reminders(p_now)`: 24 h and 2 h before Day 1 opens                                                                                       | `sale_reminder_24h:<sale>:<user>` / `_2h`                                                                    | SQL: before, at, again                                         |
| Booking confirmation                  | Buyer                         | email, push                     | `book_slot()` (exists)                                                                                                                          | `booking_confirmed:<booking>:<channel>`                                                                      | SQL: book once → one row per channel                           |
| Address revealed                      | Saved or booked buyers        | push, email                     | `queue_reveals(p_now)`: at the reveal time for that buyer's tier (paid: `address_reveal_hours`; free: `free_address_reveal_hours`, decision 81) | `address_revealed:<sale>:<user>`                                                                             | SQL: paid at 48 h, free not until 2 h; once                    |
| Slot reminder                         | Buyer                         | push (+ email fallback)         | `queue_reminders(p_now)`: 2 h before the slot; follows a changed slot                                                                           | `slot_reminder:<booking>:<slot>`                                                                             | SQL: before, at, again; moved booking reminds for the new slot |
| Waitlist spot available               | Buyer                         | push, in_app (+ email fallback) | on release (exists), 15-min hold                                                                                                                | `waitlist_offer:<waitlist row>:<offer time>`                                                                 | SQL (exists) plus dedupe                                       |
| Sale changed or cancelled             | Booked and saved buyers (139) | push, email                     | the change functions (exist) plus saved-only buyers                                                                                             | `<type>:<sale>:<change id>:<user>`                                                                           | SQL: saved-only buyer told once                                |
| Sale-day update                       | Booked and saved buyers       | push                            | `post_sale_update()`, max 4 per sale day                                                                                                        | `sale_update:<update>:<user>`                                                                                | SQL: 5th update refused; one push each                         |
| Saved search / keyword alert          | Buyer                         | push or email (their choice)    | paid: `match_saved_searches(p_now)` every 5 min; free: daily 7am digest (143). Only once the content is visible to that user                    | `alert:<search>:<sale or item>` / `alert_digest:<search>:<local date>`                                       | SQL: free catalogue item waits for the free window; once       |
| Trial ending, payment failed, renewal | Buyer                         | email                           | trial and renewal from `queue_membership_reminders(p_now)` (147); payment failed on the webhook                                                 | `trial_ending:<subscription>:<trial end>`, `renewal:<subscription>:<period end>`, `payment_failed:<invoice>` | SQL and Vitest                                                 |
| Post-sale survey                      | Seller                        | email                           | `queue_surveys(p_now)`: 9am sale-local the day after the last sale day                                                                          | `survey:<sale>`                                                                                              | SQL: before, at, again; cancelled sale none                    |

Also queued by M6 and now delivered by push: `marked_absent`, `sale_delayed`, `booking_paused`, `booking_tentative`, `waitlist_offer_lapsed`, `nobody_here`, `nobody_here_admin`, `help_request` (admins, push on sale days), `help_reply`.

**Quiet hours** (at delivery): push and SMS due 9pm–7am in the sale's timezone (or `launch_timezone`) wait until 7am, except `waitlist_offer` within 2 h of the slot. Email is never held.

**Privacy in every message**: push payloads carry a title, a short body and a URL only, never an address or a name. Emails include the street only when that buyer may already see it (the reveal email itself, a booking after reveal).

## Data model (migrations with RLS and policies in the same file)

- `notifications`: add `dedupe_key text unique`, `deliver_after timestamptz` (quiet hours), `attempts int`. Widen the `deliver-notifications` check to push.
- `notification_prefs (user_id pk, groups jsonb, marketing bool, updated_at)`: per group (bookings, sale updates, alerts, reminders, account) and channel. `queue_notification` drops channels the user turned off; account and safety messages can't be turned off. Owner reads and writes their own row.
- `push_subscriptions (id, user_id, endpoint unique, keys jsonb, user_agent, created_at, last_ok_at)`. Owner manages their own rows. `has_push()` starts working.
- `saved_searches` as in the spec, plus `last_matched_at`. Limits in `app_settings`: free 1, paid 20; keyword alerts paid only, checked in SQL.
- `sale_updates (id, sale_id, sale_day_id, author_id, preset, body ≤ 140, created_at)`. Public read through a function that returns only updates for visible sales. Seller and helpers write through `post_sale_update()` (4 per day).
- `share_events (id, sale_id, channel, ref, created_at)` and `page_views (sale_id, day, views)`: written only by server functions, no user data. Seller, helpers and admins read their own sale's totals.
- `sale_payment_details (sale_id pk, payid_name, payid, bank_name, bsb, account)`: readable and writable only by the owner and helpers. Never in `public_sales`, any buyer response or door mode's offline list (127).
- `sale_surveys (sale_id pk, rating 1–5, comment, created_at)`: the owner writes once; admins read for Insights.
- `sales.share_template` (1–3).
- Scheduled functions taking `p_now` through `trusted_now`, closed to `anon` and `authenticated` (124): `queue_reveals`, `queue_reminders`, `queue_booking_digests`, `queue_surveys`, `match_saved_searches`, `queue_alert_digests`, `queue_membership_reminders`, `update_sale_status`. `pg_cron` jobs in a migration that skips itself without `pg_cron`.
- Old queued `sms` rows become `logged` (137). Remove the unused `support_contact` seed row.

**New settings (`app_settings`)**: `quiet_hours_start` 21, `quiet_hours_end` 7, `sale_updates_per_day` 4, `update_max_chars` 140, `booking_digest_hour` 18, `alert_digest_hour` 7, `seller_reminder_hours` [24, 2], `slot_reminder_hours` 2, `survey_hour` 9, `saved_searches_free` 1, `saved_searches_paid` 20.

**New environment variables** (`.env.example`): `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SMS_PROVIDER` (unset or `fake`), `UNSUBSCRIBE_SECRET`.

**New packages (all free):** `web-push`, `qrcode`, `pdf-lib`.

## Screens

Brand drawings count as approved (decision 98). New wireframes are needed only for the screens marked ✎, on the design canvas page "Notifications, sharing and sale day (M7)".

- `/me` → Notifications ✎: per group, on or off per channel, marketing, "Turn on app notifications" with the iPhone Home Screen tip (138).
- Push prompts at booking, joining the waitlist and turning on alerts, never on first load.
- `/me/searches` ✎ and "Save this search" on `/sales`.
- `/seller/sales/[id]/share`: Share your sale (app brand 05, 07): template choice, downloads, captions with copy buttons ("Friends and neighbours" first in bereavement mode).
- `/seller`: Home after going live with the gentle checklist (app brand 05) and seller stats ✎ (page views, saves, bookings by time, share clicks by channel, check-ins), using `src/components/insights/bits.tsx`.
- Bookings page on sale days: four big buttons around the existing page.
- Getting paid (app brand 05): the details form, and a full-screen card with the reminder to check the money has arrived.
- Post an update ✎: presets (gentle wording in bereavement mode, 141) or custom text; shown on the sale page beside the live banner.
- `/seller/sales/[id]/survey` ✎: a 1–5 rating and a comment, with gentle bereavement copy.
- `/guide/*`: the seller guide (app brand 08): preparing the house, pricing, staffing on the day, payments, safety, leftovers, prohibited items.
- `/unsubscribe`: one-click, signed link.

## Tests

- **SQL** (`supabase/tests/70_notifications.sql`, `71_share_and_sale_day.sql`): for each scheduled event, call with `p_now` just before (none), at (one per channel) and again later (still one). Quiet hours, preferences off, bereavement with no marketing, the free reveal and free catalogue window, RLS for every new table (payment details invisible to buyers and guests).
- **Vitest**: delivery claims once, quiet-hours hold, 404/410 removes a subscription (fake push sender, fake SMS, pinned clock); captions have no street, price, "!" or urgency words; the asset input type has no address field; preset wording; unsubscribe signature.
- **Playwright** (`android`, `desktop`): turn a type off in settings; save a search; download each share asset and check the street isn't in the PNG's data or the PDF's text; post an update and see it on the sale page; Getting paid never appears for buyers (HTML and RSC payload).
- Real push delivery isn't tested in a headless browser: the subscription API and the service worker handler are tested as units.

## Order of work

1. Wireframes ✎ for the owner, then the database layer and SQL tests while waiting (criterion 1).
2. Delivery: push, fake SMS, quiet hours, preferences, unsubscribe.
3. Screens: notification settings, push prompts, saved searches, Share your sale (criterion 2), sale-day buttons, Getting paid, updates, seller stats, survey, guide.
4. Full checks, 390 px screenshots for the owner, close the milestone.

## Open questions

None blocking. Waiting on the owner as before: Resend and a verified domain (nothing is really emailed until then), product name and domain (printed on the share kit), VAPID subject email.

## Changes after the wireframe review (9 Dec, decisions 148–154)

Screens: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq, page "Notifications, sharing and sale day (M7)".

- Sale-day updates also go to the waitlist, and to people who've been unless they stop them. Adds a per-sale mute, the "After I've been to a sale" setting and the "Thanks for coming" choice (148).
- "Is anything left?" after the survey; the answers are stored for our team (149).
- Saved searches: words plus tags from a grouped list kept in settings; no sale type (150).
- Share kit: one design in square, portrait and story sizes, built from the sale's photo, suburb, dates and tags. Other formats are tucked away, and there are six caption buttons (151). `sales.share_template` dropped.
- `/me` gains Saved searches and Notifications links.
- Previews use their own address for sign-in links (154).
