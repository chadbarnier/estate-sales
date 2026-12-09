# Milestone 6 follow-ups (owner feedback, 9 Dec)

Changes asked for after M6, before the pull request. Decisions 131–137.

## 1. Tidy times (131)

- Opening and closing times are on the hour or half hour. The wizard's dates step offers a list of half-hour times
  (no free time input); `datesSchema` refuses anything else; `save_sale_days` refuses it too (server is the authority).
- New arrivals every 15 or 30 minutes only (`SLOT_MINUTES`, `sale_days.slot_minutes` check). Existing 10 → 15, 20 → 30.
- So every booked time lands on :00, :15, :30 or :45. Booked-entry lengths (1, 2, 3 hours, all day) already fit.
- e2e fixtures round sale openings to the next half hour.

## 2. No phone numbers: "Ask for help" in the app (132)

- Remove every "Call us" / `tel:` link: the seller help bar, "Need help?", "Not ready to open?", refunds.
  The onboarding "Would you like a call?" becomes "Would you like a hand?" (we message you in the app).
- `/help`: "What's happening?" (up to 1,000 characters), with the sale attached when opened from a sale screen.
  After sending: "We've got your message. We'll reply here, and let you know on your phone."
  Below: your messages and our replies.
- Tables `help_requests` and `help_messages`, read by the person who asked and by admins; written only through
  `ask_for_help`, `reply_to_help` and `close_help_request`.
- A new request notifies every admin (in-app, plus push on sale day). An admin reply notifies the person
  (`help_reply`, in-app and push).
- `/admin/help`: open requests first, with the sale and its day; reply and close.
- Linked from the seller help bar (every seller screen), Need help?, Not ready to open?, door mode and
  "Keeping your bookings".

## 3. Adults book, children come free (133)

- Bookings and capacity count adults. A booking is for 1 or 2 adults (`max_party` 1–2; existing 3–4 → 2).
- Pick a time: "Up to 2 adults per booking. Children are welcome and don't need a place."
  Choosing 2, or tapping + at 2: "Bringing more adults? Ask them to book their own time on the app."
- Ticket says "Admit 2 adults · children welcome"; door rows say "2 adults".
- At the door, "Let them in" asks who came: adults (default the booking) and children (default 0).
  Stored on the booking (`arrived_adults`, `arrived_kids`) from the admit tap.

## 4. Leaving (134)

- Door mode: Inside people get "They've left". Buyer ticket, once let in: "I've left".
- `bookings.left_at`: first one wins. Door event kind `leave`; `i_have_left(booking)` for buyers.
- New door status "Left". "Inside" counts no longer include people who have left.

## 5. Insights (135, 136)

- `search_log` table (admin read only): the words typed, the place typed, results count. No user id.
  Written by the server with the service role.
- `admin_insights(from, to, state, suburb)` (admins only), shown on `/admin/insights` with date and area filters:
  sales (by suburb, month, weekday), photos and items per sale; bookings, came, didn't come, cancelled,
  walk-ins; popular booked times; when people tapped "I'm here" and were let in compared with their time;
  how long people stayed; booked vs came (adults and children); top searches.
- `sale_summary(sale)` (family and admins): per finished day, booked, came, didn't come, cancelled, walk-ins,
  busiest times, average stay, children. Shown on Bookings as "After your sale" once a day has ended.

## Tests

- SQL: half-hour refusals, slot minutes, max party, leave (both ways, first wins), arrived counts,
  help RLS and functions, search_log RLS, insights and summary numbers and access.
- Vitest: door status Left, applyDoorEvent leave/admit counts, party copy, half-hour time list.
- Playwright: ask for help → admin replies → reply shows; door "They've left"; buyer "I've left";
  adults copy on Pick a time; admin Insights page; After your sale.

## Done (9 Dec)

- [x] Tidy times: wizard, schema, `save_sale_days`, slot minutes and max party constraints.
- [x] No phone numbers: help bar, Need help?, Not ready to open?, refunds, bookings, onboarding, membership; `NEXT_PUBLIC_SUPPORT_PHONE`/`EMAIL` removed.
- [x] Ask for help: `/help`, `/admin/help`, care-task "Message them in the app", admin email `help_request`.
- [x] Adults and children: Pick a time, ticket, door counters, wizard and guide copy.
- [x] Leaving: door "They've left", ticket "I've left", "In the house now".
- [x] Search log, Insights, After your sale.
- [x] Tests: SQL `62_followups.sql`; Vitest 169; Playwright 64 passed (Android, desktop). Screens checked at 390 px.
- Also fixed: the admin tab row widened the page on phones once it had seven tabs; it now wraps.
