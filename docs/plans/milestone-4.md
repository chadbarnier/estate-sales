# Milestone 4 — Room walkthrough and standout items

> **8 Dec 2026: the keep list was removed** (decision 79). Everything in the photographed rooms is for sale; kept things are moved out first, and a room that isn't part of the sale is left out. The not-for-sale parts of this plan below are history, not the current design.

Spec sections: "Item catalogue and keep list", "Listing creation" (Photos step, pricing_style, day discounts), "User roles" (seller helper), "Membership tiers and permissions" (catalogue rows), "Data model" (`items`, `item_photos`, `sale_helpers`, `public_items`), "Routes" (`/seller/sales/[id]/helpers`, `/invite/[token]`, `/sales/[slug]/items/[id]`, `/search` items for paid members).

## Acceptance criteria (from the spec, unchanged)

- [x] ~~Keep items never appear to anyone but the seller and helpers~~ No keep list since decision 79. The same guarantee now covers unfinished draft items and their photos (SQL test 40, Playwright `walkthrough.spec.ts`).
- [x] Paid vs free catalogue windows are enforced server-side (SQL test 40 to the microsecond; Playwright for the free 48 h window)

## Status

7 Dec 2026: the owner approved the wireframes and copy ("fantastic, continue"). **Built.** The defaults for the room list and the discount plan (pre-filled, editable) were kept as designed. Wireframes: https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq.

Changes from this plan while building (see DECISIONS 52–58): not-for-sale labels live on `keep` items (`public_label`), not in a `sale_rooms.not_for_sale` column; dashboard room progress ("6 of 11 rooms") was not added (the checklist shows it); paid-tier Playwright checks are covered by SQL tests instead.

## Owner direction (7 Dec 2026)

Most families won't list items one by one. The listing is built from a **room-by-room walkthrough** that scales with effort:

1. **Minimum viable listing**: wide photos of each room, plus dates, location and a pricing style. At least **5 photos across 2 or more rooms** (owner chose this; same minimum as the spec, now spread over rooms).
2. **Standout items (optional)**: in each room, photos of anything special. Each one is tagged with the room it was taken in, and named in one tap from a list of common items sorted for that room.
3. **Not for sale**: an estate sale assumes everything is for sale. Each room asks "Is anything in here not for sale?" Buyers see a **public note** ("Everything in the lounge is for sale except the sewing machine and the piano"); the family's reason ("Sarah wants this") stays private.
4. **Pricing questionnaire** at the end, with a suggested discount plan.

The item-by-item manager (swipe editor, bulk actions, Sold/Keep tabs) is **parked**, not built in M4 (owner: "walkthrough only for now").

## Walkthrough flow (replaces the wizard's Photos step)

Wizard steps become: Basics → Dates and hours → Location → Entry times → **Rooms and photos** → **Pricing** → Buyer information → Review and submit. The Pricing step moves out of Buyer information; day discounts move out of Dates and hours.

1. **Which rooms?** Counts for bedrooms, living areas and dining areas; checkboxes for kitchen, laundry, study, garage, shed, garden or patio, granny flat, attic or storage, other. This creates the room checklist, which can be renamed, added to and reordered later.
2. **Photo tips**, once: daylight and lights on, phone sideways, from the doorway, one or two wide shots per room, then anything special up close.
3. **Room checklist** with progress and "Finish later". Each room is not started, done, or "nothing for sale here".
4. **In a room**: (1) wide photos, (2) standout items (optional), (3) not for sale? "All for sale" or "Yes, some things".
5. **Name a standout item**: the photo, a text box, and common-item tags for that room first ("Show things from other rooms" for the rest), plus an optional price. A tag gives the item its name and category. "Save, take another" keeps the camera going.
6. **Not for sale**: each entry has a public label ("Sewing machine"), an optional photo, and an optional private family note.

## Pricing (research summary)

Common estate sale practice ([estatesales.org](https://estatesales.org/university/estate-sale-discounts/), [estatesales.net](https://www.estatesales.net/help/estate-sale-pricing)): full price on day 1, around 25% off on day 2 and 50% on the last day. Bundle deals on the last day are common. Discounts are often decided on what's left. Garage-sale extras like "fill a bag" suit the final hours.

The questionnaire offers four styles (`sales.pricing_style`):

| Style                   | Buyers see                                                   | Extra field               |
| ----------------------- | ------------------------------------------------------------ | ------------------------- |
| Priced, getting cheaper | "Priced. Sunday 25% off, half price from 1 pm."              | per-day discount (exists) |
| Everything must go      | "Everything must go: low prices, happy to deal."             |                           |
| Nothing over $X         | "Nothing over $50 (a few special things priced separately)." | `price_cap_cents`         |
| Make an offer           | "No price tags: make an offer."                              |                           |

Discount plan, suggested from the sale's days (day 1 full price, later days 25% off, the last day 50% off if there are 3+ days), all editable. Optional extras: **half price in the last hour** of the last day (`last_hour_discount_pct`), **bundle deals welcome** (`bundle_deals`), **fill a bag** at the end (`fill_a_bag_cents`). Existing `priced` / `offers_welcome` values map to "Priced, getting cheaper", with `offers_welcome` kept as a flag.

## Who sees what (server-side)

| Data                                         | Guest                       | Free member         | Paid member                            | Family and admins |
| -------------------------------------------- | --------------------------- | ------------------- | -------------------------------------- | ----------------- |
| Rooms (names, order)                         | Yes                         | Yes                 | Yes                                    | Yes               |
| Room (wide) photos                           | As today: one blurred cover | All                 | All                                    | All               |
| Public "not for sale" labels                 | Yes                         | Yes                 | Yes                                    | Yes               |
| Standout items (for sale or sold) and photos | Count and categories only   | From `opens − 48 h` | From publish, at most `opens − 7 days` | Always            |
| Keep items, family notes, keep photos        | Never                       | Never               | Never                                  | Always            |

- A "not for sale" entry is an `items` row with status `keep`: `public_label` (shown to buyers in one sentence per room), an optional private `keep_note` and optional private photos. Only the label is ever exposed.
- Standout items are visible only once the sale is public (approved) and, for each tier, from the time in the table. `published_at` = when the item was created or the sale was approved, whichever is later.

## Database (`…_walkthrough.sql`)

- **`sale_rooms`**: `id`, `sale_id`, `kind` (bedroom, living, dining, kitchen, laundry, study, garage, shed, outdoor, granny_flat, storage, other), `name` ("Bedroom 2"), `sort`, `status` (`todo` · `done` · `nothing_for_sale`). RLS: family reads and writes while the sale is editable; others read rooms of public sales through `public_rooms()`.
- **`sale_photos.room_id`** (nullable, `on delete set null`). Submit check becomes "5 or more photos across 2 or more rooms". Photos uploaded before M4 (no room) still count toward the 5.
- **`items`** (spec columns, plus `room_id`, `tag`, `created_by`, `created_at`, `updated_at`); statuses `draft` · `keep` · `for_sale` · `sold`. Walkthrough items are created `for_sale` when named (else `draft`); not-for-sale entries with a photo or note are `keep`. Triggers protect `sale_id`, `published_at` and `created_at`; cap at `catalogue_max_items` (500).
- **`item_photos`**: same as sale photos plus a 480 px `thumb_path`; up to 6 per item.
- **`public_items` view** and **`public_item_photos(item_id)`**: gated as above. **`public_catalogue_summary(sale_id)`**: count and per-category totals.
- **`search_items(...)`**: paid members only; keyword over standout items.
- **Pricing columns on `sales`**: `pricing_style` gains `everything_must_go` and `price_cap`; new `price_cap_cents`, `offers_welcome`, `bundle_deals`, `last_hour_discount_pct`, `fill_a_bag_cents`. Exposed through `public_sales`.
- **Helpers** (`sale_helpers`, invite by email, accept, remove) and the ownership changes to `owns_editable_sale()` / `can_read_sale()`: helpers can do the walkthrough and edit the listing; only the owner deletes, submits, invites, or sees `seller_profiles`. An invite must be accepted by an account with the invited email; invites last 14 days.
- **Tag library**: `src/lib/walkthrough/tags.ts`, a list of about 150 common items, each with a category and the room kinds it's common in. It's in code, not `app_settings`, because it's content rather than a setting.
- Settings: `catalogue_max_items` (500), `helper_invite_days` (14), `min_listing_photos` (5), `min_listing_rooms` (2).

## Other app changes

- **Review and submit**: the keep check from the spec. "3 things are marked not for sale. Has everyone in the family had a chance to look?", with "Email helpers a link to review".
- **Sale page**: pricing summary; "Room by room" (wide photos, the public not-for-sale line, standout items or the locked notice); `/sales/[slug]/items/[id]` for standout items.
- **Browse**: "Full catalogue" badge at 20+ standout items, "Has standout items" filter, "Most items" sort. Paid search shows matching standout items.
- **Seller dashboard**: walkthrough progress ("6 of 11 rooms"); sales you help with, marked "Helping".

## Not in M4

The item-by-item manager (parked by the owner), SMS invites, sale-day "mark sold" screen (M7; the status exists), keyword item alerts (M7).

## Tests

- SQL: keep rows and family notes invisible to guest, free, paid and other sellers through every view and function; public not-for-sale labels visible; standout items' window boundaries for paid (publish, 7 days) and free (48 h) to the microsecond; helpers' rights and limits; invite email match and expiry; "5 photos across 2 rooms" submit rule; pricing column checks.
- Vitest: room checklist generation, tag sorting by room, suggested discount plan, buyer pricing wording (and bereavement copy rules), catalogue window wording.
- Playwright (Android first): walkthrough from rooms to submit with pause and resume; not-for-sale entry with a private note, then scan HTML, RSC payload and direct REST calls as guest, free and paid for the note and keep photo path; free member before and after the 48 h mark with a fake clock; helper invite → accept → add a room photo.
