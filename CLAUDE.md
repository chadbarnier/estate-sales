# CLAUDE.md

Australian estate sale marketplace MVP. **Read `docs/SPEC.md` before working.** It is the source of truth.

## Working rules (from the spec)

- Build milestone by milestone, in the order in "Build milestones and acceptance criteria". Stop after each milestone, summarise what was built, and list any spec questions before continuing.
- Before writing code for a milestone, write a short plan to `docs/plans/milestone-N.md`.
- Use the stack in "Tech stack and architecture" exactly. Ask before adding any other paid service.
- All schema changes go in Supabase migrations. Enable RLS on every table and write policies in the same migration.
- Enforce tier, time-window and ownership rules on the server (RLS, SQL views/functions, server actions). Never rely on the client to hide data.
- Configurable values (prices, windows, slot defaults, founding_until, launch city) go in `app_settings` or env vars, not code.
- Mobile first: design and test every screen at 390px wide first.
- Vitest for business rules; Playwright for each acceptance criterion. Use a fake clock for anything time-based.
- Never commit secrets. Keep `.env.example` up to date.
- Copy follows the tone rules in "Seller onboarding and care" (plain, kind, no urgency or exclamation marks in bereavement mode, "your family's things" not "inventory").
- If the spec is ambiguous, choose the simplest option that protects seller safety and privacy, and note it in `docs/DECISIONS.md`.

## Commands

- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`
- `npm run db:start` / `db:reset`: local Supabase (Docker)
- `npm run db:test` with `DATABASE_URL`: SQL tests against a running Supabase DB
- `npm run db:test:stub` with `DATABASE_URL`: migrations + tests on plain Postgres with PostGIS (no Docker)

## Layout

- `src/app`: routes. `src/components/ui`: shadcn/ui. `src/lib/supabase`: clients (browser, server, middleware, admin).
- `src/lib/auth.ts`: `getCurrentUser`, `requireUser`, `requireAdmin`. Use these for every protected page and action.
- `supabase/migrations`: schema. `supabase/tests`: SQL tests (every new table needs RLS tests here).
