-- Owner (7 Dec 2026): free accounts can save 3 upcoming sales, not 10 (decision 63).
-- People already over the limit keep what they saved; they just can't add more until they're under it.
update public.app_settings set value = '3'::jsonb where key = 'saved_sales_free_limit';
