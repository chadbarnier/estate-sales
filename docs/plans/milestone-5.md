# Milestone 5 — Memberships

Spec sections: "Membership tiers and permissions", "Payments and subscriptions", "Data model" (`subscriptions`), "Routes, screens and API" (`/membership`, `/api/stripe/*`), "Privacy, safety and Australian compliance" (consumer law, GST).

## Acceptance criteria (from the spec, unchanged)

- [x] Tier changes in Stripe reflect in the app within 1 minute (fake provider; `tests/e2e/membership.spec.ts` "subscribe … within a minute". Re-check on Stripe test mode at switch-over.)
- [x] Cancellation takes no more than 2 clicks from `/me` (both paths, `tests/e2e/membership.spec.ts`)

## Status

7 Dec 2026: plan written; wireframes (12 screens) on the design canvas, page "Memberships (M5)": https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq. Owner: "all look pretty good", two changes made (decisions 63, 64).

**8 Dec 2026: built** with the `fake` provider, to the wireframes. Build decisions 65–75 in `DECISIONS.md`.

### Build checklist

- [x] Migration `20261210000000_memberships.sql`: settings, `subscriptions`, `billing_customers`, `billing_events`, `billing_payments`, `billing_refunds`, `trial_claims`, `promo_codes`, `promo_redemptions`, `referral_partners`, `fake_billing_objects`, `profiles.founding_offer_seen_at`, new `member_tier()`, `my_subscription` view. RLS and policies in the same file.
- [x] SQL tests `supabase/tests/50_memberships.sql` (tier rules, grace boundary, cancel at period end, founding override, RLS on every billing table, promo rules, one trial).
- [x] `src/lib/billing/`: `BillingProvider`, `fake` (Stripe-shaped objects and signed events), `stripe` (written, off), event handler (idempotent, re-reads, ignores stale), proration, refunds.
- [x] Vitest `tests/unit/billing.test.ts` (23 tests: ordering, repeats, grace, trial once per person and card, promo codes, proration).
- [x] Routes: `/api/stripe/{checkout,portal,webhook}`, `/billing/test/checkout/[id]`, `/billing/test/portal` (test tools), `/membership`, `/membership/welcome`, `/membership/founding`, `/me` membership card and payment banner, `/me/membership/cancelled`, `/me/membership/switch`, `/refunds`, `/admin/billing`, `/admin/billing/[userId]`, `/admin/promo-codes`.
- [x] Upgrade prompts: standout items, item search, 3 saved sales (toast with "About membership"), locked notes say "Members".
- [x] Emails: welcome, trial ending, trial not available, renewal reminder, receipt, payment failed, cancelled, ended, refund issued.
- [x] Playwright `tests/e2e/membership.spec.ts` (7 tests).

## Owner direction (7 Dec 2026)

> Implement the framework for Stripe, but **don't sign up for it yet**. Build a test platform first so the whole website can be tested, then plug Stripe in at the end. The infrastructure needs to be there, with all the considerations thought through.

So M5 builds everything **except a Stripe account**:

- All billing goes through one small interface, `BillingProvider`, with two implementations:
  - **`fake`** (the default now): a built-in test checkout, test customer portal and test events. No network calls, no keys, no money. Every test-mode screen says plainly "Test mode: no real payment is taken".
  - **`stripe`**: written against the Stripe SDK (the `stripe` npm package is free and needs no account), switched on later with `BILLING_PROVIDER=stripe` and keys. Not used until the owner signs up.
- **The fake provider produces Stripe-shaped events** (same event types, same object fields, signed the same way with a local webhook secret) and sends them to the same `POST /api/stripe/webhook` route. The webhook handler, the `subscriptions` table and `member_tier()` are therefore the real code, tested now; only checkout and the portal pages change when Stripe is plugged in.
- Signature checks use the Stripe SDK's own verifier with a locally made secret (the SDK can sign test payloads offline), so the real verification path is exercised without an account.
- Acceptance criterion 1 is tested end to end with the fake provider (event → table → tier within a minute). It must be re-checked against Stripe's test mode once there's an account (see "Switching to Stripe" below).

## How membership will work

- **Plans** (config, not code; `app_settings`): monthly A$8, annual A$79 ("incl. GST" only once `gst_registered` is on), 14-day free trial with a card required. One trial per person, tracked by user id and card fingerprint (the fake provider makes a fingerprint from the test card number).
- **Founding members**: while `founding_until` is today or later, every signed-in user is paid (unchanged). After it passes, a one-time offer screen (`founding_offer_seen_at` on the profile).
- **Who is paid** stays decided in one place, `member_tier()`, in SQL:
  - `paid` if founding period, or a subscription that is `trialing` or `active`, or `past_due` with `grace_until` in the future (7 days, `payment_grace_days`);
  - otherwise `free` (signed in) or `guest`.
  - Never cached across requests, so a webhook's change shows on the next page load (well inside 1 minute).
- **Subscriptions table** (spec columns plus a few): `user_id`, `provider` (`fake` | `stripe`), `customer_id`, `subscription_id`, `status` (Stripe's values: `trialing`, `active`, `past_due`, `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`), `plan`, `current_period_end`, `trial_end`, `cancel_at_period_end`, `grace_until`, `card_fingerprint` (hashed), `updated_at`. RLS: a user reads their own row; only the webhook (service role) writes.
- **Webhook events** handled: `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed`, `invoice.paid`, `customer.subscription.trial_will_end`.
  - **Idempotent**: every event id is stored in `billing_events`; a repeat is ignored.
  - **Out of order**: events can arrive out of order, so the handler re-reads the subscription object (from Stripe, or the fake store) rather than trusting the event's snapshot, and ignores anything older than what's stored.
  - Raw body only (signature check needs it); returns 2xx fast; failures are logged to Sentry and retried by the sender.
- **Failed payments**: status `past_due`, `grace_until` = failure + 7 days, an in-app banner ("We couldn't take your payment…") with a link to update the card. Stripe Smart Retries do the retrying once live.
- **Cancelling**: from `/me`, "Manage membership" opens the portal, where "Cancel" is one click (2 clicks total, the acceptance criterion). Cancellation takes effect at the end of the paid period. Lapsed members keep slots already booked (M6 rule).
- **Changing plan** (owner, 7 Dec 2026; decision 64): only **monthly → yearly**, never yearly → monthly.
  - Monthly → yearly: a "Switch to yearly" button on Manage membership. Stripe credits the unused part of the month and charges the rest of A$79 straight away; the year starts that day. Nothing is calculated by hand: the fake provider copies Stripe's sum (unused days × monthly price ÷ days in the month).
  - Yearly → monthly isn't offered. This is common practice: most services either don't offer it or only switch at the end of the year, with no part refund. A yearly member who wants monthly turns off renewal and joins monthly when the year ends. In their first 14 days the normal annual refund covers a mistake.
  - With Stripe: plan switching in Stripe's Customer Portal is **turned off** (it would let yearly members pick monthly); our own button calls Stripe's subscription update with prorations on. Cancel, update card and receipts stay in the Stripe portal.
- **Promo codes**: see "Promo codes: recommendation" below.
- **Server routes** (spec): `POST /api/stripe/checkout`, `POST /api/stripe/portal`, `POST /api/stripe/webhook`. With the fake provider, checkout and portal redirect to `/billing/test/checkout` and `/billing/test/portal`.

## Screens (wireframes first)

- `/membership`: plans, what paid adds (from the tier table), founding-member offer, FAQ, and the consumer-law wording: price, billing period, that it renews automatically, and how to cancel.
- Test checkout and test portal (fake provider only), clearly marked test mode, with buttons to simulate "card declined", "trial ends", "payment fails", "renewal".
- `/me`: membership status, renewal or trial-end date, "Manage membership", the grace-period banner.
- **Paywall states across the app**, each with one plain upsell line (no urgency, kind tone):
  - standout items before the free window (M4 notice gets an "upgrade" link);
  - item search across sales (M4 "Founding members can also search…" line);
  - saved sales past 3 (was 10; decision 63);
  - later milestones: members' hour booking (M6), saved searches and keyword alerts (M7), weekend planner (after M6).
- Admin: a member's billing status on the user page (when admin users exist) and a fake-provider "advance the clock" tool for test environments only.

## Things to think about (and how the plan handles them)

| Consideration                               | Plan                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No account yet                              | Fake provider by default; Stripe code behind `BILLING_PROVIDER=stripe`; nothing calls Stripe without keys.                                                                                                                                                                                     |
| Fake mode must never take money or mislead  | No real card fields; "Test mode" on every test screen; refuse `fake` when `VERCEL_ENV=production` unless `BILLING_FAKE_ALLOWED=1` (for a public test site before launch).                                                                                                                      |
| Real Stripe behaviour differs from the fake | The fake copies Stripe's event types, statuses and field names; a switch-over checklist re-runs every test against Stripe test mode.                                                                                                                                                           |
| Tier spoofing                               | Tier only from `member_tier()` in SQL; the client never sends tier or price; checkout price ids come from server config.                                                                                                                                                                       |
| Duplicate or out-of-order webhooks          | Event id table; re-read the subscription; ignore stale updates.                                                                                                                                                                                                                                |
| Trial abuse                                 | One trial per user id and card fingerprint (spec).                                                                                                                                                                                                                                             |
| Failed payments                             | 7-day grace, banner, Smart Retries when live.                                                                                                                                                                                                                                                  |
| GST and tax invoices                        | Prices GST-inclusive; Stripe Tax and tax invoices once live. **Needs an ABN and GST registration** (owner).                                                                                                                                                                                    |
| Australian Consumer Law                     | Clear price, period, auto-renewal and cancel wording before paying; cancel as easy as sign-up; trial-ending reminder email 3 days before (`customer.subscription.trial_will_end`).                                                                                                             |
| Refunds                                     | Drafted in `docs/legal/refund-policy.md`: monthly no part-months; annual full refund within 14 days of each charge; ACL remedies; bereavement refunds. Needs legal review.                                                                                                                     |
| Account deletion                            | Cancels any subscription first; billing records kept as required for tax.                                                                                                                                                                                                                      |
| Privacy                                     | No card data ever touches our servers (Stripe Checkout hosts it; the fake takes a test number only). Card fingerprint stored hashed.                                                                                                                                                           |
| Founding period ends                        | One-time offer screen; nobody loses booked slots.                                                                                                                                                                                                                                              |
| Email                                       | Membership emails (welcome, trial ending, payment failed, cancelled) through `sendEmail`, logged without a Resend key.                                                                                                                                                                         |
| Testing                                     | SQL: tier rules, grace boundary, founding override, RLS. Vitest: event handling, idempotency, ordering. Playwright: subscribe (fake) → paid features appear; cancel in ≤2 clicks; payment failure → banner → grace ends → free; tier change visible within a minute. Fixed clock in SQL tests. |

## Switching to Stripe at the end (owner checklist)

1. Create the Stripe account (Australia), add the ABN, register for GST in Stripe Tax.
2. Create the product and two AUD prices (monthly A$8, annual A$79, tax-inclusive), turn on the 14-day trial setting.
3. Configure the Customer Portal (cancel at period end, update card, invoices; **plan switching off**; cancellation reason optional) and Smart Retries (about 7 days, to match `payment_grace_days`; then cancel the subscription).
   - Billing → Subscriptions → "Upcoming renewal events": pick the day count closest to `renewal_reminder_days` (decision 73). Trial reminders are Stripe's fixed 3 days.
4. Add the webhook endpoint `https://<site>/api/stripe/webhook` with these events: `checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`, `.trial_will_end`, `invoice.paid`, `invoice.payment_failed`, `invoice.upcoming`.
5. Put the keys and price ids into the hosting env vars (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`), set `BILLING_PROVIDER=stripe`.
6. Re-run the membership tests against Stripe test mode (subscribe, cancel from `/me` through Stripe's portal, test card `4000 0000 0000 0341` for a failed renewal, refund from `/admin/billing`), then switch to live keys.
7. Remove `BILLING_FAKE_ALLOWED` from production if it was ever set. The `fake_billing_objects` table can then be emptied.

## GST, ABN and refunds (owner, 7 Dec 2026)

- **No ABN or GST registration yet.** Built for both states with one setting, `gst_registered` (false now):
  - false: prices read "A$8 a month" with no GST wording; emails are receipts, not tax invoices.
  - true: "incl. GST" wording, tax invoices through Stripe Tax.
  - GST registration is required at A$75,000 a year turnover and needs an ABN; voluntary before that. Stripe will also ask for business details at sign-up, so the ABN is worth getting before the Stripe step.
- **Refund policy**: drafted in `docs/legal/refund-policy.md` (for legal review). Its numbers are settings: `trial_days`, `trial_reminder_days`, `annual_refund_window_days`, `renewal_reminder_days`, `price_change_notice_days`. M5 adds the `/refunds` page, the reminder emails and an admin refund action that goes through the provider.

## Promo codes: recommendation

None exist yet. Suggested approach:

- **At launch, no codes are needed**: the founding-member period gives everyone paid features free.
- **After the founding period, three kinds:**
  1. **Partner codes** (funeral homes, aged care, removalists, real estate agents): "3 months free" for people they refer. Each code links to a `referral_partners` row (spec table) so we can see which partners bring members.
  2. **Sale codes**: printed on a sale's signage and share kit (M7), e.g. "first month free". Shows which sales bring in members.
  3. **One-off goodwill codes** made by an admin for a single person (complaints, win-backs).
- **Rules**, to keep them simple and clear under consumer law:
  - free months only at first (no percentage discounts);
  - one code per account, and a code **replaces** the free trial rather than adding to it; a card is still required, and the trial-ending style reminder is sent before the first charge;
  - every code has an expiry date and an optional cap on uses;
  - no cash value.
- **Built in M5**: a `promo_codes` table (code, free months, expiry, max uses, partner, active) that mirrors Stripe promotion codes, support in the checkout (fake provider honours it now; Stripe coupons later), and a small admin page to create and pause codes. Test codes are seeded in development only.

## Open questions for the owner

- Review the refund policy draft and its "still to decide" list (`docs/legal/refund-policy.md`).
- Confirm the promo code approach above.
- ABN and GST registration: not set up yet (7 Dec); not needed to build.
