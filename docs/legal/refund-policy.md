# Refund and cancellation policy (draft)

**Status: draft for the owner, 7 Dec 2026. Not legal advice.** The spec's launch checklist already requires a short legal review of the terms, privacy policy and subscription flow. Show this to the lawyer then. Part 1 is the page members will read (it becomes `/refunds` and is linked from checkout, `/membership` and the terms). Part 2 explains the choices, the law behind them, and what still needs deciding.

Words in `[brackets]` are placeholders. Numbers in **bold** come from `app_settings` so they can change without a code release.

---

## Part 1: the policy (what members read)

### Refunds and cancelling your membership

We want membership to be easy to start and just as easy to stop. This page explains how cancelling and refunds work. Nothing here takes away your rights under the Australian Consumer Law.

**Who this applies to**

This policy covers paid memberships of [Product name], run by [legal name] [ABN, once registered]. Buying from an estate sale is a separate arrangement between you and the family running it: we don't take payment for anything sold at a sale, so we can't refund those purchases. Listing a sale is free, so sellers have nothing to refund.

**Free trial**

- Your membership starts with a **14-day** free trial. We ask for a card, but you won't be charged until the trial ends.
- We'll email you **3 days** before the trial ends, with the date and amount of your first payment.
- Cancel any time during the trial and you won't be charged at all.

**Founding members**

If you joined during our founding period, you have paid features for free until that period ends. You won't be charged automatically when it ends. You'll only pay if you choose a plan.

**Cancelling**

- Go to **Your account**, then **Manage membership**, then **Cancel membership**. That's it. You can also ask us by email or phone and we'll do it for you.
- When you cancel, you keep your paid features until the end of the period you've already paid for. You won't be charged again.
- Entry times you've already booked stay booked, even after your membership ends.

**Refunds if you change your mind**

- **Annual plan**: if you change your mind within **14 days** of being charged (your first annual payment or a yearly renewal), ask us and we'll refund that payment in full. No questions asked.
- **Monthly plan**: we don't refund part-months. When you cancel, you keep access until the end of the month you've paid for.
- After the 14 days, annual payments aren't refunded if you simply change your mind, but you keep access until the end of your year.

**Changing plan**

- **Monthly to yearly**: you can switch any time in **Manage membership**. We take off the unused part of your current month and you pay the rest of the yearly price that day. Your year starts from the day you switch. The 14-day refund below applies to that payment.
- **Yearly to monthly**: you can't switch part-way through a year. Turn off renewal in **Manage membership** and join monthly when your year ends, or, within 14 days of a yearly payment, ask for it to be refunded.

**Reminders before renewals**

- **Annual plan**: we'll email you **14 days** before your membership renews, with the date and the amount.
- **Price changes**: if our prices change, we'll email you at least **30 days** before the new price applies to you. The new price starts from your next renewal after that, and you can cancel before then.

**When something goes wrong on our side**

Under the Australian Consumer Law, our service must be provided with due care and skill, be fit for its purpose and match its description. If it doesn't:

- **Charged by mistake** (for example twice, or after you cancelled): we'll refund the wrong charge in full.
- **A major problem** (the service doesn't work, or isn't what we said it was, in a way you wouldn't have accepted had you known): you can cancel and get a refund for the unused part of your membership, or compensation for the drop in its value.
- **A smaller problem**: we'll fix it within a reasonable time. If we can't or don't, you can cancel and get a refund for the unused part.

You may also be entitled to compensation for other reasonably foreseeable loss caused by a failure.

**If a member has died, or times are hard**

If you're looking after the affairs of a member who has died, contact us and we'll cancel their membership and refund the unused part of any annual payment. We don't need paperwork for this. If you're facing hardship, talk to us. We'll look at refunds case by case.

**Promotional free months**

Free months from a promotional code have no cash value and can't be refunded or exchanged. If you're refunded, it's for the amount you actually paid.

**How to ask for a refund**

- Email [support email] or call [support phone], [hours]. Tell us the email address on your account.
- We'll reply within **2 business days**.
- Approved refunds go back to the card you paid with. Banks usually take **5 to 10 business days** to show them.

**If you're not happy with our answer**

Please tell us first so we can try to put it right. You can also contact your state or territory consumer protection agency (for example NSW Fair Trading) or the ACCC.

[Prices: while we're not registered for GST, prices are shown without GST. Once registered, prices will be shown including GST and receipts will be tax invoices.]

_Last updated: [date]_

---

## Part 2: notes for the owner (not published)

### The law this is built on

- **Australian Consumer Law (ACL)**, Schedule 2 of the _Competition and Consumer Act 2010_ (Cth). Consumer guarantees for services (s 60–62): due care and skill, fit for any stated purpose, supplied within a reasonable time. They **can't be excluded**, and a "no refunds" policy that suggests otherwise is misleading and illegal. Remedies for a major failure include ending the contract with a refund for the unused part, or compensation for the drop in value (s 267); for a minor failure the supplier may fix it first.
- **Misleading conduct** (ACL s 18, s 29): the policy must not suggest that people have fewer rights than they do. That's why it says "nothing here takes away your rights" and describes the guarantees.
- **Unfair contract terms** (ACL Part 2-3, with penalties since November 2023): a term letting us change the price without notice or a way out could be unfair. Hence the 30-day notice and the right to cancel before a new price applies.
- **Subscriptions**: the ACCC treats unclear auto-renewal and hard-to-cancel subscriptions ("subscription traps") as a priority, and the Government has proposed further rules on unfair trading practices. The spec already requires sign-up to state the price, billing period, auto-renewal and how to cancel, and cancelling to be as easy as signing up (2 clicks from `/me`). The trial-ending and renewal reminders go beyond today's minimum so we're on the right side of what's coming.
- **Cooling-off periods** under the ACL apply to door-to-door and phone sales ("unsolicited consumer agreements"), not to online sign-ups, so there's no legal cooling-off here. The 14-day annual refund is our own choice, offered as goodwill.
- **GST**: you must register once GST turnover reaches **A$75,000 a year**; you can register earlier if you choose. Registration needs an **ABN**. Until registered, don't show "incl. GST" or issue tax invoices: charge A$8 and A$79 and send ordinary receipts. The spec says prices are "GST inclusive", which is only possible once registered (see decision below).

### Choices made in this draft (change any of them)

| Choice                                                                              | Why                                                                                                                                       |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 14-day free trial, card required, reminder 3 days before it ends                    | Spec. The reminder avoids surprise charges, the main complaint about trials.                                                              |
| Monthly: no refunds for part-months                                                 | Standard, simple, and the amount is small. Cancelling stops the next charge straight away.                                                |
| Annual: full refund within 14 days of each charge, including renewals               | Renewals are the charge people most often forget. A 14-day window, plus a reminder 14 days before, removes most disputes and chargebacks. |
| No partial refunds of annual plans after 14 days (change of mind)                   | Simple and common. The ACL still requires refunds where we're at fault.                                                                   |
| Refund the unused part of an annual plan when a member dies                         | Fits the product's bereavement care. Costs very little.                                                                                   |
| Hardship case by case                                                               | Gives support staff room to be kind without promising a rule.                                                                             |
| 30 days' notice of price changes, applying at the next renewal                      | Avoids unfair contract terms problems.                                                                                                    |
| Sale purchases are excluded                                                         | We never take payment for items, so we can't refund them. This must also be clear in the terms.                                           |
| Promo free months have no cash value                                                | Standard.                                                                                                                                 |
| Monthly → yearly only, with Stripe's automatic credit; no yearly → monthly mid-year | Owner (7 Dec). No hand-worked part refunds. Common practice, and the 14-day window covers people who picked yearly by mistake.            |

### Still to decide

1. **Legal name, ABN and support contacts** for the placeholders.
2. **Price once registered for GST**: keep A$8 and A$79 (GST then comes out of revenue: about 73 cents a month) or raise to cover it. Recommendation: keep the prices; changing them later needs the 30-day notice above.
3. **Whether to refund part of an annual plan after 14 days** as standard (pro rata). This draft says no, apart from faults, deaths and hardship.
4. **Lawyer review** before launch (spec launch checklist).

### How this shows up in the app (M5)

- `/refunds` page with Part 1, linked from checkout, `/membership`, the terms and the "manage membership" page.
- Settings in `app_settings`: `trial_days` (14), `trial_reminder_days` (3), `annual_refund_window_days` (14), `renewal_reminder_days` (14), `price_change_notice_days` (30), `gst_registered` (false).
- While `gst_registered` is false, prices show as "A$8 a month" with no GST wording, and emails send receipts, not tax invoices. Turning it on shows "incl. GST" and switches to tax invoices (Stripe Tax).
- Emails: trial ending (3 days before), annual renewal (14 days before), payment failed, cancelled (confirming the end date), refund issued.
- Admin: a "refund" action on a member's billing record (through the provider, so it works in the fake provider now and Stripe later), with a reason picked from the list above.
