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
- Every milestone's screens go on the design canvas (https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq, one page per milestone) and the owner reviews them before they're built (decision 153).
- Vitest for business rules; Playwright for each acceptance criterion. Use a fake clock for anything time-based.
- Never commit secrets. Keep `.env.example` up to date.
- Copy follows the tone rules in "Seller onboarding and care" (plain, kind, no urgency or exclamation marks in bereavement mode, "your family's things" not "inventory").
- If the spec is ambiguous, choose the simplest option that protects seller safety and privacy, and note it in `docs/DECISIONS.md`.

## Session workflow (opening and closing a milestone)

The owner isn't a developer. Explain git in plain English, and never leave work only in a session.

**At the start of every session**, before any code:

1. Read `docs/HANDOFF.md`, this file and `docs/SPEC.md`.
2. Check that the starting point includes the latest milestone. Run `git fetch`, then compare `main`, open pull requests and recent `claude/*` branches. If newer work sits on another branch or an unmerged PR, bring it in (fast-forward or merge, never discard) and tell the owner plainly.
3. Check the CI result of any open PR. Re-run a job that failed for a network reason; fix anything real.
4. Ask the owner the open questions in the handoff (`AskUserQuestion`, recommended option first). Don't write code until they're answered.

**To close a milestone** (the owner may paste "Close off this milestone"):

1. Run every check: lint, typecheck, Prettier, Vitest, SQL tests on a fresh database, the production build and Playwright (`android`, `desktop`). Report plainly what passed and what didn't.
2. Tick the acceptance criteria in `docs/plans/milestone-N.md` and add a "Closed" note with the results.
3. Record every new decision in `docs/DECISIONS.md` (numbered, never renumber or delete old ones). Update `docs/TODO.md` (done, left over, waiting on the owner). Rewrite `docs/HANDOFF.md` for the next milestone, with its open questions and recommendations.
4. Delete throwaway files (such as `tests/e2e/zz-*.spec.ts`), commit and push to the session's branch.
5. Open a pull request into `main` (or update the open one) and give the owner its link.
6. End with a short plain-English summary: what was built, what the owner needs to decide, and what they need to do (usually: merge the PR once its checks are green, before starting the next session).

## Commands

- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`
- `npm run db:start` / `db:reset`: local Supabase (Docker)
- `npm run db:test` with `DATABASE_URL`: SQL tests against a running Supabase DB
- `npm run db:test:stub` with `DATABASE_URL`: migrations + tests on plain Postgres with PostGIS (no Docker)

## Layout

- `src/app`: routes. `src/components/ui`: shadcn/ui. `src/lib/supabase`: clients (browser, server, middleware, admin).
- `src/lib/auth.ts`: `getCurrentUser`, `requireUser`, `requireAdmin`. Use these for every protected page and action.
- `supabase/migrations`: schema. `supabase/tests`: SQL tests (every new table needs RLS tests here).
