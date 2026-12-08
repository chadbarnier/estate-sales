# Handoff: start of Milestone 3

Read this first in a new session, then `CLAUDE.md` and `docs/SPEC.md` (the spec is the source of truth).

## Where things stand (7 Dec 2026)

| Milestone                               | Status                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------- |
| 1. Foundations                          | Done. Acceptance criteria ticked in `docs/plans/milestone-1.md`.          |
| 2. Seller onboarding and listing wizard | Done. Acceptance criteria ticked in `docs/plans/milestone-2.md`.          |
| 3. Discovery                            | **Next.** Not started. Write `docs/plans/milestone-3.md` before any code. |
| 4–7                                     | Not started.                                                              |

Verified at the end of M2: lint, typecheck, Prettier, 87 Vitest tests, production build, SQL tests (real Supabase and `--stub`), and every Playwright test on the `android` and `desktop` projects. The `iphone` (WebKit) project runs in CI only, because the WebKit download was blocked in the cloud sandbox.

## Answers from the product owner so far

- Launch city: **Sydney** (`launch_city`, `launch_bbox`, `launch_timezone` in `app_settings`).
- Founding period: **6 months** from launch (`founding_period_months = 6`; `founding_until` stays empty until a launch date is set).
- Item prices: **not required** (affects M4 catalogue).
- Product name: **to be decided**. It's `NEXT_PUBLIC_APP_NAME`, placeholder "Estate Sales".
- Who signs condolence cards: **to be decided**. The care task has a note field.

## Brand, design and product changes (8 Dec 2026)

- Brand pages in `docs/brand/`: `homepage-mock.html`, `ephemera-kit.html` (locked), `app-brand.html` (buyer and seller screens), `share-captions.md`, `photography-prompts.md`.
- `docs/SPEC.md` now has **design references for each milestone** (under the milestone list). Read them before writing each milestone plan.
- Spec changes to know about: address reveal by tier (DECISIONS #30), no item prices outside hauls and social (#31), buyer self check-in, roll call and early birds (#34), "keeping your booking" instead of strikes in all copy (#35), Getting paid card (#36), share captions (#37).
- `docs/DISCUSSION.md` holds open product questions (pricing, managed sales, quick listing, walk-in numbers). Don't build those until they're decided.

## Still waiting on the owner (none of these block M3)

1. Product name.
2. Who signs the condolence cards.
3. Go-ahead for Twilio (paid) as the Supabase Auth SMS provider. Until then `NEXT_PUBLIC_SMS_VERIFY=false`.
4. Google Maps keys: a browser key (Places API New) and a server key (Geocoding).
5. Resend API key and a verified sending domain. Without a key, emails are logged to the `notifications` table, not sent.
6. Launch date.

## Hosted setup still to do (GitHub, Vercel, Supabase)

- **GitHub**: repo created and pushed? See the bottom of this file.
- **Supabase (hosted)**:
  - Create a project (Sydney region `ap-southeast-2`).
  - Link and push the migrations: `npx supabase link`, `npx supabase db push`, then run `supabase/seed.sql` once for `app_settings`.
  - In Auth settings:
    - Site URL and redirect URLs (production plus `https://*.vercel.app/**` for previews).
    - Email templates: copy `supabase/templates/*.html`, because they use `token_hash` links and the 6-digit code.
    - **Phone confirmations ON** if SMS is enabled; otherwise Auth accepts a number without a code.
    - Google provider when ready.
  - Make yourself admin: `npm run make-admin -- you@example.com`, using `.env.local` pointed at the hosted project.
- **Vercel**:
  - Import the GitHub repo. The framework preset is Next.js and no build settings need changing.
  - Add the env vars from `.env.example` for Production and Preview. Never set `GEOCODER_FAKE` on Production; the app refuses it there.
  - Add `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` only if Sentry is wanted.

## Running it locally (what worked in the cloud sandbox)

```bash
npm ci
# Docker must be running. config.jsonc needs this env var even though local SMS never sends:
SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN=local-dev npx supabase start \
  -x realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta
# copy the printed URL/keys into .env.local (see .env.example), plus for local testing:
#   GEOCODER_FAKE=1  NEXT_PUBLIC_SMS_VERIFY=true
#   NEXT_PUBLIC_SUPPORT_PHONE="1800 000 000"  NEXT_PUBLIC_SUPPORT_EMAIL=help@example.com
npm run dev                      # or: npm run build && npm start
```

Tests:

```bash
npm run lint && npm run typecheck && npm test && npm run format:check
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/estate_test npm run db:test:stub   # plain Postgres + PostGIS
npm run build
set -a; source .env.local; set +a
E2E_AUTH=1 npx playwright test --trace off            # add PW_CHROMIUM_PATH=/opt/pw-browsers/chromium in the cloud sandbox
```

- Mailpit (local email inbox) is at http://127.0.0.1:54324.
- Test SMS number: `0491 570 006`, code `123456`. It is set in `config.jsonc` (`test_otp`).
- After changing `supabase/config.jsonc`, run `supabase stop` and then `supabase start`.
- After a migration, run `npm run db:reset` and then `npm run db:types`.

## Architecture in one screen

- **Next.js 15 App Router**:
  - Server Components and server actions throughout.
  - Tailwind v4 and shadcn/ui (`src/components/ui`).
  - Serwist PWA, which caches static assets only.
  - Sentry, which collects no personal data.
- **Supabase**:
  - Postgres 17 with PostGIS and pg_trgm, both in the `extensions` schema.
  - RLS on every table, with policies in the same migration as the table.
  - Security definer functions for every status change: `submit_sale_for_review`, `review_sale`, `save_sale_days`, `save_sale_entry` and others.
  - Triggers protect system columns: `protect_profile_columns` and `protect_sale_columns`.
- **Auth**: `src/lib/auth.ts` has `requireUser` and `requireAdmin`. `requireAdmin` returns a 404, not a 403. Call it in every protected page **and** action. Admin pages that use the service role call `requireAdmin()` themselves, even though the layout already does.
- **Privacy rules already in place**:
  - Exact `location` is readable by the owner and admins only.
  - `fuzzed_center` is a random point within 400 m, set once per address.
  - Photos sit in a private bucket. Only the server writes to it, and pages read them through signed URLs (`src/lib/photos/storage.ts`).
  - Uploads are re-encoded with sharp, which strips EXIF and GPS.
- **Time**:
  - Sale-local dates and times are converted to `timestamptz` in SQL using the sale's timezone, so daylight saving is handled.
  - `src/lib/time.ts` has the display helpers.
  - Use a fake clock in tests.
- **Email**: `src/lib/email/send.ts` uses Resend and React Email. Every send is recorded in `notifications`.
- **Forms**: `StepForm` (`src/components/forms/step-form.tsx`) wraps every multi-step form. It handles `useActionState` and keeps entered values on error, and it has an error summary that takes focus.
- **Seller copy**: goes through `sellerCopy(key, mode)`. Bereavement mode allows no exclamation marks and no urgency words, and there's a unit test for that.

## Gotchas learned the hard way

- `sales.cover_photo_id` is a second foreign key to `sale_photos`, so embeds must say `sale_photos!sale_photos_sale_id_fkey(...)`.
- Magic links for brand-new users use `type=email` (not `magiclink`) in `/auth/confirm`.
- React resets action forms automatically. `StepForm` therefore submits through `onSubmit` with `startTransition(() => formAction(fd))`; don't go back to a bare `action=`.
- `"use server"` files may only export async functions. Constants go in `src/lib/...`.
- The Next.js route announcer is also `role="alert"`, so tests scope alerts to `getByRole("main")`.
- A stale production server keeps serving an old build. `pkill -f next-server` stops it; `pkill -f "next start"` doesn't.
- Sentry v11: `withSentryConfig` is imported from `@sentry/nextjs/config`, and data collection is controlled by `dataCollection`.
- Unquoted values with spaces in `.env.local` break `source .env.local`.

## Milestone 3 (Discovery) starting points

The spec's "Build milestones" section lists the scope:

- Public sale pages with tier and time gating.
- Fuzzed locations.
- Map plus list views.
- Filters and search.
- Saved sales.
- Add to calendar.
- OG tags.

Read the acceptance criteria there. Already available:

- `sales.slug` and `published_at` are set on approval.
- `sale_coordinates()`, `fuzzed_center`, `address_reveal` and the day rows exist.
- The `/sales` route is a placeholder.
- Guests currently can read nothing in the listing tables (SQL test "guests see none of it"). M3 needs carefully scoped public views or functions that expose only the fields allowed for each tier at each time, and new SQL tests for them.
- Membership (M5) doesn't exist yet, so decide how "member" is represented now (for example, a stub `is_member()` that M5 fills in) and record it in `DECISIONS.md`.
