# Milestone 1 — Foundations

Goal: a deployable skeleton that later milestones build on. Spec section: "Build milestones and acceptance criteria", item 1.

## Acceptance criteria

- [x] A user can sign up, sign in and out on mobile and desktop. Covered by `tests/e2e/auth.spec.ts`. **Passes on Android and desktop** against local Supabase (8 Dec 2026, end of M5). The iPhone (WebKit) run is CI-only and hasn't happened yet: CI has never run on this work (see `docs/TODO.md`).
- [x] Every migration runs from scratch; RLS enabled on all tables. Verified locally on Postgres 16 + PostGIS with an auth stub (`npm run db:test:stub`); CI runs the same tests on the real Supabase stack (`db` job), including a check that fails if any public table has RLS off.

## Scope

### App

- Next.js 15 (App Router, TypeScript, RSC), Tailwind v4, shadcn/ui components (`src/components/ui`), Lucide icons.
- `src/lib/env.ts`: zod-validated env vars, split into public (browser) and server-only.
- Supabase clients with `@supabase/ssr`: browser, server (cookies), middleware (session refresh), and an admin client (service role, server only).
- `src/middleware.ts`: refreshes the session on every request and redirects signed-out users away from `/me`, `/seller` and `/admin`.
- Auth:
  - `/login` and `/signup`: email magic link and "Continue with Google". Apple is in the spec's auth list but not in this milestone's scope; the button is behind a flag (`NEXT_PUBLIC_AUTH_APPLE`).
  - `/auth/callback` (OAuth / PKCE code exchange) and `/auth/confirm` (email `token_hash` verification).
  - Sign-out server action (POST, so it is CSRF-safe and can't be triggered by a link).
  - Safe `next` redirect parameter (relative paths only) so users return to where they were.
- Profiles and roles:
  - `profiles` row created by a trigger on `auth.users` insert.
  - `role` is `user` or `admin`. Users can edit their own display name, mobile and home suburb but never `role`, `strikes`, `booking_blocked_until` or `mobile_verified`.
  - `getCurrentUser()` / `requireUser()` / `requireAdmin()` helpers for server components and actions.
  - Seller, helper and paid/free tiers are derived later (M2, M4, M5); not stored as roles.
- App shell: sticky header (desktop nav), bottom tab bar on mobile (Home, Browse, Sell, Account), skip link, 16 px+ body text, 44 px touch targets.
- Pages: `/` (home placeholder), `/sales`, `/sell`, `/me` (account + sign out), `/admin` (role-gated), `/~offline`.
- PWA: `app/manifest.ts`, icons, Serwist service worker (production builds only) with an offline fallback page.
- Sentry: `@sentry/nextjs` wired through `instrumentation.ts` / `instrumentation-client.ts`; no-op when `NEXT_PUBLIC_SENTRY_DSN` is empty.

### Database (`supabase/migrations/…_foundations.sql`)

- Extensions: `postgis`, `pg_trgm` (needed from M3, installed now so later migrations don't depend on ordering).
- Tables: `profiles`, `app_settings`, `admin_audit`. Other tables arrive with the milestone that uses them, each with RLS and policies in the same migration.
- Functions: `is_admin()`, `handle_new_user()` trigger, `protect_profile_columns()` trigger, `get_setting(key)`, `log_admin_action(...)`.
- RLS on all three tables. A CI check fails if any table in `public` has RLS disabled.
- `seed.sql`: default `app_settings` (prices for display, windows, slot defaults, `founding_until` = null, `launch_city` = null).

### Tests and CI

- Vitest: env parsing, safe redirect helper, role helpers, nav config.
- SQL tests (`supabase/tests/*.sql`, plain `DO` blocks with assertions so they run under any Postgres): RLS on every table, profile creation trigger, users can't escalate their own role, admin-only audit log and settings writes.
- Playwright (iPhone 14 + desktop Chrome projects): public pages render, protected routes redirect, sign-up → sign-in → sign-out using the Supabase admin API to generate the magic link (no email inbox needed). Auth tests skip when no Supabase service key is configured.
- GitHub Actions: `lint` + `typecheck` + `vitest` + `build`; `db` job (Supabase CLI starts a fresh database, applies every migration and seed, then runs SQL tests and the RLS check); `e2e` job (full local Supabase stack + Playwright).

## Out of scope for M1

Seller onboarding, listings, maps, payments, notifications (later milestones). No Stripe, Twilio, Resend or Maps keys needed yet.
