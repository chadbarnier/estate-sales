-- No prices on individual items (decisions 82 and 101). Families set prices on the day; the
-- listing keeps its pricing style ("Nothing over $50", day discounts). The columns stay so the
-- views keep their shape; they're cleared and can't be set again.
update public.items set price_cents = null, make_offer = false where price_cents is not null or make_offer;
alter table public.items add constraint items_no_price check (price_cents is null and not make_offer);
