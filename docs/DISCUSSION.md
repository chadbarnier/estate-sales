# Things to discuss and remember

This is a parking lot for product and business ideas that need a proper conversation before they go into `docs/SPEC.md`. Brand, design and web work goes in `docs/brand/`. Settled decisions go in `docs/DECISIONS.md`.

Each item has a status:

- **Open**: needs discussion.
- **Proposal**: has a recommendation waiting for a yes or no.
- **Later**: an idea for a later phase. Keep it in mind.

Numbers marked _assumption_ are placeholders, not research. Replace them with real data as it comes in.

---

## 1. Membership price and projections (Open)

**Where we are.** The spec sets A$8 a month or A$79 a year, GST included, with a 14-day free trial. Every new account is free until `founding_until`. We picked these numbers early and haven't really tested them.

### What one member is worth

|                                                                                     | Monthly          | Annual           |
| ----------------------------------------------------------------------------------- | ---------------- | ---------------- |
| Price (GST incl.)                                                                   | A$8.00           | A$79.00          |
| Less GST (1/11)                                                                     | A$7.27           | A$71.82          |
| Less card fees (_assumption_: about 1.7% + A$0.30; check Stripe's current AU rates) | about A$6.83     | about A$70.18    |
| Net per month                                                                       | **about A$6.83** | **about A$5.85** |

If 60% of members pay monthly and 40% pay annually (_assumption_), a paying member is worth **about A$6.44 a month** before churn.

### Three scenarios, 12 months after founding pricing ends

Everything in this table is an _assumption_, there to show how the model works.

|                         | Low            | Middle         | High            |
| ----------------------- | -------------- | -------------- | --------------- |
| Free accounts in Sydney | 5,000          | 15,000         | 40,000          |
| Share who pay           | 3%             | 5%             | 8%              |
| Paying members          | 150            | 750            | 3,200           |
| Net revenue a month     | about A$970    | about A$4,800  | about A$20,600  |
| Net revenue a year      | about A$11,600 | about A$58,000 | about A$247,000 |

**Running costs** (_assumption_, to check against real quotes): hosting and database A$50 to A$150 a month, then SMS, maps and email growing with use. That's roughly A$200 to A$600 a month in the middle case. On these numbers, about 50 to 100 paying members covers running costs. It doesn't cover anyone's time.

**What moves the result most**

1. **Supply.** Sales listed each weekend. With no sales, nobody pays.
2. **Conversion.** The share of free users who pay. This is the big unknown.
3. **Churn.** People who pay for one busy month and then cancel. Annual plans help here.
4. **The founding period.** Revenue is delayed until it ends.

### Options to discuss

- Keep A$8 / A$79 for launch, and review at 3 and 6 months after founding pricing ends.
- A **founding member offer** when the free period ends, for example the first year at a lower annual price. This turns goodwill into annual members.
- A **weekend pass**: one weekend of member access for a small one-off price, for people who only hunt now and then.
- Other income already in the spec or the later phases: referral fees from after-sale services, paid boosts for sellers, and subscriptions for professional sellers. Also managed sales (item 2).
- **To research:** how overseas estate sale sites make money. Many seem to charge sellers or estate companies rather than buyers; check this before relying on it.

### Plan

1. During the founding period, measure sign-ups, bookings, members' hour use, and how many people come back for a second weekend.
2. About 6 weeks before `founding_until`, survey founding members about price, using a simple willingness-to-pay survey.
3. Set the launch price and the founding offer. Prices already live in `app_settings` and Stripe, so changing them doesn't need code.
4. Build a small projection sheet (a spreadsheet) from the real numbers and review it monthly.

**Decisions needed:** keep A$8 / A$79? A founding offer, yes or no? A weekend pass, yes or no?

---

## 2. Managed sales: "we run it for you" (Later)

**The idea.** The family doesn't have to attend. They give access to the house, and someone turns up to run the sale. That person brings a till or card reader, manages the line, takes payment, and closes up.

**What it would involve**

- **Access:** a lockbox or key handover, and a record of who held the keys and when.
- **Staff:** police checks, public liability insurance, and training in our tone (calm, respectful, someone's home).
- **Money:** card reader and cash handling, then paying the family out, with a clear statement after the sale.
- **Pricing items before the sale, and clearing leftovers after it.**
- **The app:** the host uses the same sale-day screens as a seller. The spec already has helpers, so a "hired host" could be a helper with extra permissions.

**Business model to discuss:** a commission on takings or a flat fee. Estate sale companies often charge a commission; check Australian rates before choosing. Also: our own staff, or a network of vetted local operators?

**Recommendation.** Don't build it in the MVP. Keep the helper role flexible enough that a hired host fits later. Test demand by asking sellers in the post-sale survey: "Would you have paid someone to run the day for you?"

---

## 3. Sale-day line management for sellers (Decided)

Decided on 8 December 2026: DECISIONS #85. Buyers check themselves in and change their own times. The family runs a **roll call** every 15 minutes, and early birds fill any spaces. Now in `docs/SPEC.md` (Entry queue, "Arrival and roll call") and Milestone 6.

**Still open**

- **Checking in from home.** Someone could tap "I'm here" before they arrive. Roll call catches this: the family taps "not there" and it becomes a missed booking. Should we also check location (for example within 500 m of the address)? That adds a permission prompt. My suggestion: not in the MVP; watch for it.
- **First name and last initial on the door list.** Assumed fine; included in the spec.

---

## 4. Getting paid on the day (Decided)

Decided on 8 December 2026: DECISIONS #87. The Getting paid card is in sale-day mode (Milestone 7). The seller guide should include the payment safety tips: check the money has arrived; PayID never needs an "upgrade" fee; keep cash with one person.

---

## 5. Late arrivals and missed slots (Decided)

Decided on 8 December 2026: DECISIONS #85 and #86. Buyers handle it themselves: a later slot with room, join the walk-ins, or "I can't make it". Doing any of these before their slot ends never counts against them. No-shows without a word become "missed bookings"; three in 90 days pause booking for 30 days, worded positively as "Keeping your booking". There's no "same time an hour later" rule; buyers pick any later slot with room.

**Still open**

- The spec used to say cancelling less than 2 hours before counted against you. Now any change before the slot ends is fine. If last-minute cancelling becomes a problem, we can bring back a cut-off.
- Are 3 missed bookings in 90 days and a 30-day pause the right numbers? They're in `app_settings`, so they're easy to change.

---

## 6. Quick listing: "just the basics" (Proposal)

**The idea.** Some sellers won't want the full listing wizard. Let them post with the minimum, about 2 to 5 photos and a short description, and help them add more over time.

**The spec today.** Wizard step 5 requires at least 5 photos to publish.

**Proposed**

- A **"Just the basics"** path asks for dates and hours, address, 2 or more photos, and a short description. Entry settings use the defaults (15-minute slots, 10 people, members' hour, walk-ins later). It still goes through admin review.
- After it's live, a **gentle checklist** suggests what helps buyers: more photos, a few highlight items, parking and payment details. No scores, percentages, or made-up statistics. In bereavement mode, the checklist waits until the seller opens it.
- The full wizard stays the default suggestion. The quick path is a clear second button.

**Decisions needed:** minimum photos, 2 or 3? This needs a spec update to wizard step 5 and the publish rules.

---

## 7. Posting the sale elsewhere (Decided)

**The need.** Families will still post on Facebook, Marketplace, community groups and group chats. Make it easy, and make every post point back to the listing.

**Already in the spec:** the share kit (graphics and printable signs) and share buttons.

**Decided (DECISIONS #88):** the six captions are approved; see `docs/brand/share-captions.md`. Originally proposed: **ready-made captions** with a copy button, for each kind of place:

- a community group;
- their own Facebook or Instagram;
- Marketplace;
- a message to friends and neighbours;
- a gentle version for bereavement mode.

Each caption fills in the dates, suburb, highlights, walk-in time and link. It **never includes the street address**: "The address is in the listing." Drafts are in the app brand page.

**To check:** some Facebook groups ban links or commercial posts, so offer a caption without a link plus the graphic with a QR code.

---

## 8. Website content: blog, stories and guides (Open)

The marketing site will carry:

- **articles** ("How to run an estate sale", "What to bring on Saturday");
- **stories** (testimonials and case studies from families and buyers);
- **hauls and creator features.**

**To discuss**

- Who writes, and how often.
- Getting **consent** for every family story. Never name a person who has died unless the family asks us to.
- SEO goals: guides on estate sales in Sydney, suburb pages.
- Whether articles live in the app's codebase (MDX) or a headless CMS. A CMS is a possible paid service, so ask first.

Page designs are in the app brand page, "Website content".

---

## 9. Still waiting on a decision (carried over)

- **Take a number in the app for walk-ins.** It's on the homepage mock and the app brand page (Walk-in number, marked pending). "Join the walk-ins" in Running late works either way. Not in the spec yet. Yes or no?
- **"Talk to a person" in bereavement mode.** The spec says a button on every seller screen. Proposed: chat by default, with "Ask us to call you" as an option. Yes or no?
- **Membership pricing on the website.** We read "no prices on the website" as item prices, so membership plans stay on the homepage (DECISIONS #82). Confirm.

## Things to remember

- "Loud for the hunt, quiet for the family" is internal only. Never put it in customer copy.
- No item prices on listings or the site. Prices appear only in hauls, social and quotes (DECISIONS #82).
- Never show the deli ticket maker's name or logo.
- Never put the street address on anything shared.
