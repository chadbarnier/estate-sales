# Working to-do list

The running list of what's left, from the review of Milestones 1–5 against `docs/SPEC.md`, the milestone plans and `docs/DECISIONS.md` (8 Dec 2026). Tick items here as they're done; move finished sections out once a milestone closes.

## Milestone 6 closed (9 Dec 2026)

Milestone 6 and the owner's follow-ups are done. All five acceptance criteria pass, along with the follow-up checklist. Final checks on 9 Dec:

- Locally:
  - Lint, typecheck and Prettier: clean.
  - Vitest: 169 passed.
  - SQL tests on a freshly reset database: all passed, including 50 concurrent bookings making exactly 10.
  - Production build: succeeded.
  - Playwright, Android and desktop: 64 passed, 12 skipped on purpose.
- In CI, on pull request #1: every check green, including iPhone.

**Left over:** see "Left after Milestone 6" below. **Next:** Milestone 7 (see `docs/HANDOFF.md`).

Legend: **[owner]** needs the owner (a decision, an account or a key). **[build]** is code we can just do. **[check]** is something already built that has never been proven somewhere real.

## Contradictions found when merging the brand branch (8 Dec)

The brand branch (`claude/loving-allen-8cwatl`, brand decisions now 81–89) and the work branch (M3–M5, decisions 30–80) were written in parallel. The spec now carries the brand branch's changes. These points disagree, or were decided but not built:

- [x] **[owner] Item prices (decision 82 vs 50 and M4).** 82 says no item prices on the website or in listings. Built: standout items can carry a price shown on the item page; the listing shows the pricing style, including "Nothing over $50", "25% off" day discounts and "Half price" last hour. Which of these stay? **Done:** no item prices (decision 101).
- [x] **[build] Address reveal by tier (decision 81 vs 32).** Done in M6. Free members should see the street only `free_address_reveal_hours` (2 h) before opening; `public_sales`, the .ics file and the sale page still reveal to every signed-in user at the seller's reveal time. Fix in M6 (bookings and tickets depend on it).
- [x] **[owner] Design direction (decisions 83, 84).** The brand branch locked the stickers kit and chose the Fig colourway, but nothing built uses it, and the M6 handoff still listed design direction as waiting. Restyle now, in M6's screens only, or as a separate pass? **Done:** the whole app was restyled to the brand (decision 99).
- [x] **[owner] M6 wireframes.** The handoff asked for new wireframes; `docs/brand/app-brand.html` already draws Your entry, Checked in, Running late, Sale day: the line and Roll call. Count those as approved, and wireframe only the rest (ticket details, seller entry page, waitlist, door scanning and offline)? **Done:** the brand drawings count as approved (decision 98).
- [x] **[owner] Walk-in number (DISCUSSION 9).** Drawn as "pending" in the M6 design references. Yes or no. **Done:** no walk-in numbers in M6 (decision 100).
- Settled by the spec (no action, listed so nobody reuses the old wording): booking no longer waits for the address (rule 1); cancelling or changing is fine until the slot ends, no 2-hour cut-off (rule 5); "I'm here" from 30 minutes before until the slot ends replaces the 10-before/15-after window; missed bookings replace strikes in all buyer copy; the door list shows first name and last initial (the M6 handoff had recommended no names).
- Smaller: the spec still says free accounts save "up to 10" (decision 63 made it 3) and "seven milestones" (decision 77 added M8). The spec isn't edited by us; the decisions win.
- Not M6: "Just the basics" listing with 3 photos (DISCUSSION 6, decision 113) would change decision 47 (5 photos across 2 rooms). Decided; a later task (see below).

## Left after Milestone 6 (9 Dec)

- [ ] **[owner] Hosted cron setup.** Store `app_url` and `cron_secret` in Supabase Vault and set `CRON_SECRET` in Vercel, or booking emails stay queued.
- [ ] **[build, M7] Push notifications.** Waitlist offers, "opening late" and "marked absent" queue `push` rows that nothing sends yet; email covers offers and delays meanwhile (decision 103).
- [ ] **[build] Clear door mode's saved list on sign-out** (decision 127). Today it clears after the day ends.
- [x] **[check] iPhone Playwright for M6** (WebKit isn't available in the cloud sandbox). **Done (9 Dec):** green in CI on the pull request.
- [ ] **[build] Seller "Bookings" link from the listing editor**, not only the dashboard.
- [ ] **[build, M7] Push for help replies** (`help_reply`) and sale-day help messages to admins: queued as `push` rows, sent once push exists. Until then the person sees our reply on `/help`.
- [ ] **[build] Unread help replies**: a dot on the account tab or the seller dashboard when our team has replied (today it's the notification and `/help`).
- [ ] **[build] Buyer-facing stats** (decision 136): wait to see what Insights shows first.
- [ ] **[check] Search log retention**: decide how long to keep `search_log` rows (no personal data, but it grows).
- [ ] **[build] Remove the unused `support_contact` row** from `supabase/seed.sql` (the setting went with decision 132).
- [ ] **[check] Old `sms` channel rows** queued by the reschedule and cancel paths: decide in M7 whether to send or drop them (decision 103 prefers app notifications).

## Review result: Milestones 1–5

All ten acceptance criteria for M1–M5 have passing tests locally (SQL, Vitest and Playwright on Android and desktop). The agreed scope is built, apart from the gaps below. The biggest risks aren't missing features. They're things that have **never run outside the cloud sandbox**: CI, iPhone, a hosted deployment, and the real Google, Resend and Stripe services.

### 1. Never run or proven ("built but unproven")

- [x] **[owner] CI has never run on any milestone work.** `.github/workflows/ci.yml` runs on pushes to `main` and on pull requests. All the work is on feature branches with no PR, and `main` still only has the starter commit. The only CI run ever was that first commit. **Fix:** open a PR from `claude/amazing-mayer-v2ti3w` to `main` (it contains M1–M5) and let CI run; fix whatever it finds; merge. Needs the owner's OK to open the PR. **Done (9 Dec):** CI runs on pull request #1 and every check passes (lint, typecheck, unit tests, build, migrations from scratch with the database tests, and end-to-end on iPhone, Android and desktop).
- [x] **[check] iPhone (WebKit) Playwright has never run.** The WebKit download is blocked in the cloud sandbox, so the `iphone` project only runs in CI. Required by the launch checklist ("Playwright suite green on iPhone and Android viewports"). Comes with the CI item above. **Done (9 Dec):** green in CI.
- [ ] **[owner] Nothing is deployed.** The spec says each milestone ends with "working, deployed software". Hosted Supabase (Sydney) and Vercel aren't set up. Steps: "Hosted setup still to do" in `docs/HANDOFF.md`.
- [ ] **[owner][check] Google Maps** code (address autocomplete, map, distance) has never run against real Google. Needs a browser key and a server key.
- [ ] **[owner][check] Google sign-in** is written but has never been used with a real Google provider.
- [ ] **[owner][check] Email**: no real email has been sent. Needs a Resend key and a verified domain. Until then emails are only logged.
- [ ] **[owner][check] Stripe**: written, never run. Follow the switch-over checklist in `docs/plans/milestone-5.md` once there's an account (and preferably an ABN).
- [ ] **[build] Deleting a user deletes their payment records.** `billing_payments`, `billing_refunds` (through payments), `subscriptions` and `trial_claims` are `on delete cascade` from `profiles`. That loses records we should keep for tax (decision 75) and forgets which card already had a trial. Fix before any real payments or deletions: keep these rows with the user detached (`on delete set null`, or anonymise instead of delete). Do it with "Delete my account" in M8 at the latest, or earlier if Stripe goes live first.
- [ ] **[build] `npm run db:test:stub`** (plain Postgres, no Docker) wasn't run in the M5 session. Run it once to make sure the stub still applies the M5 migration.

### 2. Agreed scope not built yet (M1–M5)

Small items that belong to finished milestones:

- [ ] **[build] Care move reminder: "items going with them"** (spec, seller modes table). Since decision 79 this is a reminder, not a list: in care-move mode, the photo tips should say to set aside the things going with them to the new home before photographing. Small copy change in `src/lib/walkthrough/rooms.ts` (`PHOTO_TIPS`) by seller mode.
- [ ] **[build] Status page link in the footer** (spec NFR "Availability"). Add a setting or env var for the URL (Vercel and Supabase status pages, or our own later).
- [ ] **[owner] SMS**: mobile verification at onboarding and helper invites by mobile wait for the Twilio go-ahead (paid). Until then `NEXT_PUBLIC_SMS_VERIFY=false` and helpers are invited by email only.
- [ ] **[owner] Apple sign-in**: reserved behind `NEXT_PUBLIC_AUTH_APPLE`, not built (decision 10). Needs an Apple developer account (paid). Decide whether it's needed for launch.
- [ ] **[owner] PostHog analytics** (spec stack) isn't added. It's a free tier but another account; confirm before adding.
- [ ] **[build] Card-sized photos (~600 px)** for sale cards (decision 43), before launch, then measure LCP and Lighthouse on a mid-range phone (spec: LCP under 2.5 s, Lighthouse 85+). Not measured yet.

Parked or changed on purpose (not gaps, listed so nobody re-opens them by accident):

- Item-by-item catalogue manager, camera quick-add, bulk actions: **parked** by the owner; the room-by-room walkthrough replaced it (decision 46).
- Saved sales for free accounts: **3**, not the spec's 10 (owner, decision 63).
- Promo codes are our own table, not Stripe coupons (decision 67; owner OK for now).
- Prices show no GST wording until GST registration (decision 61).
- Plan changes: monthly → yearly only (decision 64).
- **No keep list**: everything in the photographed rooms is for sale; kept things are moved out first (owner, decision 79).

### 3. Already assigned to later milestones

**M6, Entry queue** (next):

- Slots, `book_slot()`, members' hour (first hour for paid; opens to free 24 h before if not full), waitlist, cancellations, strikes, booking tickets with QR, door mode offline with sync, walk-in counter.
- "Slots available" filter and capacity-aware listings (decision 42).
- Address can't be changed once a slot is booked; changing dates after bookings frees slots and tells attendees (spec "Editing after publish").
- `/me` shows strikes; `/me/bookings/[id]`; `/seller/sales/[id]/entry`.
- Weekend planner for paid members (after M6, needs bookings; travel time needs Google Distance Matrix).
- A lapsed member keeps slots already booked (the M5 emails already promise this).

**M7, Notifications, share kit and sale-day mode**:

- Scheduled jobs on Supabase `pg_cron` (decision 80; not Vercel Cron), including moving `sales.status` to `live`/`ended` (decision 37).
- Email, SMS and web push; notification settings in `/me`; quiet hours; Spam Act consent and unsubscribe; no marketing in bereavement mode.
- Saved searches and keyword alerts, `/me/searches`, digests.
- Share kit (PNGs and PDFs, step 8 of the wizard), share stats (`share_events`, `page_views`), seller stats.
- Sale-day screen (door mode link, mark sold, post an update).
- Post-sale survey, seller guide `/guide/*`.
- Possibly renewal reminders from cron instead of Stripe (decision 73).

**M8, Admin, privacy and launch readiness** (new, decision 77):

- `/admin/users`: search, role, tier, strikes, reset strikes, suspend, read-only impersonation (logged).
- `/admin/sales`: all sales with status, bookings, check-ins; cancel or unpublish on the seller's behalf.
- Report button on every sale and item; `/admin/reports` queue with resolve notes.
- `/admin/partners` (referral partners; the table exists from M5), `/admin/settings` (`founding_until`, prices for display, first-hour default, launch area, feature flags), metrics (live sales, sign-ups, paid members, MRR, bookings, check-in and no-show rates).
- **"Delete my account"**: cancels any membership first, removes personal data, anonymises bookings, keeps payment records for tax (decision 75). Until then, by hand (below).
- Delete bereavement details 90 days after the last sale ends unless the seller asks to keep them.
- Privacy policy and terms pages; collection notice on the onboarding form (the helper line is there; a link to the privacy policy isn't).
- Rate limits on auth, booking and search (spec NFR). Recommendation: do it in Postgres, which costs nothing extra. Upstash only if that isn't enough (ask first, it's another service).
- `/how-it-works` page for buyers.
- Accessibility check (WCAG 2.1 AA) and the OWASP top-10 review.
- "Stop reviewing new listings" switch when the owner says (decision 59).

**Launch checklist** (spec): legal review done; privacy policy and terms live; 10+ sales lined up; founding period set (`founding_until`); Playwright green on iPhone and Android; Supabase Pro; a Vercel plan that allows commercial use (Pro is no longer needed for scheduled jobs, decision 80); Stripe live.

## Waiting on the owner

1. ~~Merge pull request #1~~ Done 9 Dec; Milestones 1–6 are live (see "Hosted setup" in `docs/HANDOFF.md`).
2. Answer the open questions for Milestone 7 in `docs/HANDOFF.md`, especially SMS (Twilio, paid) or no SMS for launch.
3. Accounts and keys: ~~hosted Supabase, Vercel, Resend~~ (done 9 Dec), Google Maps (2 keys), a domain for Resend, Stripe (after the ABN), Twilio (paid, needs a go-ahead), PostHog (confirm).
4. Product name and domain (`NEXT_PUBLIC_APP_NAME` is a placeholder).
5. Who signs the condolence cards.
6. Launch date (sets `founding_until`, 6 months after).
7. Logo and final brand assets (the colours and type are set, decision 99); screenshots of the M6 follow-up screens are on one page (https://claude.ai/artifact/HTP2qTGe7MG3q76LMrhktd); other screens on request.
8. A lawyer to review the terms, privacy policy, refund policy and subscription flow before launch.
9. When to stop reviewing every new listing (decision 59).

## Later tasks (decided, not in M6)

- "Just the basics" listing path with 3 photos minimum, "Room by room" stays suggested (decisions 110, 113). Needs a spec update to wizard step 5 and the publish rules.

## Handling a deletion request before M8 (decision 78)

1. `/admin/billing`, find the person by email. If they have a membership, refund if the policy says so, and end it.
2. **Before deleting**, if they ever paid: export their rows from `billing_payments` and `billing_refunds` (Stripe also keeps its own copy). Deleting the user currently deletes these too (see the gap above).
3. In Supabase (dashboard → Authentication → Users), delete the user. Their profile, seller profile, sales, saved sales and care tasks go with it (foreign keys cascade). Their photos stay in storage: remove the `<sale id>/` folders from the `sale-photos` bucket by hand (item photos are under `<sale id>/items/` in the same folder).
4. Note the request and date in `admin_audit` (or a private note until the admin pages exist).
