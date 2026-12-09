-- Milestone 7: every notification in the spec's table fires once, at the right time (fixed clock).
-- Plus preferences, quiet hours, no SMS (137), saved-only buyers (139), sale-day updates, Getting
-- paid privacy, share counts, the survey and RLS for every new table.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('70000000-0000-0000-0000-000000005e11', 'seller70@test.local'),
  ('70000000-0000-0000-0000-000000005e12', 'seller70b@test.local'),
  ('70000000-0000-0000-0000-0000000000a1', 'helper70@test.local'),
  ('70000000-0000-0000-0000-000000000b01', 'paid70@test.local'),
  ('70000000-0000-0000-0000-000000000f01', 'free70@test.local'),
  ('70000000-0000-0000-0000-000000000c01', 'saver70@test.local'),
  ('70000000-0000-0000-0000-000000000d01', 'late70@test.local'),
  ('70000000-0000-0000-0000-000000000e01', 'trial70@test.local'),
  ('70000000-0000-0000-0000-000000000e02', 'annual70@test.local'),
  ('70000000-0000-0000-0000-000000000ff1', 'stranger70@test.local');
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';
update public.app_settings set value = '"UTC"'::jsonb where key = 'launch_timezone';
insert into public.seller_profiles (user_id, sale_reason) values ('70000000-0000-0000-0000-000000005e12', 'loss')
on conflict (user_id) do update set sale_reason = 'loss';

create function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'service_role')::text, true);
$$;
create function pg_temp.claims(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- Day 1 opens at base (9am UTC, ten days out). Sales here run on UTC so the arithmetic reads plainly.
create function pg_temp.base() returns timestamptz language sql as $$
  select date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' + interval '10 days 9 hours';
$$;
create function pg_temp.n(p_type text, p_sale uuid default null, p_user uuid default null) returns int language sql as $$
  select count(*)::int from public.notifications
  where type = p_type and (p_sale is null or payload ->> 'sale_id' = p_sale::text) and (p_user is null or user_id = p_user);
$$;

create function pg_temp.reminders(p_hours int) returns int language sql as $$
  select count(*)::int from public.notifications where type = 'sale_reminder'
    and payload ->> 'sale_id' = '70000000-0000-0000-0000-000000000001' and (payload ->> 'hours')::int = p_hours;
$$;

-- Members: paid (b01, d01), on trial (e01), annual (e02). Free: f01, c01.
insert into public.subscriptions (user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan,
  current_period_end, trial_end, last_event_at) values
  ('70000000-0000-0000-0000-000000000b01', 'fake', 'c70b', 's70b', 'active', 'monthly', now() + interval '60 days', null, now()),
  ('70000000-0000-0000-0000-000000000d01', 'fake', 'c70d', 's70d', 'active', 'monthly', now() + interval '60 days', null, now()),
  ('70000000-0000-0000-0000-000000000e01', 'fake', 'c70e', 's70e', 'trialing', 'monthly', pg_temp.base(), pg_temp.base(), now()),
  ('70000000-0000-0000-0000-000000000e02', 'fake', 'c70f', 's70f', 'active', 'annual', pg_temp.base() + interval '30 days', null, now());

do $$
declare
  sd uuid;
begin
  -- A: the main sale. B: a later-published sale for alerts (bereaved family). C: changed then cancelled.
  insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
    published_at, display_name, street, suburb, state, postcode, location, payment_methods, pricing_style, access_flags,
    address_reveal_hours, first_hour_minutes, timezone)
  values
    ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000005e11', 'Seventy test sale', 'estate',
     'x', '{}', '{other}', 'scheduled', 'seventy-70', now() - interval '1 day', 'The Test family', '1 Possum Lane',
     'Marrickville', 'NSW', '2204', 'SRID=4326;POINT(151.15 -33.91)', '{cash}', 'priced', '{}', 48, 60, 'UTC'),
    ('70000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000005e12', 'Teak sideboard and Makita tools', 'estate',
     'x', '{}', '{other}', 'scheduled', 'teak-70', now() + interval '1 hour', 'The B family', '2 Possum Lane',
     'Marrickville', 'NSW', '2204', 'SRID=4326;POINT(151.151 -33.911)', '{cash}', 'priced', '{}', 48, 60, 'UTC'),
    ('70000000-0000-0000-0000-000000000003', '70000000-0000-0000-0000-000000005e11', 'Changing sale', 'estate',
     'x', '{}', '{other}', 'scheduled', 'changing-70', now() - interval '1 day', 'The Test family', '3 Possum Lane',
     'Marrickville', 'NSW', '2204', 'SRID=4326;POINT(151.15 -33.91)', '{cash}', 'priced', '{}', 48, 60, 'UTC');

  insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, slot_minutes, slot_capacity,
    max_party, booked_entry_until, walk_ins)
  values ('70000000-0000-0000-0000-000000000001', (pg_temp.base() at time zone 'UTC')::date, pg_temp.base(),
    pg_temp.base() + interval '5 hours', true, 15, 4, 2, pg_temp.base() + interval '2 hours', true)
  returning id into sd;
  perform public.generate_slots(sd);
  update public.slots set members_only = false where sale_id = '70000000-0000-0000-0000-000000000001';

  insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, walk_ins)
  values ('70000000-0000-0000-0000-000000000002', (pg_temp.base() at time zone 'UTC')::date, pg_temp.base(),
    pg_temp.base() + interval '5 hours', false, true),
    ('70000000-0000-0000-0000-000000000003', (pg_temp.base() at time zone 'UTC')::date + 2, pg_temp.base() + interval '2 days',
    pg_temp.base() + interval '2 days 5 hours', false, true);

  insert into public.sale_helpers (sale_id, invited_email, user_id, status)
  values ('70000000-0000-0000-0000-000000000001', 'helper70@test.local', '70000000-0000-0000-0000-0000000000a1', 'active');

  -- Saved: paid b01, free f01 and c01 (c01 also saved C). d01 saved after the paid reveal time.
  insert into public.saved_sales (user_id, sale_id, created_at) values
    ('70000000-0000-0000-0000-000000000b01', '70000000-0000-0000-0000-000000000001', now()),
    ('70000000-0000-0000-0000-000000000f01', '70000000-0000-0000-0000-000000000001', now()),
    ('70000000-0000-0000-0000-000000000c01', '70000000-0000-0000-0000-000000000001', now()),
    ('70000000-0000-0000-0000-000000000c01', '70000000-0000-0000-0000-000000000003', now()),
    ('70000000-0000-0000-0000-000000000d01', '70000000-0000-0000-0000-000000000001', pg_temp.base() - interval '47 hours');

  -- Booked: free f01 at 9:00 (made 3 h before the booking summary three days out), paid b01 at 9:15.
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status, created_at)
  select '70000000-0000-0000-0000-000000000001', s.id, '70000000-0000-0000-0000-000000000f01', 1, 'SVF2', 'booked',
    ((pg_temp.base() at time zone 'UTC')::date - 3 + time '15:00') at time zone 'UTC'
  from public.slots s where s.sale_id = '70000000-0000-0000-0000-000000000001' and s.starts_at = pg_temp.base();
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status, created_at)
  select '70000000-0000-0000-0000-000000000001', s.id, '70000000-0000-0000-0000-000000000b01', 2, 'SVB3', 'booked',
    ((pg_temp.base() at time zone 'UTC')::date - 4 + time '12:00') at time zone 'UTC'
  from public.slots s where s.sale_id = '70000000-0000-0000-0000-000000000001' and s.starts_at = pg_temp.base() + interval '15 minutes';

  -- Only the paid member b01 has app notifications.
  insert into public.push_subscriptions (user_id, endpoint, keys)
  values ('70000000-0000-0000-0000-000000000b01', 'https://push.example.test/70b', '{"p256dh": "k", "auth": "a"}');
end $$;

-- ===== The pipeline: dedupe, no SMS, marketing only by opt-in, never to bereaved families =====
do $$
declare
  c uuid := '70000000-0000-0000-0000-000000000c01';
begin
  assert public.queue_notification(c, 'test_once', '{}', array['email'], 'test_once:70') = 1, 'first queues';
  assert public.queue_notification(c, 'test_once', '{}', array['email'], 'test_once:70') = 0, 'repeat does nothing';
  assert pg_temp.n('test_once') = 1, 'one row';

  perform public.queue_notification(c, 'test_sms', '{}', array['sms', 'in_app'], null);
  assert (select count(*) from public.notifications where type = 'test_sms' and channel = 'sms') = 0, 'no SMS (137)';
  assert pg_temp.n('test_sms') = 1, 'in-app still goes';

  assert public.queue_notification(c, 'marketing_news', '{}', array['email'], null) = 0, 'marketing needs opt-in';
  insert into public.notification_prefs (user_id, marketing) values (c, true);
  assert public.queue_notification(c, 'marketing_news', '{}', array['email'], null) = 1, 'opted in';
  insert into public.notification_prefs (user_id, marketing) values ('70000000-0000-0000-0000-000000005e12', true);
  assert public.queue_notification('70000000-0000-0000-0000-000000005e12', 'marketing_news', '{}', array['email'], null) = 0,
    'no marketing in bereavement mode, even opted in';
  raise notice 'ok - one pipeline: dedupe, no SMS, marketing by opt-in and never to bereaved families';
end $$;

-- ===== Listing approved / needs changes (seller; email and push; on admin action) =====
do $$ begin
  insert into public.sale_reviews (sale_id, admin_id, action, message, checklist)
  values ('70000000-0000-0000-0000-000000000001', null, 'approve', null, '{}');
  assert pg_temp.n('listing_reviewed', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000005e11') = 3,
    'seller told by email, push and in-app';
  assert (select array_agg(channel order by channel) from public.notifications
          where type = 'listing_reviewed' and payload ->> 'sale_id' = '70000000-0000-0000-0000-000000000001')
    = array['email', 'in_app', 'push'], 'channels';
  raise notice 'ok - listing reviewed: the seller is told once, on admin action';
end $$;

-- ===== Address revealed (saved or booked; at each buyer's own reveal time, 81) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
begin
  perform public.queue_reveals(pg_temp.base() - interval '48 hours 1 minute');
  assert pg_temp.n('address_revealed', a) = 0, 'nothing before the paid reveal time';
  perform public.queue_reveals(pg_temp.base() - interval '48 hours');
  assert pg_temp.n('address_revealed', a, '70000000-0000-0000-0000-000000000b01') = 3, 'paid member told at 48 h (push, email, in-app)';
  assert pg_temp.n('address_revealed', a) = 3, 'free members wait; someone who saved after the reveal isn''t told';
  perform public.queue_reveals(pg_temp.base() - interval '48 hours');
  perform public.queue_reveals(pg_temp.base() - interval '47 hours');
  assert pg_temp.n('address_revealed', a) = 3, 'still once';
  perform public.queue_reveals(pg_temp.base() - interval '2 hours 1 minute');
  assert pg_temp.n('address_revealed', a) = 3, 'free members not before their reveal time';
  perform public.queue_reveals(pg_temp.base() - interval '2 hours');
  assert pg_temp.n('address_revealed', a, '70000000-0000-0000-0000-000000000f01') = 3, 'free booker told at 2 h';
  assert pg_temp.n('address_revealed', a, '70000000-0000-0000-0000-000000000c01') = 3, 'free saver told at 2 h';
  assert pg_temp.n('address_revealed', a, '70000000-0000-0000-0000-000000000d01') = 0, 'late saver never';
  perform public.queue_reveals(pg_temp.base() + interval '1 hour');
  assert pg_temp.n('address_revealed', a) = 9, 'once each';
  assert not exists (select 1 from public.notifications where type = 'address_revealed' and payload::text ilike '%Possum%'),
    'no street in the message';
  raise notice 'ok - address revealed: once, at each buyer''s reveal time';
end $$;

-- ===== Sale reminder with the door mode link (seller and helpers; 24 h and 2 h) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
begin
  perform public.queue_reminders(pg_temp.base() - interval '24 hours 1 minute');
  assert pg_temp.reminders(24) = 0, 'not before 24 h';
  perform public.queue_reminders(pg_temp.base() - interval '24 hours');
  assert pg_temp.reminders(24) = 4, 'owner and helper, email and in-app (no SMS)';
  assert (select bool_and(payload ? 'sale_day_id') from public.notifications
          where type = 'sale_reminder' and payload ->> 'sale_id' = a::text), 'with the door day';
  perform public.queue_reminders(pg_temp.base() - interval '3 hours');
  assert pg_temp.reminders(24) = 4, 'still once';
  assert pg_temp.reminders(2) = 0, 'the 2 h one not yet';
  raise notice 'ok - seller reminders: the 24 h one, once';
end $$;

-- ===== Slot reminder (buyer; 2 h before their time; push, else email) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
begin
  perform public.queue_reminders(pg_temp.base() - interval '2 hours 1 minute');
  assert pg_temp.n('slot_reminder', a) = 0, 'not before 2 h';
  assert pg_temp.reminders(2) = 0, 'nor the family''s 2 h reminder';
  perform public.queue_reminders(pg_temp.base() - interval '2 hours');
  assert (select array_agg(channel order by channel) from public.notifications
          where type = 'slot_reminder' and user_id = '70000000-0000-0000-0000-000000000f01') = array['email', 'in_app'],
    'no push: email and in-app';
  perform public.queue_reminders(pg_temp.base() - interval '1 hour 45 minutes');
  assert (select array_agg(channel order by channel) from public.notifications
          where type = 'slot_reminder' and user_id = '70000000-0000-0000-0000-000000000b01') = array['in_app', 'push'],
    'push: push and in-app, for the 9:15 time';
  perform public.queue_reminders(pg_temp.base() - interval '1 hour');
  assert pg_temp.n('slot_reminder', a) = 4, 'once each';
  -- The family's 2 h reminder came with the same runs.
  assert pg_temp.reminders(2) = 4, 'family''s 2 h reminder at 2 h';
  perform public.queue_reminders(pg_temp.base() + interval '1 minute');
  assert pg_temp.reminders(2) = 4 and pg_temp.reminders(24) = 4, 'each once; nothing once open';
  raise notice 'ok - slot reminders and the family''s 2 h reminder: once each, on time';
end $$;

-- ===== New booking summary (seller; 6pm daily until the sale; only with new bookings, 142) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
  six timestamptz := ((pg_temp.base() at time zone 'UTC')::date - 3 + time '18:00') at time zone 'UTC';
begin
  perform public.queue_booking_digests(six - interval '1 minute');
  assert pg_temp.n('booking_digest', a) = 0, 'not before 6pm';
  perform public.queue_booking_digests(six);
  assert pg_temp.n('booking_digest', a, '70000000-0000-0000-0000-000000005e11') = 1, 'one email to the family';
  assert (select (payload ->> 'new_bookings')::int from public.notifications where type = 'booking_digest'
          and payload ->> 'sale_id' = a::text) = 1, 'counts the day''s one new booking';
  perform public.queue_booking_digests(six + interval '30 minutes');
  perform public.queue_booking_digests(six + interval '61 minutes');
  assert pg_temp.n('booking_digest', a) = 1, 'still once';
  perform public.queue_booking_digests(six + interval '1 day');
  assert pg_temp.n('booking_digest', a) = 1, 'nothing on a day with no new bookings';
  raise notice 'ok - booking summary: 6pm, once, only with something new';
end $$;

-- ===== Post-sale survey (seller; the day after the last sale day) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
  due timestamptz := ((pg_temp.base() at time zone 'UTC')::date + 1 + time '09:00') at time zone 'UTC';
begin
  -- Sale B ends the same day, and its family has already answered: they aren't asked.
  insert into public.sale_surveys (sale_id, rating) values ('70000000-0000-0000-0000-000000000002', 5);
  perform public.queue_surveys(due - interval '1 minute');
  assert pg_temp.n('sale_survey', a) = 0, 'not before 9am the day after';
  perform public.queue_surveys(due);
  assert pg_temp.n('sale_survey', a, '70000000-0000-0000-0000-000000005e11') = 2, 'email and in-app';
  perform public.queue_surveys(due + interval '1 day');
  assert pg_temp.n('sale_survey', a) = 2, 'once';
  assert pg_temp.n('sale_survey', '70000000-0000-0000-0000-000000000002') = 0, 'answered: not asked';
  raise notice 'ok - post-sale survey: the day after, once';
end $$;

-- ===== Trial ending and renewal (buyer; email; from our job, 147) =====
do $$ begin
  perform public.queue_membership_reminders(pg_temp.base() - interval '3 days 1 minute');
  assert pg_temp.n('trial_ending', null, '70000000-0000-0000-0000-000000000e01') = 0, 'not before 3 days';
  perform public.queue_membership_reminders(pg_temp.base() - interval '3 days');
  perform public.queue_membership_reminders(pg_temp.base() - interval '1 day');
  assert pg_temp.n('trial_ending', null, '70000000-0000-0000-0000-000000000e01') = 1, 'trial ending: once, by email';
  perform public.queue_membership_reminders(pg_temp.base() + interval '15 days');
  perform public.queue_membership_reminders(pg_temp.base() + interval '20 days');
  assert pg_temp.n('renewal_reminder', null, '70000000-0000-0000-0000-000000000e02') = 1, 'annual renewal: once, 14 days before';
  assert pg_temp.n('renewal_reminder', null, '70000000-0000-0000-0000-000000000b01') = 0, 'monthly: no renewal reminder';
  raise notice 'ok - trial ending and renewal reminders: once each';
end $$;

-- ===== Saved searches and keyword alerts (paid instant; free 1 with a morning email) =====
do $$
declare
  s public.saved_searches;
  b uuid := '70000000-0000-0000-0000-000000000002';
  item uuid;
  d7 timestamptz;
begin
  perform pg_temp.act('70000000-0000-0000-0000-000000000f01');
  s := public.save_search(null, 'Teak', 'teak', '{}', -33.91, 151.15, 25, false, 'digest');
  begin
    perform public.save_search(null, 'Another', 'chairs', '{}', null, null, null, false, 'digest');
    raise exception 'expected refusal';
  exception when sqlstate 'P0001' then null; end;
  begin
    perform public.save_search(s.id, 'Teak', 'teak', '{}', -33.91, 151.15, 25, true, 'digest');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_search(s.id, 'Teak', 'teak', '{}', -33.91, 151.15, 25, false, 'push');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;

  perform pg_temp.act('70000000-0000-0000-0000-000000000b01');
  perform public.save_search(null, 'Teak near me', 'teak', '{}', -33.91, 151.15, 25, false, 'push');
  perform public.save_search(null, 'Makita', 'makita', '{}', -33.91, 151.15, 25, true, 'push');

  insert into public.items (sale_id, title, category, status, published_at)
  values (b, 'Makita drill', 'tools_workshop', 'for_sale', now() + interval '1 hour') returning id into item;
  insert into public.item_photos (item_id, storage_path, thumb_path, width, height)
  values (item, 'test70/drill.jpg', 'test70/drill-t.jpg', 10, 10);

  perform public.match_saved_searches(now() + interval '59 minutes');
  assert not exists (select 1 from public.notifications where type = 'search_alert'
                     and user_id = '70000000-0000-0000-0000-000000000b01'), 'nothing before the sale is published';
  perform public.match_saved_searches(now() + interval '1 hour');
  assert (select count(*) from public.notifications where type = 'search_alert'
          and user_id = '70000000-0000-0000-0000-000000000b01' and payload ->> 'kind' = 'sale') = 4,
    'both searches match the new sale (push and in-app); the older sale isn''t new';
  assert not exists (select 1 from public.notifications where type = 'search_alert' and payload ->> 'kind' = 'item'
                     and user_id = '70000000-0000-0000-0000-000000000b01'), 'item not visible yet';
  perform public.match_saved_searches(pg_temp.base() - interval '7 days');
  perform public.match_saved_searches(pg_temp.base() - interval '6 days');
  assert (select count(*) from public.notifications where type = 'search_alert'
          and user_id = '70000000-0000-0000-0000-000000000b01' and payload ->> 'kind' = 'item') = 2,
    'item alert once, when members can see the catalogue';
  assert not exists (select 1 from public.notifications where type = 'search_alert' and user_id = '70000000-0000-0000-0000-000000000f01'),
    'free members get no instant alerts';

  -- The free member's morning email (7am launch time), only what's new to them.
  d7 := date_trunc('day', (now() + interval '1 hour') at time zone 'UTC') at time zone 'UTC' + interval '1 day 7 hours';
  perform public.queue_alert_digests(d7 - interval '1 minute');
  assert pg_temp.n('alert_digest', null, '70000000-0000-0000-0000-000000000f01') = 0, 'not before 7am';
  perform public.queue_alert_digests(d7);
  perform public.queue_alert_digests(d7 + interval '10 minutes');
  assert pg_temp.n('alert_digest', null, '70000000-0000-0000-0000-000000000f01') = 1, 'one morning email';
  assert (select jsonb_array_length(payload -> 'matches') from public.notifications where type = 'alert_digest'
          and user_id = '70000000-0000-0000-0000-000000000f01') = 1, 'the new sale only, no items for free members';
  assert pg_temp.n('alert_digest', null, '70000000-0000-0000-0000-000000000b01') = 0, 'members on instant alerts get no digest';
  raise notice 'ok - saved searches: limits by tier; alerts once, never before the person may see it';
end $$;

-- ===== Sale-day updates (family; 4 a day; push to booked and saved buyers) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
  u public.sale_updates;
begin
  -- d01 turned off app notifications for saved sales: in-app only.
  insert into public.notification_prefs (user_id, off) values ('70000000-0000-0000-0000-000000000d01', '{saved:push}');

  perform pg_temp.act('70000000-0000-0000-0000-000000005e11');
  begin
    perform public.post_sale_update(a, null, 'Too early', pg_temp.base() - interval '1 day');
    raise exception 'expected refusal';
  exception when invalid_parameter_value then null; end;
  u := public.post_sale_update(a, 'large_furniture', 'Large furniture still available', pg_temp.base() + interval '1 hour');
  assert pg_temp.n('sale_update', a) = 7, 'b01, f01, c01 push and in-app; d01 in-app only';
  assert pg_temp.n('sale_update', a, '70000000-0000-0000-0000-000000000d01') = 1, 'preference respected';
  perform public.post_sale_update(a, null, 'The garage is open now too.', pg_temp.base() + interval '2 hours');
  perform pg_temp.act('70000000-0000-0000-0000-0000000000a1');
  perform public.post_sale_update(a, 'closing_early', 'We''re closing early today', pg_temp.base() + interval '3 hours');
  perform public.post_sale_update(a, null, 'Thank you all', pg_temp.base() + interval '4 hours');
  begin
    perform public.post_sale_update(a, null, 'One more', pg_temp.base() + interval '4 hours');
    raise exception 'expected refusal';
  exception when sqlstate 'P0001' then null; end;
  perform pg_temp.act('70000000-0000-0000-0000-000000000ff1');
  begin
    perform public.post_sale_update(a, null, 'Not mine', pg_temp.base() + interval '1 hour');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.public_sale_updates(a)) = 4, 'shown on the sale page';
  raise notice 'ok - sale-day updates: family and helpers, 4 a day, pushed once to booked and saved buyers';
end $$;

-- ===== Sale changed or cancelled: saved-only buyers are told too (139) =====
do $$
declare
  c uuid := '70000000-0000-0000-0000-000000000003';
begin
  update public.sale_days set opens_at = opens_at + interval '30 minutes' where sale_id = c;
  assert pg_temp.n('saved_sale_changed', c, '70000000-0000-0000-0000-000000000c01') = 3, 'push, email, in-app';
  update public.sale_days set closes_at = closes_at where sale_id = c;
  assert pg_temp.n('saved_sale_changed', c) = 3, 'no change, no message';
  update public.sales set status = 'cancelled' where id = c;
  assert pg_temp.n('saved_sale_cancelled', c, '70000000-0000-0000-0000-000000000c01') = 3, 'cancelled: told once';
  raise notice 'ok - sale changed or cancelled reaches buyers who only saved it';
end $$;

-- ===== Quiet hours: push waits 9pm-7am except waitlist offers; email doesn't wait =====
do $$
declare
  night timestamptz := ((pg_temp.base() at time zone 'UTC')::date + time '23:00') at time zone 'UTC';
  ids uuid[];
begin
  perform public.queue_notification('70000000-0000-0000-0000-000000000b01', 'waitlist_offer',
    jsonb_build_object('sale_id', '70000000-0000-0000-0000-000000000001'), array['push'], 'test70:offer');
  select array_agg(id) into ids from public.claim_notifications('push', 500, night);
  assert (select bool_and(type = 'waitlist_offer') from public.notifications where id = any (ids)), 'only offers at night';
  assert exists (select 1 from public.notifications where dedupe_key = 'test70:offer' and id = any (ids)), 'the offer goes';
  assert exists (select 1 from public.notifications where type = 'sale_update' and channel = 'push' and status = 'queued'),
    'updates wait';
  select array_agg(id) into ids from public.claim_notifications('push', 500, night + interval '8 hours');
  assert exists (select 1 from public.notifications where type = 'sale_update' and channel = 'push' and id = any (ids)), 'sent at 7am';
  assert (select count(*) from public.claim_notifications('push', 500, night + interval '8 hours')) = 0, 'claimed once';
  assert (select count(*) from public.claim_notifications('email', 500, night)) > 0, 'email isn''t held';
  raise notice 'ok - quiet hours hold push until 7am, except waitlist offers';
end $$;

-- ===== Sale status moves to live and ended (37) =====
do $$
declare
  a uuid := '70000000-0000-0000-0000-000000000001';
begin
  perform public.update_sale_status(pg_temp.base() - interval '1 minute');
  assert (select status from public.sales where id = a) = 'scheduled', 'scheduled before opening';
  perform public.update_sale_status(pg_temp.base());
  assert (select status from public.sales where id = a) = 'live', 'live once open';
  perform public.update_sale_status(pg_temp.base() + interval '5 hours');
  assert (select status from public.sales where id = a) = 'ended', 'ended after the last day closes';
  perform public.update_sale_status(pg_temp.base() + interval '6 hours');
  assert (select status from public.sales where id = '70000000-0000-0000-0000-000000000003') = 'cancelled', 'cancelled stays cancelled';
  raise notice 'ok - sale status moves to live and ended';
end $$;

-- ===== Getting paid, share counts, the survey and saved searches: RLS =====
select null from pg_temp.claims('70000000-0000-0000-0000-000000005e11');
set local role authenticated;
insert into public.sale_payment_details (sale_id, payid_name, payid)
values ('70000000-0000-0000-0000-000000000001', 'J Test', 'test70@example.com');
reset role;

select null from pg_temp.claims('70000000-0000-0000-0000-0000000000a1');
set local role authenticated;
do $$ begin
  assert (select count(*) from public.sale_payment_details) = 1, 'helper sees the PayID';
end $$;
reset role;

select null from pg_temp.claims('70000000-0000-0000-0000-000000000b01');
set local role authenticated;
do $$ begin
  assert (select count(*) from public.sale_payment_details) = 0, 'buyers never see payment details';
  begin
    insert into public.sale_payment_details (sale_id, payid) values ('70000000-0000-0000-0000-000000000001', 'x');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.saved_searches) = 2, 'own saved searches only';
  assert (select count(*) from public.push_subscriptions) = 1, 'own push subscriptions only';
  assert (select count(*) from public.sale_updates) = 0, 'updates table is the family''s; buyers read them through the sale page';
  assert (select count(*) from public.share_events) = 0 and (select count(*) from public.page_views) = 0, 'counts are the family''s';
  assert (select count(*) from public.notification_prefs) = 0, 'other people''s preferences unseen';
  perform public.record_share('70000000-0000-0000-0000-000000000003', 'facebook');
  begin
    perform public.sale_stats('70000000-0000-0000-0000-000000000001');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;
  begin
    perform public.submit_sale_survey('70000000-0000-0000-0000-000000000001', 5, 'x');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin
  assert not has_table_privilege('anon', 'public.sale_payment_details', 'select'), 'guests can''t read payment details';
  assert not exists (select 1 from information_schema.columns where table_name = 'public_sales'
                     and column_name in ('payid', 'payid_name', 'bsb', 'account_number')), 'never in public_sales';
  assert not has_function_privilege('authenticated', 'public.queue_notification(uuid, text, jsonb, text[], text)', 'execute'), 'internal';
  assert not has_function_privilege('authenticated', 'public.queue_notification(uuid, text, jsonb, text[])', 'execute'), 'internal';
  assert not has_function_privilege('authenticated', 'public.claim_notifications(text, int, timestamptz)', 'execute'), 'internal';
  assert not has_function_privilege('authenticated', 'public.run_notification_jobs(timestamptz)', 'execute'), 'internal';
  assert not has_function_privilege('anon', 'public.queue_reveals(timestamptz)', 'execute'), 'internal';
  assert not has_function_privilege('authenticated', 'public.match_saved_searches(timestamptz)', 'execute'), 'internal';
  assert not has_function_privilege('authenticated', 'public.queue_surveys(timestamptz)', 'execute'), 'internal';
  raise notice 'ok - Getting paid is the family''s and helpers'' only; internal functions closed';
end $$;

-- Page views and share visits are counted for the family; the family's own visits aren't.
select null from pg_temp.claims('70000000-0000-0000-0000-000000000c01');
set local role anon;
select null from public.record_page_view('70000000-0000-0000-0000-000000000001', 'qr');
select null from public.record_page_view('70000000-0000-0000-0000-000000000001', null);
select null from public.record_share('70000000-0000-0000-0000-000000000001', 'whatsapp');
reset role;
select null from pg_temp.claims('70000000-0000-0000-0000-000000005e11');
set local role authenticated;
select null from public.record_page_view('70000000-0000-0000-0000-000000000001', null);
do $$
declare
  st jsonb := public.sale_stats('70000000-0000-0000-0000-000000000001');
begin
  assert (st ->> 'views')::int = 2, 'two views (not the family''s own)';
  assert (st -> 'visits_by_ref' ->> 'qr')::int = 1, 'a visit from the sign''s QR code';
  assert (st -> 'shares_by_channel' ->> 'whatsapp')::int = 1, 'a WhatsApp share';
  assert (st ->> 'saves')::int = 4, 'saves';
  assert (st ->> 'booked_people')::int = 3, 'people booked';
  assert st::text not ilike '%70000000-0000-0000-0000-000000000b01%', 'no buyer ids in stats';
  raise notice 'ok - seller stats: counts only';
end $$;
reset role;

rollback;
