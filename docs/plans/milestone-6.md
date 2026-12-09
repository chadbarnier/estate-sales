# Milestone 6: Entry queue (plan)

Source of truth: `docs/SPEC.md`, "Entry queue and timed entry" (as changed by the brand branch, decisions 81–89), plus "Membership tiers and permissions", "Data model" and "Routes, screens and API". Design references: `docs/brand/app-brand.html` sections 04 (Your entry, Checked in, Running late, Walk-in number), 05 (Sale day: the line, Roll call) and 06 (Arriving).

## Scope

Slot generation, `book_slot()`, members' hour, waitlist, buyer self-service (I'm here, later slot, join the walk-ins, I can't make it), missed bookings ("Keeping your bookings"), booking tickets with QR and a 4-character code, roll call with early birds, door mode with offline sync, walk-in counter, address reveal by tier (decision 81), capacity-aware "Slots available", live status banner, booking emails.

Not in M6: push and SMS (M7), seller-posted updates (M7), Wallet passes, the weekend planner (after M6), walk-in numbers (DISCUSSION 9, waiting on the owner).

## Acceptance criteria

- [x] 50 concurrent bookings on a 10-person slot produce exactly 10 bookings
- [x] Door mode checks in 20 bookings offline and syncs with no duplicates
- [x] A buyer can check in, change to a later slot with room, switch to walk-in or cancel, and the door list updates within 10 seconds
- [x] Roll call offers early birds only when the slot has room, in slot order, and only members during members' hour
- [x] No buyer-facing copy contains "strike" or "penalty"

## Rules and settings

| Rule                                   | Value                                        | Setting (`app_settings`)                                                   |
| -------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------- |
| Booking opens, paid                    | 72 h before Day 1 opens                      | `booking_open_paid_hours`                                                  |
| Booking opens, free                    | 48 h before                                  | `booking_open_free_hours`                                                  |
| Members' hour opens to free            | 24 h before                                  | `first_hour_release_hours`                                                 |
| Free members see the address           | 2 h before Day 1 opens                       | `free_address_reveal_hours`                                                |
| "I'm here"                             | from 30 min before the slot until it ends    | `checkin_open_minutes`                                                     |
| Change, walk in or cancel without cost | any time before the slot ends                | (none)                                                                     |
| Missed booking                         | still `booked` when the slot ends            | (none)                                                                     |
| Pause                                  | 3 missed in 90 days → no booking for 30 days | `missed_booking_limit`, `missed_booking_window_days`, `booking_pause_days` |
| Waitlist offer                         | 15 min to accept                             | `waitlist_hold_minutes`                                                    |

Capacity counts **people** (party size), not bookings.

## Data (one migration, RLS in the same file)

- `slots`: generated from `sale_days` by `generate_slots(sale_day_id)`; `members_only` for slots starting inside Day 1's first-hour window.
- `bookings`: slot, sale, user, party size, per-sale code, status, `member_at_booking`, `previous_slot_id`, timestamps. Partial unique index for one live booking per user per sale.
- `waitlist`, `walk_in_counts`, `strikes` (internal name; "missed bookings" to buyers), `door_events` (offline sync, idempotent by client id).
- Functions: `book_slot`, `change_booking` (inside `book_slot`), `cancel_booking`, `leave_for_walk_ins`, `check_in_self`, `join_waitlist`, `accept_waitlist_offer`, `door_manifest`, `door_sync`, `roll_call`, `mark_missed_bookings(now)`, `expire_waitlist_offers(now)`, `public_slots(sale_id)` (counts only).
- `public_sales` changes for decision 81 (address by tier).
- **Follow-up migration for decision 102:** the waitlist becomes one line per sale day (`waitlist.sale_day_id`, no slot; `join_waitlist(sale_day_id, party)` only when every slot that day is full; "Not this time" keeps the place; a lapsed hold removes it). Waitlist offers queue push and in-app notifications, and email only when the user has no push subscription (103).
- Scheduled jobs on `pg_cron` (decision 80), in a separate migration that skips itself where `pg_cron` isn't installed.

## Screens (designs in `docs/brand/app-brand.html`)

- Sale page: Pick a time (members' hour in yellow, full times crossed out; one waitlist for the day once every time is full, decision 102; the offer is a blocking dialog).
- `/me/bookings/[id]`: Your entry (code, I'm here, Running late?, directions), Checked in, Running late.
- `/me`: Keeping your bookings (only to the user).
- `/seller/sales/[id]/entry`: read-only bookings by time, waitlist count, settings summary (106). The wizard's entry step gets the new wording (105, 106).
- `/guide/buying`: How estate sales work (121).
- `/me/bookings/[id]`: ticket in the brand style with address, Directions to Apple or Google Maps, sale-day manners (120) (code, I'm here, Running late?, Directions, "Bring your phone", "Nobody's here yet?" during their time, 116, 117); after the time has passed or marked absent: I'm here / I'm on my way (how long?) / I can't make it today (112, 115).
- Bookings page: "Not ready to open?" with catch-up or move-back rules (118), "Need help?" (119).
- Door mode: the line (statuses Not here yet, Here, Inside, Absent; tap a name to check their code, let them in or mark absent, decisions 104, 107), Find a name across the day (109), Roll call with early birds, Admit walk-in, offline indicator and "last synced". No code typing or scanning.

## Tests

- SQL: `supabase/tests/60_entry_queue.sql`, every rule with a fixed `now()`, plus RLS for each new table.
- Concurrency: Vitest integration test with 50 `pg` connections, each with its own JWT claims, calling `book_slot` on a 10-person slot.
- Vitest: formatting and copy (no "strike" or "penalty" in buyer copy).
- Playwright at 390 px: booking flow, ticket, Running late, door mode offline (20 check-ins, sync twice, no duplicates).

## Open questions (asked one at a time, as each comes up)

1. ~~Booking codes~~: decided (90): 4 characters per sale, no QR.
2. ~~Roll call "not there"~~: decided (91): absent, with a notice; can still come before the slot ends.
3. ~~Waitlist offers~~: decided (92).
4. ~~Late door sync~~: decided (95), undo the missed booking.
5. ~~Helpers on the door~~: decided (94).
6. ~~Date or time changes after booking~~: decided (93), tentative moves with first right of refusal.
7. ~~Offline door list~~: decided (96).
8. ~~Wallet passes~~: decided (97), not in M6.
9. Plus the contradictions at the top of `docs/TODO.md` (item prices, design direction, which screens count as approved, walk-in numbers).

Answers are recorded in `docs/DECISIONS.md` from 90.

## Closed (9 Dec 2026)

All five acceptance criteria above are ticked, and so is the follow-up checklist in `milestone-6-followups.md`. Final checks:

- Lint, typecheck and Prettier: clean.
- Vitest: 169 passed.
- SQL tests on a fresh database: all passed, including `concurrency.sh`.
- Production build: succeeded.
- Playwright, Android and desktop: 64 passed, 12 skipped on purpose.
- CI on pull request #1: all green, including the iPhone end-to-end tests.
