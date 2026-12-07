# Milestone 4 — Catalogue and keep list

Spec sections: "Item catalogue and keep list", "User roles" (seller helper), "Membership tiers and permissions" (catalogue rows), "Data model" (`items`, `item_photos`, `sale_helpers`, `public_items`), "Routes" (`/seller/sales/[id]/catalogue`, `/seller/sales/[id]/helpers`, `/invite/[token]`, `/sales/[slug]/items/[id]`, `/search` items for paid members).

## Acceptance criteria

- [ ] Keep items never appear to anyone but the seller and helpers
- [ ] Paid vs free catalogue windows are enforced server-side

## Status

Plan written 7 Dec 2026. **Wireframes waiting on the owner** (https://claude.ai/artifact/RB3HMntPFTcYgCPbpZtruq) before the catalogue manager, quick-add and buyer catalogue screens are built. The database layer doesn't depend on layout, so it can start first.

## Scope

In: item CRUD with 1–6 photos, camera quick-add, swipe-through draft editor, bulk actions (room, category, keep, publish, delete), keep list with notes and the pre-publish checklist (with "email helpers a link to review"), mark sold, helpers (invite by email, accept, remove, leave), catalogue visibility windows, buyer catalogue on the sale page, item detail page, paid catalogue search, and the M3 deferrals: "Has catalogue" filter, "Most items" sort, "Full catalogue" badge (20+ items).

Not in M4: SMS invites (SMS is off until Twilio is approved; email only), sale-day mode page (M7; one-tap "Sold" is in the catalogue manager now), keyword item alerts (M7), reports button on items (admin work still to place).

## Item lifecycle

`draft` → `for_sale` (published) → `sold`, and `keep` from any state except `sold`.

- **Draft**: created by quick-add (one per photo) or "Add item". Seen only by the family.
- **For sale**: the seller publishes drafts, one at a time or "Publish all ready" (ready = title, category and a photo). `published_at` is set the first time an item becomes for sale and doesn't move after that.
- **Keep**: with an optional note ("Sarah wants this"). Never public, never counted, never searchable outside the family.
- **Sold**: one tap, reversible. Stays visible to buyers with a "Sold" overlay, sorted to the bottom.
- The first time a sale's items are published, the seller sees the keep checklist: "X items are marked Keep, Y are for sale. Has everyone had a chance to look?", with "Email helpers a link to review" and "Publish now".

## Who sees which items (server-side, in `public_items`)

Only items with status `for_sale` or `sold`, on a sale that's in `public_sales` (approved, and the page still up). Let `opens` = first day's opening.

| Caller            | Sees for-sale and sold items from                                                       |
| ----------------- | --------------------------------------------------------------------------------------- |
| Paid member       | `published_at`, but not earlier than `opens − paid_catalogue_max_days` (7)              |
| Free member       | `opens − catalogue_public_hours` (48), and only once published                          |
| Guest             | Never. Gets the item count and category totals only, from `public_catalogue_summary()`. |
| Family and admins | Everything, including drafts and keep, through the tables (RLS)                         |

- Guest counts include published items only (for sale + sold), from the start of the paid window. Keep and draft items are never counted.
- Item photos: none for guests. Members get signed URLs only for items `public_items` returns them, through `public_item_photos(item_id)`.
- After the sale ends, items stay visible as long as the sale page is up (30 days), like the sale itself.

## Database (`…_catalogue.sql`)

- **`sale_helpers`**: `sale_id`, `invited_email` (primary key together, as in the spec), `user_id` (set on accept), `invited_by`, `token_hash` (sha256; the raw token only goes in the email), `expires_at` (14 days), `status` (`invited` · `active` · `removed`), `created_at`, `accepted_at`. RLS: family reads; owner invites and removes; a helper can remove themself. Accepting goes through `accept_helper_invite(token)` (security definer).
- **Invite acceptance**: the signed-in account's email must match the invited email. If it doesn't, the page says which address the invite was sent to (masked) and asks them to sign in with it or ask the seller to re-invite. Protects the keep list if a link is forwarded.
- **Ownership functions** (M2): `owns_editable_sale()` and `can_read_sale()` also accept active helpers. Add `is_sale_family(sale_id)` (owner or active helper). Add a helpers' update policy on `sales`. Owner-only: deleting the sale, submit / withdraw review, inviting and removing helpers, and `seller_profiles` (bereavement details stay with the owner). `protect_sale_columns` already blocks changing `owner_id`. SQL tests for every one of these.
- **`items`**: spec columns plus `created_by`, `created_at`, `updated_at`, `thumb_photo_id`. `search_tsv` generated (title A, category B, description C), GIN and trigram indexes. RLS: family reads and writes while the sale is editable (draft, in review, scheduled, live); admins read. Triggers protect `sale_id`, `published_at`, `created_at`; set `published_at` on first publish; refuse `for_sale` without title, category and a photo; cap items per sale at `catalogue_max_items` (500).
- **`item_photos`**: `id`, `item_id`, `storage_path`, `thumb_path` (480 px), `width`, `height`, `sort`. Max 6 per item (trigger). Same rules as sale photos: private bucket, only the server writes, sharp strips EXIF and GPS.
- **`public_items` view**: select-only, owner's rights, gated as in the table above. Columns: id, sale_id, title, description, category, room, price_cents, make_offer, condition, dimensions, sold flag, published_at, sort.
- **`public_catalogue_summary(sale_id)`**: item count and per-category totals, for everyone.
- **`search_items(q, …)`**: paid members only (returns nothing for others). Reads `public_items`; keyword, category, distance to the fuzzed sale point, upcoming sales only.
- `search_sales()`: add `has_catalogue` filter and `most_items` sort; `public_sales` gets `item_count`.
- Settings: `catalogue_max_items` (500), `helper_invite_days` (14). `catalogue_public_hours` and `paid_catalogue_max_days` already exist.

## App

- **Wizard**: new "Catalogue" step after Photos. Optional; shows item counts and links to the catalogue manager.
- **`/seller/sales/[id]/catalogue`**: tabs All · Drafts · For sale · Keep · Sold; big "Add items with camera" button; list of items with thumbnail, title, price, status; select mode with a bottom bar for bulk actions.
- **Quick-add**: `<input type="file" accept="image/*" capture="environment" multiple>`. Each photo uploads in order (with retry) and becomes a draft. Then "Add details" opens the swipe-through editor.
- **Swipe-through editor**: one draft per screen, big photo, title, price or "make an offer", category and room (both remember the last value), Keep toggle and note. Swipe or "Next" saves. Items with no price show "Price on the day" to buyers (prices are optional).
- **Item edit page**: all fields, up to 6 photos, reorder, delete.
- **`/seller/sales/[id]/helpers`**: invite by email, list with status, resend, remove. Copy follows the seller mode (bereavement wording).
- **`/invite/[token]`**: explains what helpers can do, sign in or sign up, accept.
- **Seller dashboard**: sales where you're a helper appear alongside your own, marked "Helping".
- **Sale page**: catalogue section. Guests: count and category totals with a sign-up prompt. Free members before their window: same, plus "Catalogue opens to members on Thu 10 Dec at 9 am. Paid members can see it now." Paid / in window: grid with photos, filter by category and room, sold at the bottom.
- **`/sales/[slug]/items/[id]`**: photos, title, price, condition, dimensions, room, sale link. Not found (404) if `public_items` doesn't return it; guests are sent to sign in. Not indexed.
- **Search**: `/sales?q=` shows matching items above sales for paid members; free members see a one-line upsell.
- **Browse**: "Has catalogue" filter, "Most items" sort, "Full catalogue" badge.

## Tests

- SQL: keep and draft items invisible through `public_items`, `public_catalogue_summary`, `search_items` and `public_item_photos` for guest, free, paid and other sellers; window boundaries to the microsecond for paid (7 days, and `published_at`) and free (48 h); helpers can edit listing and items but not delete the sale, submit, invite or read `seller_profiles`; removed helpers lose access; invite email must match; expired tokens fail; item and photo limits; `published_at` fixed after first publish.
- Vitest: catalogue window helper and wording, ready-to-publish rules, invite token hashing, copy rules for bereavement mode.
- Playwright: the two acceptance criteria (scanning HTML, RSC payloads and direct REST calls for a keep item's title and photo path as guest, free, paid and another seller; free member before and after the 48 h mark with a fake clock), quick-add on the Android viewport, bulk actions, keep checklist, helper invite → accept → edit.
