# Estate Sale Marketplace — MVP Build Spec

Dec 6, 2026 · @Chad Barnier

## Overview

The MVP is a mobile-first web app where Australian families list estate sales for free and buyers pay a monthly membership for early access, priority entry and alerts. It launches in one city (Sydney or Melbourne, decided before build) and expands to garage sales later.

**Problem.** Australia has no dedicated place to find or run walk-through estate sales. Contents usually go to auction houses or clearance firms, or are posted piecemeal on Facebook Marketplace and Gumtree. Families get poor turnout; thrifters, flippers and collectors have no reliable source.

**Business model.** Revenue comes from buyer memberships. Sellers (families) list for free so the map fills up. Referral income from after-sale services (clearance, cleaning, skip bins, removalists) is a later phase.

**MVP goals (first 6 months after launch, one city)**

| Goal | Target |
| --- | --- |
| Published estate sales | 50+ |
| Weekends with at least one sale | 80% |
| Free member accounts | 3,000 |
| Paid members | 300 |
| Booked entry slots per sale (median) | 40 |
| Seller satisfaction (post-sale survey) | 4.5 / 5 |

**Product principles**

- **Supply first.** Every decision makes listing easier for families. Nobody pays to browse an empty map.
- **Care for sellers.** Many sellers are grieving. Copy is gentle, nothing is pushy, and a real person is reachable.
- **Paid gives speed, not access.** Free members can still see addresses and attend; paid members get there first and know more.
- **Mobile first.** Buyers use it in the car on a Saturday morning; sellers photograph items on a phone.
- **Safe by default.** An empty home is a target. Addresses are revealed late and only to signed-in users.

## User roles

The MVP has six roles. One account can hold several (a buyer can also run a sale).

| Role | Who | What they do |
| --- | --- | --- |
| Guest | Anyone not signed in | Browses a limited view: suburb, dates, blurred photos |
| Free member | Signed-up buyer | Sees full listings and addresses, books entry slots from the second hour |
| Paid member | Subscribed buyer | Everything free members get, plus early catalogue access, first-hour slots, alerts |
| Seller | Family member running a sale (DIY) | Creates and manages listings, catalogue, entry slots, sale-day mode |
| Seller helper | Relative invited by the seller | Edits the same listing and catalogue; cannot delete the sale or change ownership |
| Admin | Founder / support staff | Reviews listings, manages users, sends care packages, handles reports |

**Buyer personas**

- **Collector.** Hunts specific things (Royal Doulton, vinyl, militaria). Wants keyword alerts and catalogue search.
- **Flipper / reseller.** Visits several sales each weekend, cares about being first. Most likely to pay.
- **Vintage and thrift lover.** Browses for fun and interiors finds. Wants photos and a nice weekend plan.
- **Practical buyer.** Needs a fridge, tools or furniture cheaply. Cares about location and pickup.

**Seller personas**

- **Executor or adult child** clearing a parent's home after a death. Grieving, time-poor, often interstate.
- **Family moving a parent into aged care.** Working to a fixed move-in date.
- **Downsizer.** Selling their own excess contents before a move.

## Membership tiers and permissions

Paid membership costs **A$8/month or A$79/year** (GST inclusive), with a 14-day free trial. Prices live in config, not code. Until the launch city has steady supply, every new account gets a free **Founding Member** period (admin-set end date) with paid features switched on.

| Capability | Guest | Free member | Paid member |
| --- | --- | --- | --- |
| Browse map and list of sales | Yes (suburb only) | Yes | Yes |
| See photos | First photo blurred, rest hidden | Yes | Yes |
| See street address | No | Morning of Day 1 (free reveal time) | From address reveal time (default 48 h before) |
| See full item catalogue | No | From catalogue public time (48 h before sale) | From publish (up to 7 days before), plus 48 h head start |
| Book entry slot | No | Second hour onward | First hour onward |
| Saved sales (favourites) | No | Up to 10 | Unlimited |
| Saved searches with alerts | No | 1 (daily digest) | Up to 20 (instant) |
| Keyword item alerts | No | No | Yes |
| Catalogue search across all sales | No | No | Yes |
| Add to calendar, share, directions | Share only | Yes | Yes |
| Weekend planner (ordered list of booked slots) | No | No | Yes |

**Rules**

- The **first-hour window** is the first 60 minutes of Day 1. The seller can extend it to 90 minutes but cannot remove it.
- If first-hour slots are not fully booked 24 h before opening, the remainder opens to free members.
- **Address reveal** for paid members defaults to 48 h before opening. Sellers may choose 24 h or 72 h. Nobody sees the address earlier, for safety.
- **Free reveal**: free members see the address on the morning of Day 1, `free_address_reveal_hours` before opening (app setting, default 2 h, so 5am for a 7am start). This gives members time to plan their weekend, and means fewer people know an empty home's address in advance.
- A paid member whose subscription lapses keeps any slots already booked.

## Seller onboarding and care

Seller onboarding is a short, warm questionnaire that tailors the experience and, where a family is grieving, triggers a handwritten condolence card. All answers are private and never shown on a listing.

**Onboarding questionnaire (one question per screen, every question skippable)**

1. Your name, mobile number and email (mobile verified by SMS code).
2. "What's prompting your sale?" Single choice: loss of a loved one · moving into care · downsizing · moving house · other (free text). Helper line: "So we can tailor the help we give you. This is never shown publicly."
3. If loss of a loved one: "Would you like us to send a card?" Yes/No. If yes, the postal address and the name to address it to. Optional: the loved one's first name (used only in the card and in a private admin note).
4. If moving into care: the move-in date (used to suggest sale dates that finish at least 5 days before).
5. Suburb and postcode of the sale property.
6. Roughly when you'd like to hold the sale: this month · next month · not sure yet.
7. "Is anyone else helping you?" Invite helpers by email or mobile now or later.
8. "Would you like a call from us to help set up your sale?" Yes/No, with a preferred time.

**Experience modes (stored as `seller_mode` on the seller profile)**

| Mode | Triggered by | Changes |
| --- | --- | --- |
| Bereavement | Loss of a loved one | Gentler copy, no countdown or urgency language, no marketing emails, "talk to a person" button on every seller screen, care card task created for admin |
| Care move | Moving into care | Suggested dates work back from the move-in date; checklist includes "items going with them" |
| Standard | Anything else / skipped | Default copy and reminders |

**Care programme**

- **Condolence card.** When a bereaved seller says yes, an admin task "Send card" is created with the address and names. The card is handwritten, signed by a real person, sent within 3 business days of sign-up, and contains no offers or heavy branding. Admin marks it sent; the system records the date.
- **Thank-you after the sale.** After a completed sale, admin may optionally send flowers or a small gift (budget field, default A$40). Tracked the same way.
- **Concierge set-up.** For the first 50 sales, a team member offers to help by phone: writing the description, pricing advice, choosing dates. Flag `concierge_requested` drives an admin queue.
- **Tone rules for all seller copy.** Plain and kind. Never "Hurry!", "Don't miss out" or exclamation marks in bereavement mode. Refer to "your family's things", not "inventory".
- **Seller guide.** A built-in "How to run an estate sale" guide (static pages): preparing the house, pricing, staffing on the day, payments, safety, what to do with leftovers.

## Listing creation

Listing is free and uses a step-by-step wizard that saves a draft after every step. A sale goes live only after admin review (target: within 24 h).

**Wizard steps**

1. **Basics.** Sale title (prefilled suggestion, e.g. "Full house contents — mid-century furniture, tools, china"), sale type, short description.
2. **Dates and hours.** One to four days, each with its own open and close time and an optional discount for that day.
3. **Location.** Street address (Google Places autocomplete), with a privacy preview showing what guests and members see before reveal time.
4. **Entry and queue.** Slot length, people per slot, first-hour window, walk-ins allowed after a time (see Entry queue).
5. **Photos.** At least 5 overview photos of rooms (required to publish).
6. **Catalogue.** Optional item-by-item entries (see Item catalogue).
7. **Buyer information.** Payment methods, parking, access, rules.
8. **Share kit.** Social graphics, printable signs.
9. **Review and submit.**

**Listing fields**

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| title | text, 80 chars | Yes |  |
| sale\_type | enum | Yes | estate · downsizing · moving (garage types reserved for later) |
| description | rich text, 2,000 chars | Yes |  |
| highlights | 3–5 short strings | No | Shown as chips on cards |
| categories | multi-select | Yes, at least 1 | Furniture, mid-century, antiques, art, china & glass, kitchenware, tools & workshop, garden, books, vinyl & music, collectables, jewellery, clothing & textiles, electronics, appliances, outdoor & camping, toys, sewing & craft, vehicles & trailers, other |
| days\[\] | date + open time + close time + discount % | Yes, 1–4 | Times in local timezone |
| address | structured (street, suburb, state, postcode, lat/lng) | Yes | Stored exactly; public location is fuzzed |
| address\_reveal\_hours | 24 · 48 · 72 | Yes | Default 48 |
| parking\_notes | text | No | e.g. "Street parking only, please don't block driveways" |
| access\_notes | text + flags | No | Flags: stairs, single level, wheelchair access, steep driveway |
| payment\_methods | multi-select | Yes | Cash, PayID, bank transfer, card (tap) |
| pricing\_style | enum | Yes | Priced · priced, offers welcome · make an offer |
| large\_item\_pickup | text | No | e.g. "Large items collected Sunday 3–5pm; bring your own help" |
| trailer\_needed | boolean | No | Shown as a badge |
| house\_rules | text | No | e.g. "No early birds. Bags may be checked." |
| wet\_weather | text | No |  |
| contact\_preference | enum | Yes | In-app messages only (default) · phone shown after booking |
| cover\_photo + photos\[\] | images | Yes, 5+ | Max 40, auto-resized, EXIF stripped |
| display\_name | text | No | e.g. "The Smith family". Never the deceased's full name unless the seller types it |
| status | enum | System | draft · in\_review · scheduled · live · ended · cancelled · rejected |

**Public location fuzzing.** Before reveal time, the map pin is a 600 m radius circle centred on a point randomly offset up to 400 m from the true location (offset stored once per listing so it doesn't move). Guests see the suburb name only.

**Editing after publish.** Sellers can edit everything except the address once any slot is booked; changing dates after bookings exist notifies all booked attendees and frees their slots.

## Item catalogue and keep list

The catalogue lets sellers show individual items before the sale; it is the main reason collectors and flippers pay. It is optional, but listings with 20+ items get a "Full catalogue" badge.

**Item fields**

| Field | Type | Required |
| --- | --- | --- |
| photos | 1–6 images | Yes |
| title | text, 80 chars | Yes |
| description | text, 500 chars | No |
| category | single select (same list as listing) | Yes |
| room | free text with suggestions (Lounge, Kitchen, Garage, Shed, Bedroom 1…) | No |
| price | A$ amount, or "make an offer" | No |
| condition | enum: excellent · good · fair · for parts | No |
| dimensions | text | No |
| status | enum: draft · keep · for\_sale · sold | System |

**Fast entry on mobile.** "Add items" opens the camera; each shot creates a draft item. The seller then swipes through drafts to add a title and price. Bulk actions: set room, set category, delete.

**Keep list.** Any family member with access can mark an item **Keep** (with an optional note, e.g. "Sarah wants this"). Keep items are never public. Before the catalogue goes public the seller sees a checklist: "X items are marked Keep, Y are for sale. Has everyone had a chance to look?" with an option to email helpers a link to review.

**Visibility timeline**

- Paid members see for-sale items as soon as the seller publishes them (up to 7 days before the sale).
- Free members see them 48 h before opening.
- Guests see the item count and category totals only.

**Sale day.** The seller (or helper) can mark items Sold with one tap; sold items show a "Sold" overlay and sort to the bottom. No online payment or holds for items in the MVP: buying happens in person.

## Entry queue and timed entry

Buyers book a free timed entry slot instead of lining up; paid members book the first hour. This is the signature feature: it controls crowds for the family and gives members a clear reason to pay.

**Seller settings (per sale day)**

| Setting | Default | Range |
| --- | --- | --- |
| Slot length | 15 min | 10, 15, 20, 30 min |
| People per slot | 10 | 2–40 |
| Max party size per booking | 2 | 1–4 |
| First-hour (members) window on Day 1 | 60 min | 60–90 min |
| Booked entry ends at | 2 h after opening | Any time, or "all day" |
| Walk-ins after booked entry ends | On | On / off |
| Slots on Day 2+ | Off (walk-in only) | On / off |

**Booking rules**

1. Booking opens 72 h before the sale (paid members) and 48 h before (free members). Booking does not wait for the address; until the user's reveal time the booking shows the suburb and when the address will appear.
2. One booking per user per sale (covers the whole party). A user may switch to another slot if capacity allows.
3. Paid members may book any slot; free members may book slots outside the first-hour window.
4. 24 h before opening, unbooked first-hour capacity opens to free members.
5. Buyers manage their own booking: they can change to a later slot with room, switch to walking in, or cancel ("I can't make it") at any time before their slot ends. None of these count against them. See **Arrival and roll call** below.
6. **Keeping your booking.** A booking that ends with no check-in, no change and no cancellation is a **missed booking**. Three missed bookings in 90 days pause booking for 30 days (walk-in still allowed). Both numbers live in `app_settings`. Buyers see this on `/me` as "Keeping your bookings", in positive words: never "strike" or "penalty" in any copy. (Internally the table and column keep the name `strikes`; see DECISIONS #86.)
7. When every slot for the day is full, the user can join the day's **waitlist** (one line per sale day, not per slot); if a spot frees, the first person on the waitlist is offered it, whatever its time, by app notification (email if push isn't allowed), and has 15 minutes to accept (DECISIONS 102, 103).
8. Booking reveals the full address immediately if reveal time has passed; otherwise it shows the reveal time.

**Arrival and roll call**

Buyers manage their own arrival in the app, so the family never has to decide anything at the door. Designs: `docs/brand/app-brand.html` (Your entry, Checked in, Running late, Sale day: the line, Roll call).

- Each booking has a QR code and a 4-character code (in the app, in the confirmation email, and in Apple/Google Wallet if time allows).
- **I'm here.** Buyers tap "I'm here" when they reach the gate, from 30 minutes before their slot (`checkin_open_minutes`, app setting) until their slot ends. The family sees them as checked in.
- **Running late.** Buyers choose a later slot with room, "Join the walk-ins", or "I can't make it". The door list updates straight away. A cancellation frees the space and releases the waitlist.
- **Roll call.** At the start of each slot the door screen shows **Roll call**: the names checked in for that slot, then, if there are spaces, **early birds**. The family reads the names out and taps anyone who isn't there. Taps are the only door action needed.
- **Early birds.** A buyer checked in for a later slot can be offered a space in the current roll call only if it has room after its own checked-in bookings (spaces left by changes, cancellations or people not yet here). Early birds are ordered by their booked slot time, then check-in time. In members' hour, only members can fill spaces as early birds. An early bird who is called and goes in completes their booking.
- People who don't check in by the end of their slot become a missed booking (rule 6). The family can still let anyone in at any time.
- The seller's **door mode** also scans QR codes or accepts typed codes (for buyers without a phone), shows "Now letting in 9:15 to 9:30", counts (checked in, not here yet, changed plans) and a large "Admit walk-in" counter.
- Door mode works offline: it downloads the booking list when opened and syncs check-ins and roll-call taps when back online. Buyer self check-ins made while the door is offline appear when it reconnects; the roll call list shows when it last synced.
- The door list shows each buyer's first name and last initial, party size, code and status. Never phone numbers or emails.

**Live status for buyers**

The listing shows a live banner on sale day: "Open now · admitting 9:45 slot · walk-ins from 11:00" plus seller-posted updates (see Sale-day mode under Notifications).

**Edge cases**

- Seller changes slot capacity after bookings exist: capacity can't drop below existing bookings in any slot.
- Seller cancels the sale: all bookers are notified by push, email and SMS.
- Daylight saving changes: all times stored in UTC with the sale's IANA timezone (e.g. Australia/Sydney).

## Discovery: map, search, filters and alerts

Buyers find sales through a combined map and list view, filters, keyword search and alerts. The home screen defaults to "This weekend near me".

**Browse views**

- **Map + list** (split on desktop, toggle on mobile). Pins cluster when zoomed out. Before reveal, pins show as fuzzy circles.
- **Sale card:** cover photo (blurred for guests), title, suburb, distance, dates, highlights chips, badges (Full catalogue, Trailer needed, Members' hour), heart button.
- **Sale page:** gallery, dates and hours, entry and booking panel, catalogue grid, buyer information, map (fuzzed or exact), share, add to calendar, directions (opens Google/Apple Maps after reveal).

**Filters**

| Filter | Options |
| --- | --- |
| When | Today · This weekend · Next 7 days · Pick dates · Open now |
| Distance | 5 · 10 · 25 · 50 km from my location or a chosen suburb |
| Sale type | Estate · Downsizing · Moving |
| Categories | Multi-select from the category list |
| Payment | Card accepted · PayID accepted |
| Has catalogue | Yes |
| Entry | Slots available · Walk-ins welcome |
| Access | Single level · Wheelchair access |

Sort: soonest · nearest · newest listed · most items.

**Search**

- Free-text search over sale titles, descriptions, highlights and (for paid members) item titles and descriptions across all upcoming sales.
- Postgres full-text search with English stemming plus trigram matching for typos; no external search service in the MVP.

**Saved searches and alerts**

- Save any filter + keyword combination with a name. Free members: 1 saved search, daily email digest. Paid members: up to 20, instant push or email (user's choice).
- **Keyword item alerts (paid):** e.g. "Royal Doulton", "Makita", "teak sideboard". Triggered when a matching item or sale is published within the alert's radius.
- Alerts never fire for a sale before that user is allowed to see the content (respects the visibility timeline).

**Saved sales and weekend planner**

- Heart a sale to save it. Saved sales appear in "My weekend" grouped by day.
- Paid members get the **weekend planner**: booked slots and saved sales in time order, with travel time between each (Google Distance Matrix) and a warning when two bookings overlap or travel time doesn't fit. Full route optimisation is a later phase.
- Every saved or booked sale offers Add to calendar (.ics download, Google Calendar link) and Share.

## Sharing, social graphics and signage

Every listing comes with a free share kit so families can promote their sale in minutes; every share links back to the sale page and drives sign-ups.

**Share kit (generated server-side when a listing is approved, regenerated on edit)**

| Asset | Size | Content |
| --- | --- | --- |
| Instagram / Facebook post | 1080 × 1080 PNG | Cover photo, title, suburb, dates, "Book your entry at \[app URL\]" |
| Story | 1080 × 1920 PNG | 3 photos, dates, QR code |
| Facebook event cover | 1920 × 1005 PNG | Cover photo, title, dates |
| A4 street sign | PDF | Big "ESTATE SALE" + arrow, dates, hours, QR code (print-friendly, mostly black on white) |
| A5 flyer | PDF | Photo, highlights, dates, QR code, "Book a free entry time" |

Graphics use 3 templates (choose in step 8). Never show the street address on any shared graphic; QR codes and links go to the sale page, which handles reveal timing.

**Ready-made captions.** The share screen offers six captions with a copy button, filled in with the sale's suburb, dates, highlights, walk-in time, payment methods and link: a local Facebook group, the seller's own page or Instagram, Marketplace, "early access, in your words", a group that doesn't allow links (no link, points to the QR code), and a gentle "friends and neighbours" version (the default in bereavement mode). Approved wording: `docs/brand/share-captions.md`. Captions never include the street address or prices.

**Share buttons on every sale page**

- Native share sheet on mobile (Web Share API); fallback buttons for Facebook, WhatsApp, Messenger, SMS, email and copy link.
- Open Graph and Twitter card tags so links unfurl with photo, title, suburb and dates.
- Shared links include a `?ref=` code so the seller sees share-driven visits in their stats.

**Planning with friends**

- "Send to a friend" shares the sale link with a short message.
- Add to calendar: .ics file and Google Calendar link with the sale name, dates, booked slot (if any), and the sale page URL. The address is added only if reveal time has passed.

**Seller stats (on the seller dashboard)**

Page views, saves, bookings by slot, share clicks by channel, and check-ins on the day.

## Payments and subscriptions

Stripe handles all payments: buyer subscriptions only in the MVP. Sellers pay nothing and no item sales go through the platform.

- **Stripe Checkout** for sign-up to monthly (A$8) or annual (A$79) plans, prices in AUD, GST-inclusive, with Stripe Tax enabled for Australian GST.
- **Free trial:** 14 days, card required. One trial per user (tracked by user ID and card fingerprint).
- **Stripe Customer Portal** for upgrading, downgrading, updating card, cancelling and downloading tax invoices.
- **Webhooks** (`checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed`) update a `subscriptions` table; membership tier is derived from that table, never trusted from the client.
- **Failed payments:** Stripe Smart Retries; user keeps paid access during a 7-day grace period with an in-app banner.
- **Founding Member period:** a global setting `founding_until` (date). While it's in the future, every signed-in user is treated as paid. After it passes, users see a one-time offer screen.
- **Promo codes:** Stripe coupons (e.g. referral partners' codes giving 3 months free).
- **Apple/Google in-app purchase:** not needed while the product is a web app/PWA. Revisit if native apps are built.

Future (not MVP): optional paid seller boosts; referral fees from after-sale services.

## Notifications

Notifications go by web push (PWA), email and SMS; users control each type in settings, and sellers in bereavement mode receive no marketing at all.

| Event | Recipient | Channels | Timing |
| --- | --- | --- | --- |
| Listing approved / needs changes | Seller | Email, push | On admin action |
| New booking digest | Seller | Email | Daily 6pm until sale |
| Sale reminder + door mode link | Seller | Email, SMS | 24 h and 2 h before opening |
| Booking confirmation (QR, code, slot) | Buyer | Email, push | On booking |
| Address revealed | Buyers who saved or booked | Push, email | At reveal time |
| Slot reminder | Buyer | Push, SMS (opt-in) | 2 h before slot |
| Waitlist spot available | Buyer | Push, SMS | On release, 15-min hold |
| Sale changed or cancelled | Booked + saved buyers | Push, email, SMS | On change |
| Seller sale-day update | Booked + saved buyers | Push | On post |
| Saved search / keyword alert | Buyer | Push or email (choice) | Instant (paid) or daily digest (free) |
| Trial ending, payment failed | Buyer | Email | 3 days before / on failure |
| Post-sale survey | Seller | Email | Day after last sale day |

**Sale-day mode (seller)**

On sale days the seller dashboard switches to a big-button mobile view: Door mode (the line and roll call), **Getting paid**, Mark items sold, and **Post an update** with presets ("Day 2: everything 25% off", "Last hour: 50% off", "Large furniture still available", "We're closing early") or custom text (140 chars). Updates show on the listing and push to booked and saved buyers, limited to 4 per day.

**Getting paid.** The seller can enter a PayID name and number (and optionally bank transfer details) once. Sale-day mode shows them on a large "Pay by PayID" card to show at the pay table, with a full-screen option and a reminder to check the money has arrived before things leave the house. These details are visible only to the seller and helpers, never on the listing or to buyers in the app. The listing shows payment methods only.

Quiet hours: no push or SMS between 9pm and 7am local time, except waitlist offers in the 2 h before a slot.

## Admin console and moderation

A simple internal admin area (role-gated, under `/admin`) lets the founder review listings, look after sellers and handle problems.

- **Review queue.** Listings in review with photos, fields and a checklist (real estate sale, photos appropriate, no personal documents or faces visible, address valid, no prohibited items). Actions: approve, request changes (with message), reject.
- **Care tasks.** Queue of condolence cards, thank-you gifts and concierge call requests, each with name, address, notes, due date, status (to do · done) and cost.
- **Users.** Search, view role/tier/strikes, reset strikes, suspend, impersonate (read-only view as user, logged).
- **Sales.** All sales with status, bookings, check-ins; cancel a sale on the seller's behalf.
- **Reports.** Users and buyers can report a sale or item (scam, prohibited item, wrong info, unsafe). Reports queue with resolve notes.
- **Settings.** `founding_until`, prices (display only; Stripe is source of truth), first-hour default, launch city bounding box, feature flags.
- **Metrics.** Simple counts: live sales this weekend, sign-ups, paid members, MRR (from Stripe), bookings, check-in rate, no-show rate.
- **Audit log** of every admin action.

**Prohibited items** (shown to sellers in the guide and listing form): firearms and ammunition, prescription medicines, alcohol (unless licensed), tobacco and vapes, recalled products, unsafe cots and child car seats, asbestos-containing items, wildlife products, anything illegal to sell in the state.

## Data model

The schema below is the starting point for Postgres (Supabase) with PostGIS. All timestamps are `timestamptz` in UTC; each sale stores its IANA timezone. Row Level Security is on for every table.

```sql
-- Users & profiles (auth.users comes from Supabase Auth)
profiles (id uuid pk -> auth.users, display_name text, mobile text, mobile_verified bool,
  role text check (role in ('user','admin')), home_suburb text, home_point geography(point),
  strikes int default 0, booking_blocked_until timestamptz, created_at timestamptz)

seller_profiles (user_id uuid pk -> profiles, seller_mode text check (seller_mode in ('bereavement','care_move','standard')),
  sale_reason text, reason_other text, care_card_opt_in bool, card_recipient_name text,
  card_postal_address jsonb, loved_one_first_name text, move_in_date date,
  concierge_requested bool, concierge_preferred_time text, marketing_opt_out bool)

subscriptions (id uuid pk, user_id uuid -> profiles, stripe_customer_id text, stripe_subscription_id text,
  status text, plan text check (plan in ('monthly','annual')), current_period_end timestamptz,
  trial_end timestamptz, grace_until timestamptz, updated_at timestamptz)

-- Sales
sales (id uuid pk, owner_id uuid -> profiles, title text, sale_type text, description text,
  highlights text[], categories text[], status text, display_name text,
  street text, suburb text, state text, postcode text, location geography(point),
  fuzzed_center geography(point), timezone text default 'Australia/Sydney',
  address_reveal_hours int default 48, parking_notes text, access_flags text[], access_notes text,
  payment_methods text[], pricing_style text, large_item_pickup text, trailer_needed bool,
  house_rules text, wet_weather text, contact_preference text, cover_photo_id uuid,
  first_hour_minutes int default 60, search_tsv tsvector, published_at timestamptz,
  created_at timestamptz, updated_at timestamptz)

sale_days (id uuid pk, sale_id uuid -> sales, day_date date, opens_at timestamptz, closes_at timestamptz,
  discount_pct int, slots_enabled bool, slot_minutes int, slot_capacity int, max_party int,
  booked_entry_until timestamptz, walk_ins bool)

sale_helpers (sale_id uuid -> sales, user_id uuid -> profiles, invited_email text, invited_mobile text,
  status text, primary key (sale_id, invited_email))

sale_photos (id uuid pk, sale_id uuid -> sales, storage_path text, width int, height int, sort int)

items (id uuid pk, sale_id uuid -> sales, title text, description text, category text, room text,
  price_cents int, make_offer bool, condition text, dimensions text,
  status text check (status in ('draft','keep','for_sale','sold')), keep_note text,
  published_at timestamptz, search_tsv tsvector, sort int)

item_photos (id uuid pk, item_id uuid -> items, storage_path text, sort int)

-- Entry queue
slots (id uuid pk, sale_day_id uuid -> sale_days, starts_at timestamptz, ends_at timestamptz,
  capacity int, members_only bool)

bookings (id uuid pk, slot_id uuid -> slots, sale_id uuid -> sales, user_id uuid -> profiles,
  party_size int, code text unique, status text check (status in ('booked','cancelled','checked_in','no_show')),
  created_at timestamptz, cancelled_at timestamptz, checked_in_at timestamptz,
  unique (sale_id, user_id) where status in ('booked','checked_in'))

waitlist (id uuid pk, slot_id uuid -> slots, user_id uuid -> profiles, position int,
  offered_at timestamptz, offer_expires_at timestamptz, status text)

walk_in_counts (sale_day_id uuid -> sale_days, count int, updated_at timestamptz)

strikes (id uuid pk, user_id uuid -> profiles, booking_id uuid -> bookings, reason text, created_at timestamptz)

-- Discovery
saved_sales (user_id uuid, sale_id uuid, created_at timestamptz, primary key (user_id, sale_id))
saved_searches (id uuid pk, user_id uuid, name text, query text, filters jsonb,
  center geography(point), radius_km int, keyword_alert bool, channel text, last_run_at timestamptz)

-- Engagement
sale_updates (id uuid pk, sale_id uuid, author_id uuid, body text, created_at timestamptz)
share_events (id uuid pk, sale_id uuid, channel text, ref text, created_at timestamptz)
page_views (sale_id uuid, day date, views int, primary key (sale_id, day))
notifications (id uuid pk, user_id uuid, type text, payload jsonb, channel text, sent_at timestamptz, read_at timestamptz)
push_subscriptions (id uuid pk, user_id uuid, endpoint text, keys jsonb)

-- Admin
care_tasks (id uuid pk, seller_id uuid, sale_id uuid, type text check (type in ('condolence_card','thank_you_gift','concierge_call')),
  status text, due_date date, cost_cents int, notes text, done_at timestamptz, done_by uuid)
reports (id uuid pk, reporter_id uuid, sale_id uuid, item_id uuid, reason text, details text, status text, resolution text)
referral_partners (id uuid pk, name text, type text, contact text, code text unique)  -- funeral homes, aged care, etc.
admin_audit (id uuid pk, admin_id uuid, action text, target text, data jsonb, created_at timestamptz)
app_settings (key text pk, value jsonb)  -- founding_until, launch_bbox, flags
```

**Key rules enforced in the database**

- Booking capacity: insert into `bookings` goes through a Postgres function `book_slot(slot_id, party_size)` that locks the slot row (`SELECT … FOR UPDATE`), checks capacity, tier and window, and inserts atomically.
- Visibility: views `public_sales` and `public_items` return only the fields a caller may see given their tier and the current time (address columns null before reveal; items filtered by tier window).
- `seller_profiles` is readable only by its owner and admins.

## Tech stack and architecture

The MVP is a single Next.js app (mobile-first, installable PWA) on Vercel, backed by Supabase, so one person with Claude Code can build and run it without managing servers.

&#91;embedded content: System architecture · 1 app, 5 hosted services\]

All three user types use the same app; only Stripe calls back in (webhooks). Native iOS/Android apps are deferred until the PWA proves demand.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 15 (App Router), TypeScript, React Server Components | One codebase for web and mobile web; good SEO for public sale pages |
| UI | Tailwind CSS + shadcn/ui, Lucide icons | Fast to build, accessible components |
| PWA | next-pwa / Serwist service worker, web app manifest | Installable, offline door mode, web push |
| Database | Supabase Postgres 15 + PostGIS + pg\_trgm | Geo queries, full-text search, RLS |
| Auth | Supabase Auth: email magic link, Google, Apple; SMS OTP for seller mobile verification | Low-friction sign-up |
| File storage | Supabase Storage + image transformation (or Next/Image) | Photos resized to 1600 px max, EXIF stripped on upload |
| Payments | Stripe Checkout, Billing, Customer Portal, Stripe Tax | Subscriptions in AUD with GST |
| Maps | Google Maps JS API, Places Autocomplete (AU only), Distance Matrix | Familiar maps, accurate Australian addresses |
| Email | Resend + React Email templates | Simple transactional email |
| SMS | Twilio (AU sender ID) | Slot reminders, waitlist offers, OTP |
| Push | Web Push (VAPID) | Works on Android and iOS 16.4+ home-screen apps |
| Scheduled jobs | Vercel Cron hitting protected API routes every 5 minutes | Address reveal, alerts, reminders, no-show marking |
| Image generation | @vercel/og (Satori) for PNGs; @react-pdf/renderer for signs and flyers | Share kit |
| QR codes | `qrcode` npm package; scanner via `@zxing/browser` | Check-in |
| Analytics | PostHog (EU or US cloud), privacy-friendly config | Funnels, feature usage |
| Errors | Sentry | Monitoring |
| Testing | Vitest (unit), Playwright (end-to-end, mobile viewport) |  |

**Environments.** Local (Supabase CLI), preview (Vercel preview + Supabase branch), production. Secrets in Vercel env vars; never in the repo.

## Routes, screens and API

The app has about 30 screens across public, buyer, seller and admin areas. Mutations use Next.js server actions; the routes under `/api` exist for webhooks, cron and the offline door-mode sync.

**Public and buyer**

| Route | Screen |
| --- | --- |
| `/` | Home: "This weekend near me", map + list, search bar, sign-up prompt for guests |
| `/sales` | Browse with filters, map/list toggle |
| `/sales/[slug]` | Sale page (SEO-indexed; content gated by tier and time) |
| `/sales/[slug]/items/[id]` | Item detail |
| `/search?q=` | Search results (sales; items for paid members) |
| `/membership` | Plans, founding member offer, FAQ |
| `/how-it-works` | For buyers: booking, members' hour, etiquette |
| `/sell` | For sellers: landing page, "List your sale free" |
| `/guide/*` | Seller guide pages (MDX) |
| `/login`, `/signup` | Auth |
| `/me` | Account, tier, notification settings, keeping your bookings |
| `/me/weekend` | Saved sales, bookings, weekend planner |
| `/me/bookings/[id]` | Booking ticket: QR, code, slot, address, directions |
| `/me/searches` | Saved searches and keyword alerts |

**Seller**

| Route | Screen |
| --- | --- |
| `/seller/onboarding` | Questionnaire |
| `/seller` | Dashboard: my sales, stats, next steps checklist |
| `/seller/sales/new` and `/seller/sales/[id]/edit/[step]` | Listing wizard |
| `/seller/sales/[id]/catalogue` | Catalogue manager, camera quick-add, keep list |
| `/seller/sales/[id]/entry` | Slot settings, bookings by slot |
| `/seller/sales/[id]/share` | Share kit downloads |
| `/seller/sales/[id]/helpers` | Invite and manage helpers |
| `/seller/sales/[id]/today` | Sale-day mode: door mode, mark sold, post update |
| `/invite/[token]` | Helper accepts invite |

**Admin:** `/admin`, `/admin/review`, `/admin/care`, `/admin/users`, `/admin/sales`, `/admin/reports`, `/admin/partners`, `/admin/settings`.

**API routes**

| Method + path | Purpose |
| --- | --- |
| `POST /api/stripe/webhook` | Stripe events → `subscriptions` |
| `POST /api/stripe/checkout` | Create Checkout session |
| `POST /api/stripe/portal` | Create Customer Portal session |
| `GET /api/cron/reveal` | Every 5 min: notify on address reveal and catalogue windows |
| `GET /api/cron/alerts` | Every 5 min: match new sales/items to saved searches |
| `GET /api/cron/reminders` | Every 5 min: seller and slot reminders |
| `GET /api/cron/no-shows` | Every 15 min: mark missed bookings (no check-in by slot end), release waitlist |
| `GET /api/cron/digests` | Daily 7am AEST: free-tier digests, seller booking digests |
| `GET /api/door/[saleDayId]/manifest` | Door mode: bookings for offline cache (seller/helper only) |
| `POST /api/door/[saleDayId]/sync` | Door mode: upload queued check-ins and walk-in counts |
| `GET /api/share/[saleId]/[asset]` | Generate share-kit PNG/PDF |
| `GET /api/calendar/[saleId].ics` | Calendar file |

Cron routes require a `CRON_SECRET` header. All seller and admin actions check ownership or role on the server.

## Privacy, safety and Australian compliance

The platform holds sensitive information (bereavement, home addresses, empty homes), so privacy and safety are built in from day one. Get a short legal review of the terms, privacy policy and subscription flow before launch.

**Privacy**

- Follow the Australian Privacy Principles even if the business is small enough to be exempt: privacy policy, collection notices on the onboarding form, access and deletion on request.
- Bereavement details, card addresses and loved ones' names live only in `seller_profiles` and `care_tasks`, visible only to the owner and admins. Delete them 90 days after the last sale ends unless the seller asks to keep them.
- Strip EXIF (including GPS) from every uploaded photo. Warn sellers in the photo step not to photograph mail, documents, family photos or faces.
- "Delete my account" removes personal data and anonymises bookings.

**Safety**

- Exact address hidden until the reveal time; never on share graphics; never in search engine snippets (the public page renders only the suburb).
- Never describe a home as empty or unoccupied in templates.
- In-app messages by default; seller phone numbers shown only if the seller opts in, and only to booked buyers.
- Report button on every sale and item; admin can unpublish instantly.
- Safety tips in the seller guide: have at least two people present, keep cash in a bum bag, lock off rooms that aren't part of the sale.

**Consumer and marketing law**

- Subscription sign-up must clearly state price, billing period, auto-renewal and how to cancel (Australian Consumer Law). Cancelling must be as easy as signing up (Customer Portal, one click from `/me`).
- Marketing email and SMS need consent and a working unsubscribe (Spam Act 2003). Transactional messages (bookings, reminders) are separate from marketing.
- Prices shown GST-inclusive in AUD. Issue tax invoices through Stripe once registered for GST.

**Accessibility**

Meet WCAG 2.1 AA: colour contrast, keyboard navigation, labelled form fields, 44 px touch targets, alt text prompts on photos. Many sellers and buyers are older; default body text is 16 px or larger.

## Non-functional requirements

The app must feel fast on a phone with patchy 4G on a Saturday morning, and must never overbook a slot.

| Area | Requirement |
| --- | --- |
| Performance | Sale page Largest Contentful Paint under 2.5 s on a mid-range Android over 4G; Lighthouse mobile score 85+ |
| Images | Served as WebP/AVIF, responsive sizes, lazy loaded; uploads resized client-side to 2000 px before upload |
| Booking integrity | Zero overbooking under concurrent requests (tested with 50 parallel bookings on one 10-person slot) |
| Offline | Door mode works with no connection for a full sale day and syncs without duplicates |
| Availability | Rely on Vercel and Supabase SLAs; status page link in footer |
| Scale (year 1) | 500 sales, 20,000 users, 2,000 bookings on a peak Saturday |
| Time zones | All times stored UTC with the sale's IANA timezone; displayed in the sale's local time |
| Security | RLS on all tables, server-side tier checks, rate limits on auth, booking and search (Upstash or Supabase), CSRF-safe server actions, OWASP top 10 reviewed |
| SEO | Sale pages server-rendered with schema.org `Event` markup (no street address), sitemap of live sales |
| Browsers | Last 2 versions of Safari iOS, Chrome Android, Chrome, Safari, Edge, Firefox |
| Backups | Supabase daily backups + point-in-time recovery on the paid plan |
| Hosting plans | Vercel Pro (needed for 5-minute cron) and Supabase Pro at launch |

## Build milestones and acceptance criteria

Build in seven milestones of roughly 1–2 weeks each (about 10–12 weeks total). Each milestone ends with working, deployed software and passing tests; don't start the next until its acceptance criteria are met.

1. **Foundations.** Repo, Next.js + Tailwind + shadcn, Supabase project with migrations, auth (magic link + Google), profiles, roles, app shell with mobile nav, PWA manifest, Sentry, CI (lint, typecheck, Vitest, Playwright).
   - [ ] A user can sign up, sign in and out on mobile and desktop
   - [ ] Every migration runs from scratch in CI; RLS enabled on all tables
2. **Seller onboarding and listing wizard.** Questionnaire, seller modes, all listing fields, photo upload with EXIF stripping, drafts, submit for review, admin review queue, care task creation.
   - [ ] A seller can create, save, resume and submit a full listing on a phone
   - [ ] Choosing "loss of a loved one" + card creates a care task visible in `/admin/care`
   - [ ] Admin can approve, request changes or reject; seller is emailed
3. **Discovery.** Public sale pages with tier/time gating, fuzzed locations, map + list, filters, search, saved sales, add to calendar, OG tags.
   - [ ] Guests never receive the street address or unblurred photos in any HTML or API response
   - [ ] Address appears for signed-in users exactly at reveal time
4. **Catalogue and keep list.** Item CRUD, camera quick-add, bulk actions, keep list, helpers and invites, catalogue visibility windows.
   - [ ] Keep items never appear to anyone but the seller and helpers
   - [ ] Paid vs free catalogue windows are enforced server-side
5. **Memberships.** Stripe Checkout, webhooks, Customer Portal, trial, grace period, founding-member setting, paywall states across the app.
   - [ ] Tier changes in Stripe reflect in the app within 1 minute
   - [ ] Cancellation takes no more than 2 clicks from `/me`
6. **Entry queue.** Slot generation, `book_slot` function, members' hour, waitlist, buyer self-service changes (later slot, walk in, cancel), missed bookings, booking tickets with QR, "I'm here" check-in, roll call with early birds, door mode with offline sync, walk-in counter.
   - [ ] 50 concurrent bookings on a 10-person slot produce exactly 10 bookings
   - [ ] Door mode checks in 20 bookings offline and syncs with no duplicates
   - [ ] A buyer can check in, change to a later slot with room, switch to walk-in or cancel, and the door list updates within 10 seconds
   - [ ] Roll call offers early birds only when the slot has room, in slot order, and only members during members' hour
   - [ ] No buyer-facing copy contains "strike" or "penalty"
7. **Notifications, share kit and sale-day mode.** Email, SMS, web push, cron jobs, alerts and digests, share-kit PNG/PDFs, ready-made captions, sale-day updates, Getting paid card, seller stats, post-sale survey, seller guide pages.
   - [ ] Each notification in the Notifications table fires once, at the right time, in tests with a mocked clock
   - [ ] Share-kit assets never include the street address

**Design references for each milestone.** Screens are in `docs/brand/app-brand.html` (app) and `docs/brand/homepage-mock.html` (marketing site). Visual rules: `docs/brand/ephemera-kit.html` (locked). Read the matching screens before writing a milestone plan, and list them in `docs/plans/milestone-N.md`.

| Milestone | Screens and references |
| --- | --- |
| 2 follow-up | "Just the basics" listing (app brand 05). Waiting on the owner: minimum photos (DISCUSSION #6). |
| 3. Discovery | Homepage mock (hero, sale cards, How Saturday works, members, hauls). Sale page: pick a time (app brand 04). Buyer colour and type (app brand 01 to 03). |
| 5. Memberships | Homepage members section and "A member's week" tracker. |
| 6. Entry queue | Your entry, Checked in, Running late, Walk-in number (pending, DISCUSSION #9) (app brand 04). Sale day: the line, Roll call (app brand 05). Arriving rules (app brand 06). |
| 7. Notifications, share kit, sale-day mode | Share your sale and the six captions (app brand 05 and 07, `docs/brand/share-captions.md`). Getting paid card. Home after going live, with the gentle checklist (app brand 05). Seller colour and type (app brand 01 to 03). Website content: guides and family stories (app brand 08). |

**Launch checklist:** legal review done, privacy policy and terms live, 10+ sales lined up via concierge onboarding, founding-member period set, Playwright suite green on iPhone and Android viewports.

## Out of scope and later phases

These are deliberately left out of the MVP; design the schema so they can be added without rework.

| Phase | Feature |
| --- | --- |
| 2 | Garage, moving and street sales (lighter listing form, cheaper or free) |
| 2 | Multi-stop route optimiser across starred sales, using opening hours and travel time |
| 2 | Referral partner portal and tracking (funeral homes, aged care, solicitors, real estate agents) with partner codes |
| 2 | After-sale services marketplace: clearance, cleaning, skip bins, removalists, charity pickup (referral fees) |
| 2 | Optional paid boosts for sellers |
| 3 | Native iOS and Android apps (Expo / React Native) |
| 3 | Professional seller accounts (estate liquidators, clearance firms) with subscriptions |
| 3 | Item holds and online deposits; price history ("similar items sold for") |
| 3 | Reviews of sales and sellers; buyer reputation beyond strikes |
| 3 | Expansion to more cities |

## Instructions for Claude Code

Export this doc as Markdown, save it in the repo as `docs/SPEC.md`, and start Claude Code with the prompt below. Work one milestone at a time and review each before moving on.

```markdown
Read docs/SPEC.md in full. It is the product spec for an Australian estate sale marketplace MVP.

Working rules:
- Build milestone by milestone, in the order in "Build milestones and acceptance criteria". Stop after each milestone, summarise what was built, and list any spec questions before continuing.
- Before writing code for a milestone, write a short plan to docs/plans/milestone-N.md.
- Use the stack in "Tech stack and architecture" exactly. Ask before adding any other paid service.
- Put all schema changes in Supabase migrations. Enable RLS on every table and write policies in the same migration.
- Enforce tier, time-window and ownership rules on the server (RLS, SQL views/functions, server actions). Never rely on the client to hide data.
- Put configurable values (prices, windows, slot defaults, founding_until, launch city) in app_settings or env vars, not hard-coded.
- Mobile first: design and test every screen at 390 px wide first.
- Write Vitest tests for business rules (visibility windows, booking rules, strikes) and Playwright tests for each acceptance criterion.
- Use a fake clock in tests for anything time-based.
- Never commit secrets. Keep a .env.example up to date.
- Copy must follow the tone rules in "Seller onboarding and care".
- If the spec is ambiguous, choose the simplest option that protects seller safety and privacy, and note it in docs/DECISIONS.md.

Start with Milestone 1.
```

**Accounts to create before starting:** GitHub, Vercel, Supabase, Stripe (AU), Google Cloud (Maps, Places, Distance Matrix keys), Resend (with your domain), Twilio, Sentry, PostHog, and a domain name.

**Open questions to settle before Milestone 2:** product name and domain, launch city, founding-member end date, whether item prices are required, and who signs the condolence cards.
