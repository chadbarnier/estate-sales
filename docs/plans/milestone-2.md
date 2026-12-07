# Milestone 2 — Seller onboarding and listing wizard

Spec sections: "Seller onboarding and care", "Listing creation", "Admin console and moderation" (review queue, care tasks).

## Acceptance criteria

- [x] A seller can create, save, resume and submit a full listing on a phone
- [x] Choosing "loss of a loved one" + card creates a care task visible in `/admin/care`
- [x] Admin can approve, request changes or reject; seller is emailed

Status: all three pass in Playwright on the Android and desktop projects (`tests/e2e/seller.spec.ts`, `tests/e2e/admin-review.spec.ts`), and the SQL tests cover the same rules at the database. The iPhone (WebKit) project runs in CI only, because the WebKit download is blocked in the build sandbox.

## Answers from the product owner (Dec 2026)

- Launch city: **Sydney** (`launch_city`, `launch_bbox`, default timezone `Australia/Sydney`).
- Founding period: **6 months** from launch (`founding_period_months = 6`; `founding_until` is set to launch date + 6 months when the launch date is fixed).
- Item prices: **not required** (affects M4).
- Product name and card signatory: still to be confirmed.

## Database (`…_sellers_and_listings.sql`)

- `seller_profiles` (spec columns + `onboarding_step`, `onboarded_at`, `helpers_expected`, `sale_timing`, `sale_suburb`, `sale_postcode`). `seller_mode` and `marketing_opt_out` are set by a trigger from `sale_reason`, never by the client. Owner + admin only.
- `sales` (spec columns + `slug`, `submitted_at`, `review_message`). Seller can only edit while the sale is editable; `status`, `published_at`, `slug`, `fuzzed_center`, `owner_id` change only through database functions.
- `sale_days` with per-day entry settings. Local date/time → `timestamptz` is done in SQL with the sale's IANA timezone (handles daylight saving).
- `sale_photos` (+ `alt_text`). Files in a **private** Storage bucket; only the server (service role) writes to it after checking ownership.
- `care_tasks`: created by triggers (condolence card when bereaved + opted in, due in 3 business days; concierge call when requested). Admin only.
- `sale_reviews`: history of admin decisions with checklist and message.
- Functions: `save_sale_days`, `set_sale_location` (sets `fuzzed_center` once per address: random point within 400 m), `submit_sale_for_review` (re-checks every required field in SQL), `withdraw_sale_from_review`, `review_sale` (admin only, audited).
- Status flow: `draft → in_review → scheduled` (approve) / `→ draft` with message (changes requested) / `→ rejected`.

## App

- **Seller onboarding** `/seller/onboarding/[step]`: one question per screen, every question skippable, answers saved on each step, conditional steps (card only for bereavement, move-in date only for care). Collection notice on every screen. Mobile verification by SMS code through Supabase Auth phone change (needs Twilio in Supabase; behind `NEXT_PUBLIC_SMS_VERIFY`).
- **Seller modes**: copy helper picks gentle wording in bereavement mode (no urgency, no exclamation marks); "Talk to a person" on every seller screen in bereavement mode (a smaller "Need help?" link otherwise); care-move date suggestions finishing ≥ 5 days before move-in.
- **Seller dashboard** `/seller`: sales with status, next-step checklist, latest review message.
- **Listing wizard** `/seller/sales/new` → `/seller/sales/[id]/edit/[step]`, steps: basics, dates, location, entry, photos, buyer info, review. Every step saves the draft. Catalogue (M4) and share kit (M7) steps are added by those milestones.
  - Location: Google Places (New) autocomplete when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set, manual structured entry otherwise (geocoded server-side when a key is available). Privacy preview of what guests and members see before reveal.
  - Photos: client resizes to 2000 px; server re-encodes with sharp (auto-rotate, max 1600 px, **all metadata stripped**), uploads to Storage. 5–40 photos, reorder, cover, alt text, warning not to photograph mail, documents, family photos or faces.
  - Prohibited items list shown in the wizard.
- **Admin**: `/admin/review` queue (oldest first, 24 h target), detail page with photos, every field, exact address, launch-area check and the spec checklist; approve / request changes / reject. `/admin/care` queue with mark-done + cost. Admin nav.
- **Email**: Resend + React Email templates for approved / changes requested / rejected. Without `RESEND_API_KEY` emails are written to the server log (dev) — tests assert on a recorded outbox.

## Tests

- Vitest: step schemas, completeness check, care-move date suggestion, business-day due dates, copy tone (no "!" / urgency words in bereavement copy), email rendering.
- SQL: RLS for every new table, status can't be forged, submit validation, care task triggers, review function permissions, fuzzing distance ≤ 400 m and stable.
- Playwright (phone viewports): onboarding → wizard → save & resume → submit; bereavement + card → task in `/admin/care`; admin approve / request changes / reject → email recorded.
