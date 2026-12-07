# Estate Sales (working name)

Mobile-first web app where Australian families list estate sales for free and buyers book timed entry.
Product spec: [`docs/SPEC.md`](docs/SPEC.md). Build plan per milestone: [`docs/plans`](docs/plans). Decisions: [`docs/DECISIONS.md`](docs/DECISIONS.md).

**Status:** Milestone 1 (Foundations): auth, profiles and roles, app shell, PWA, Sentry, CI.

## Stack

Next.js 15 (App Router, TypeScript) · Tailwind CSS v4 + shadcn/ui · Supabase (Postgres 17 + PostGIS + pg_trgm, Auth, RLS) · Serwist (PWA) · Sentry · Vitest · Playwright. Deployed on Vercel.

## Getting started

Requirements: Node 22+, Docker (for the local Supabase stack).

```bash
npm install
cp .env.example .env.local
npx supabase start              # prints API URL, anon key and service_role key
# put those three values into .env.local
npm run dev                     # http://localhost:3000
```

Sign-in emails in local dev go to Mailpit at http://127.0.0.1:54324.

Make yourself an admin (after signing in once):

```bash
npm run make-admin -- you@example.com
```

## Tests

```bash
npm run lint && npm run typecheck && npm test   # static checks + unit tests
npm run db:reset                                # re-apply every migration + seed
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:test
npm run build && E2E_AUTH=1 npm run test:e2e    # Playwright: iPhone, Android, desktop
```

Without Docker, the migrations and SQL tests also run on plain Postgres with PostGIS:
`DATABASE_URL=postgresql://postgres:postgres@localhost:5432/estate_test npm run db:test:stub` (drops and recreates that database).

## Deploying (Vercel + Supabase)

1. Create a Supabase project (Pro at launch), then `npx supabase link` and `npx supabase db push`.
2. In Supabase → Authentication:
   - **URL configuration:** Site URL = production URL; add `https://<domain>/**` and the Vercel preview pattern to redirect URLs.
   - **Email templates:** copy `supabase/templates/magic_link.html` and `confirmation.html` into "Magic link" and "Confirm signup". They use `/auth/confirm?token_hash=…` so links work on any device.
   - **Google provider:** add the OAuth client ID/secret, then set `NEXT_PUBLIC_AUTH_GOOGLE=true`.
   - **SMTP:** use Resend's SMTP so auth emails come from your domain.
3. In Vercel, set the variables from `.env.example` (production and preview). Set `NEXT_PUBLIC_SITE_URL` per environment.
4. Optional: `NEXT_PUBLIC_SENTRY_DSN`, plus `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` for source maps.
