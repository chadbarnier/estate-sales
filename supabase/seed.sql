-- Default configuration. Values the spec says must be configurable live here, not in code.
-- Prices are for display only; Stripe is the source of truth (Milestone 5).
insert into public.app_settings (key, value) values
  ('founding_until',            'null'::jsonb),           -- ISO date; set to launch date + founding_period_months at launch
  ('founding_period_months',    '6'::jsonb),              -- decided Dec 2026
  ('launch_city',               '"sydney"'::jsonb),       -- decided Dec 2026
  ('launch_timezone',           '"Australia/Sydney"'::jsonb),
  ('launch_bbox',               '[150.50, -34.20, 151.40, -33.40]'::jsonb), -- Greater Sydney [west, south, east, north]
  ('concierge_enabled',         'true'::jsonb),           -- offer set-up calls (spec: first 50 sales)
  ('thank_you_budget_cents',    '4000'::jsonb),
  ('support_contact',           '{"phone": null, "email": null, "hours": "Mon–Fri 9am–5pm"}'::jsonb),
  ('price_monthly_cents',       '800'::jsonb),
  ('price_annual_cents',        '7900'::jsonb),
  ('trial_days',                '14'::jsonb),
  ('first_hour_default_minutes','60'::jsonb),
  ('address_reveal_default_hours','48'::jsonb),
  ('catalogue_public_hours',    '48'::jsonb),
  ('paid_catalogue_max_days',   '7'::jsonb),
  ('saved_sales_free_limit',    '3'::jsonb),              -- M3/M5: free members' saved sales (paid: unlimited); decision 63
  ('public_page_days_after_end','30'::jsonb),             -- M3: finished sale pages stay up this long (no address)
  ('catalogue_max_items',       '500'::jsonb),            -- M4: items (standout + keep) per sale
  ('helper_invite_days',        '14'::jsonb),             -- M4: helper invites expire after this many days
  ('helpers_max',               '10'::jsonb),             -- M4: helpers per sale
  ('min_listing_photos',        '5'::jsonb),              -- M4: photos needed to submit a sale
  ('min_listing_rooms',         '2'::jsonb),              -- M4: ...spread over at least this many rooms
  ('payment_grace_days',        '7'::jsonb),              -- M5: paid access kept after a failed payment
  ('trial_reminder_days',       '3'::jsonb),              -- M5: refund policy reminders and windows
  ('annual_refund_window_days', '14'::jsonb),
  ('renewal_reminder_days',     '14'::jsonb),
  ('price_change_notice_days',  '30'::jsonb),
  ('gst_registered',            'false'::jsonb),          -- M5: decision 61
  ('slot_defaults',             '{"slot_minutes":15,"slot_capacity":10,"max_party":2}'::jsonb),
  ('flags',                     '{}'::jsonb)
on conflict (key) do nothing;
