-- Entry queue, second pass: the day's waitlist (102, 103), moving a booking later (108, 112, 115),
-- "Nobody's here yet?" and door mode as safety nets (117), "Not ready to open?" (118, 122), the
-- seller's overview, and RLS on no_show_reports.
--
-- Times are fixed: every sale opens at 9am UTC two days from now, and calls pass p_now. Calls are
-- made with service_role claims (sub = the person acting) so the fake clock is honoured; RLS checks
-- switch to the authenticated role.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('61000000-0000-0000-0000-000000005e11', 'seller61@test.local'),
  ('61000000-0000-0000-0000-000000000a01', 'paid61@test.local'),
  ('61000000-0000-0000-0000-000000000b01', 'b61@test.local'),
  ('61000000-0000-0000-0000-000000000c01', 'c61@test.local'),
  ('61000000-0000-0000-0000-000000000d01', 'd61@test.local'),
  ('61000000-0000-0000-0000-000000000ad1', 'admin61@test.local'),
  ('61000000-0000-0000-0000-000000000e01', 'stranger61@test.local');
update public.profiles set role = 'admin' where id = '61000000-0000-0000-0000-000000000ad1';
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';
insert into public.subscriptions (user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan,
  current_period_start, current_period_end, last_event_at)
values ('61000000-0000-0000-0000-000000000a01', 'fake', 'cus_61', 'sub_61', 'active', 'monthly', now(), now() + interval '30 days', now());

create function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'service_role')::text, true);
$$;
create function pg_temp.base() returns timestamptz language sql as $$
  select date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' + interval '2 days 9 hours';
$$;
create function pg_temp.day_of(p_sale uuid) returns uuid language sql as $$
  select id from public.sale_days where sale_id = p_sale;
$$;
create function pg_temp.slot(p_sale uuid, p_n int) returns uuid language sql as $$
  select id from public.slots where sale_id = p_sale order by starts_at offset p_n - 1 limit 1;
$$;
create function pg_temp.booking(p_sale uuid, p_user uuid) returns uuid language sql as $$
  select id from public.bookings where sale_id = p_sale and user_id = p_user order by status = 'cancelled', created_at desc limit 1;
$$;

-- Sales, all opening at base (9am UTC), timezone UTC, 15-minute times:
--   K …0001 two times, 1 person each (the day's waitlist)
--   M …0002 eight times, 2 people each (moving later, "Nobody's here yet?")
--   P …0003 eight times, 2 each (catch-up delay)
--   Q …0004 eight times, 2 each (move-back delay)
do $$
declare
  ids uuid[] := array['61000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000002',
    '61000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000004']::uuid[];
  i int;
  sd uuid;
begin
  for i in 1 .. 4 loop
    insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
      published_at, display_name, street, suburb, state, postcode, location, payment_methods, pricing_style, access_flags,
      address_reveal_hours, first_hour_minutes, timezone)
    values (ids[i], '61000000-0000-0000-0000-000000005e11', 'Queue test sale ' || i, 'estate', 'x', '{}', '{other}',
      'scheduled', 'queue-' || i, now() - interval '1 day', 'The Test family', i || ' Wombat Street', 'Petersham', 'NSW',
      '2049', 'SRID=4326;POINT(151.15 -33.89)', '{cash}', 'priced', '{}', 48, 60, 'UTC');
    insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, slot_minutes, slot_capacity,
      max_party, booked_entry_until, walk_ins)
    values (ids[i], (pg_temp.base() at time zone 'UTC')::date, pg_temp.base(), pg_temp.base() + interval '6 hours', true, 15,
      2, 2,
      pg_temp.base() + case when i = 1 then interval '30 minutes' else interval '2 hours' end, true)
    returning id into sd;
    perform public.generate_slots(sd);
  end loop;
  update public.slots set capacity = 1 where sale_id = ids[1];
end $$;

-- ===== The day's waitlist (sale K: two times, one place each) =====
do $$
declare
  k uuid := '61000000-0000-0000-0000-000000000001';
  t timestamptz := pg_temp.base() - interval '10 hours';
  wd uuid;
  wa uuid;
begin
  assert (select count(*) from public.slots where sale_id = k) = 2, 'two times';
  perform pg_temp.act('61000000-0000-0000-0000-000000000b01');
  perform public.book_slot(pg_temp.slot(k, 1), 1, t);
  begin
    perform public.join_waitlist(pg_temp.day_of(k), 1, t);
    raise exception 'expected booked';
  exception when raise_exception then
    assert sqlerrm = 'You already have a booking for this sale.', sqlerrm;
  end;
  perform pg_temp.act('61000000-0000-0000-0000-000000000c01');
  perform public.book_slot(pg_temp.slot(k, 2), 1, t);

  -- Both full: D, then A, join the one line for the day.
  perform pg_temp.act('61000000-0000-0000-0000-000000000d01');
  wd := public.join_waitlist(pg_temp.day_of(k), 1, t);
  assert public.waitlist_position(wd) = 1, 'D first';
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01');
  wa := public.join_waitlist(pg_temp.day_of(k), 1, t + interval '1 minute');
  assert public.waitlist_position(wa) = 2, 'A second';
  -- Positions are only for the person in line.
  assert public.waitlist_position(wd) = 1, 'someone else''s place';

  -- B can't come: the first time goes to D, the first in line.
  perform pg_temp.act('61000000-0000-0000-0000-000000000b01');
  perform public.cancel_booking(pg_temp.booking(k, '61000000-0000-0000-0000-000000000b01'), 'buyer', t + interval '2 minutes');
  assert (select status from public.waitlist where id = wd) = 'offered', 'D offered';
  assert (select slot_id from public.waitlist where id = wd) = pg_temp.slot(k, 1), 'offered the freed time';
  assert (select status from public.waitlist where id = wa) = 'waiting', 'A still waiting';
  raise notice 'ok - the day has one line; a freed time goes to the first person in it';

  -- D says "Not this time": keeps their place; the time goes to A.
  perform pg_temp.act('61000000-0000-0000-0000-000000000d01');
  perform public.decline_waitlist_offer(wd, t + interval '3 minutes');
  assert (select status from public.waitlist where id = wd) = 'waiting', 'D back to waiting';
  assert public.waitlist_position(wd) = 1, 'D keeps their place';
  assert (select status from public.waitlist where id = wa) = 'offered', 'A offered instead';
  -- A leaves: the time isn't offered to D again.
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01');
  perform public.leave_waitlist(wa, t + interval '4 minutes');
  assert (select status from public.waitlist where id = wd) = 'waiting', 'declined time not re-offered';
  raise notice 'ok - "Not this time" keeps the place and passes the time on';

  -- C's time frees up: D gets it and takes it.
  perform pg_temp.act('61000000-0000-0000-0000-000000000c01');
  perform public.cancel_booking(pg_temp.booking(k, '61000000-0000-0000-0000-000000000c01'), 'buyer', t + interval '5 minutes');
  assert (select slot_id from public.waitlist where id = wd) = pg_temp.slot(k, 2), 'D offered the second time';
  perform pg_temp.act('61000000-0000-0000-0000-000000000d01');
  perform public.accept_waitlist_offer(wd, t + interval '6 minutes');
  assert (select slot_id from public.bookings where id = pg_temp.booking(k, '61000000-0000-0000-0000-000000000d01'))
    = pg_temp.slot(k, 2), 'D booked';
  assert (select status from public.waitlist where id = wd) = 'accepted', 'out of the line';

  -- A lapsed offer takes the person out of the line.
  insert into public.waitlist (sale_day_id, sale_id, user_id, party_size, status, slot_id, offered_at, offer_expires_at)
  values (pg_temp.day_of(k), k, '61000000-0000-0000-0000-000000000c01', 1, 'offered', pg_temp.slot(k, 1), t, t + interval '15 minutes');
  perform public.expire_holds(t + interval '15 minutes');
  assert (select status from public.waitlist where user_id = '61000000-0000-0000-0000-000000000c01') = 'expired', 'lapsed';
  raise notice 'ok - taking an offer books it; a lapsed offer ends the wait';

  -- Lines close once "I'm here" has opened for the day's last time.
  insert into public.waitlist (sale_day_id, sale_id, user_id, party_size)
  values (pg_temp.day_of(k), k, '61000000-0000-0000-0000-000000000b01', 1);
  perform public.expire_holds(pg_temp.base() - interval '20 minutes');
  assert (select status from public.waitlist where user_id = '61000000-0000-0000-0000-000000000b01' and status <> 'left') = 'waiting',
    'still open while a time is more than 30 minutes away';
  perform public.expire_holds(pg_temp.base() - interval '15 minutes');
  assert (select status from public.waitlist where user_id = '61000000-0000-0000-0000-000000000b01' and status <> 'left') = 'closed',
    'closed once check-in opens for the last time';
  raise notice 'ok - the line closes when check-in opens for the day''s last time';
end $$;

-- ===== Moving a booking later (sale M: eight times from 9:00, two places each) =====
do $$
declare
  m uuid := '61000000-0000-0000-0000-000000000002';
  t0 timestamptz := pg_temp.base() - interval '10 hours';
  b uuid := '61000000-0000-0000-0000-000000000b01';
  c uuid := '61000000-0000-0000-0000-000000000c01';
  d uuid := '61000000-0000-0000-0000-000000000d01';
  r jsonb;
  n int;
begin
  update public.sale_days set door_opened_at = pg_temp.base() - interval '1 hour' where sale_id = m;
  perform pg_temp.act(b); perform public.book_slot(pg_temp.slot(m, 1), 1, t0);
  perform pg_temp.act(c); perform public.book_slot(pg_temp.slot(m, 1), 1, t0);
  perform pg_temp.act(d); perform public.book_slot(pg_temp.slot(m, 8), 1, t0);

  -- 9:05, B is on the way, 30 minutes: 9:35 lands in the 9:30 time.
  perform pg_temp.act(b);
  select count(*) into n from public.later_time_choices(pg_temp.booking(m, b), pg_temp.base() + interval '5 minutes');
  assert n = 4, 'choices for now, 15, 30 and 60 minutes';
  assert (select starts_at from public.later_time_choices(pg_temp.booking(m, b), pg_temp.base() + interval '5 minutes')
          where minutes = 30) = pg_temp.base() + interval '30 minutes', '30 minutes -> 9:30';
  r := public.move_booking_later(pg_temp.booking(m, b), 30, false, pg_temp.base() + interval '5 minutes');
  assert r ->> 'outcome' = 'moved', r::text;
  assert (select slot_id from public.bookings where id = pg_temp.booking(m, b)) = pg_temp.slot(m, 3), 'moved to 9:30';
  assert (select status from public.bookings where id = pg_temp.booking(m, b)) = 'booked', 'still booked';
  assert (select count(*) from public.notifications where user_id = b and type = 'booking_changed') = 1, 'told in the app';
  raise notice 'ok - "I''m on my way" moves to the first time with room after they arrive';

  -- C never turned up for 9:00; at 9:16 it's a missed booking. At 9:20 C arrives: "I'm here".
  perform public.mark_missed_bookings(pg_temp.base() + interval '16 minutes');
  assert (select status from public.bookings where id = pg_temp.booking(m, c)) = 'missed', 'missed';
  assert (select count(*) from public.strikes where user_id = c) = 1, 'counted';
  perform pg_temp.act(c);
  r := public.move_booking_later(pg_temp.booking(m, c), 0, true, pg_temp.base() + interval '20 minutes');
  assert r ->> 'outcome' = 'moved' and (r ->> 'here')::boolean, r::text;
  assert (select slot_id from public.bookings where id = pg_temp.booking(m, c)) = pg_temp.slot(m, 2), 'moved to 9:15';
  assert (select status from public.bookings where id = pg_temp.booking(m, c)) = 'checked_in', 'shows as Here';
  assert (select count(*) from public.strikes where user_id = c) = 0, 'the missed booking no longer counts';
  raise notice 'ok - arriving late after a missed time moves them along and removes the missed booking';

  -- D (10:45) is running 30 minutes late at 10:40: no time left, so walk-ins (from 11:00).
  perform pg_temp.act(d);
  r := public.move_booking_later(pg_temp.booking(m, d), 30, false, pg_temp.base() + interval '100 minutes');
  assert r ->> 'outcome' = 'walk_in', r::text;
  assert (select cancel_reason from public.bookings where id = pg_temp.booking(m, d)) = 'walk_ins', 'cancelled for walk-ins';
  raise notice 'ok - with no later time, they''re pointed to walk-ins';

  -- Strangers can't move other people's bookings.
  perform pg_temp.act('61000000-0000-0000-0000-000000000e01');
  begin
    perform public.move_booking_later(pg_temp.booking(m, b), 15, false, pg_temp.base() + interval '5 minutes');
    raise exception 'expected not found';
  exception when no_data_found then null;
  end;
  raise notice 'ok - only the booker moves a booking';
end $$;

-- With no walk-ins and every later time full, they join the end of the day's line.
do $$
declare
  m uuid := '61000000-0000-0000-0000-000000000002';
  a uuid := '61000000-0000-0000-0000-000000000a01';
  r jsonb;
begin
  update public.sale_days set walk_ins = false where sale_id = m;
  perform pg_temp.act(a);
  perform public.book_slot(pg_temp.slot(m, 4), 1, pg_temp.base() - interval '10 hours');
  -- 9:40: A says 60 minutes; every time after 10:40 is full or gone.
  update public.slots set capacity = 1 where sale_id = m;
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status)
  values (m, pg_temp.slot(m, 8), '61000000-0000-0000-0000-000000000ad1', 1, 'ZZZ2', 'booked'),
         (m, pg_temp.slot(m, 7), '61000000-0000-0000-0000-000000005e11', 1, 'ZZZ3', 'booked');
  r := public.move_booking_later(pg_temp.booking(m, a), 60, false, pg_temp.base() + interval '40 minutes');
  assert r ->> 'outcome' = 'waitlist', r::text;
  assert (select status from public.waitlist where id = (r ->> 'waitlist_id')::uuid) = 'waiting', 'in line';
  assert (select cancel_reason from public.bookings where id = pg_temp.booking(m, a)) = 'waitlist', 'booking given up for the line';
  raise notice 'ok - with no later time and no walk-ins, they join the end of the line';
end $$;

-- ===== "Nobody's here yet?" (sale M) =====
do $$
declare
  m uuid := '61000000-0000-0000-0000-000000000002';
  b uuid := '61000000-0000-0000-0000-000000000b01';
begin
  update public.app_settings set value = '2'::jsonb where key = 'no_show_reports_alert';
  perform pg_temp.act(b);
  begin
    perform public.report_nobody_here(pg_temp.booking(m, b), pg_temp.base() + interval '25 minutes');
    raise exception 'expected not now';
  exception when raise_exception then
    assert sqlerrm like 'You can tell us once your time has started%', sqlerrm;
  end;
  perform public.report_nobody_here(pg_temp.booking(m, b), pg_temp.base() + interval '35 minutes');
  perform public.report_nobody_here(pg_temp.booking(m, b), pg_temp.base() + interval '36 minutes');
  assert (select count(*) from public.no_show_reports where user_id = b) = 1, 'one report per booking';
  assert (select count(*) from public.notifications where user_id = '61000000-0000-0000-0000-000000005e11' and type = 'nobody_here') = 3,
    'the family is told (push, in-app, email)';
  assert (select count(*) from public.notifications where type = 'nobody_here_admin') = 0, 'not admins yet';

  -- A second report reaches the alert setting: admins are told.
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status)
  values (m, pg_temp.slot(m, 3), '61000000-0000-0000-0000-000000000d01', 1, 'NBH2', 'booked');
  perform pg_temp.act('61000000-0000-0000-0000-000000000d01');
  perform public.report_nobody_here(pg_temp.booking(m, '61000000-0000-0000-0000-000000000d01'), pg_temp.base() + interval '37 minutes');
  assert (select count(*) from public.notifications where user_id = '61000000-0000-0000-0000-000000000ad1' and type = 'nobody_here_admin') = 2,
    'admins told (in-app, email)';

  -- Their times end with no check-in, but they told us nobody was there: it doesn't count.
  perform public.mark_missed_bookings(pg_temp.base() + interval '46 minutes');
  assert (select status from public.bookings where id = pg_temp.booking(m, b)) = 'missed', 'closed';
  assert (select count(*) from public.strikes where user_id = b) = 0, 'doesn''t count';
  raise notice 'ok - "Nobody''s here yet?" tells the family, then admins, and protects the buyer';
end $$;

-- RLS: reports are the reporter's and admins' only.
set local role authenticated;
set local request.jwt.claims = '{"sub":"61000000-0000-0000-0000-000000000b01","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.no_show_reports) = 1, 'own report';
  begin
    insert into public.no_show_reports (booking_id, sale_day_id, user_id)
    select id, (select sale_day_id from public.slots where id = slot_id), user_id from public.bookings limit 1;
    raise exception 'expected RLS';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"61000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.no_show_reports) = 0, 'the family sees the alert, not the list';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"61000000-0000-0000-0000-000000000ad1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.no_show_reports) = 2, 'admins see all';
  raise notice 'ok - RLS on no_show_reports';
end $$;
reset role;

-- ===== Door mode opening (sale M) =====
do $$
declare
  dm uuid := pg_temp.day_of('61000000-0000-0000-0000-000000000003');
begin
  perform pg_temp.act('61000000-0000-0000-0000-000000000e01');
  begin
    perform public.open_door(dm, pg_temp.base());
    raise exception 'expected refused';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act('61000000-0000-0000-0000-000000005e11');
  perform public.open_door(dm, pg_temp.base() - interval '4 hours');
  assert (select door_opened_at from public.sale_days where id = dm) is null, 'too early to count';
  perform public.open_door(dm, pg_temp.base() - interval '1 hour');
  perform public.open_door(dm, pg_temp.base());
  assert (select door_opened_at from public.sale_days where id = dm) = pg_temp.base() - interval '1 hour', 'first opening kept';
  raise notice 'ok - door mode records when the family first opened it';
end $$;

-- ===== "Not ready to open?": catch up (sale P) =====
do $$
declare
  p uuid := '61000000-0000-0000-0000-000000000003';
  dp uuid := pg_temp.day_of(p);
  t0 timestamptz := pg_temp.base() - interval '10 hours';
  pv jsonb;
begin
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01'); perform public.book_slot(pg_temp.slot(p, 1), 2, t0);
  perform pg_temp.act('61000000-0000-0000-0000-000000000b01'); perform public.book_slot(pg_temp.slot(p, 2), 1, t0);

  perform pg_temp.act('61000000-0000-0000-0000-000000000e01');
  begin
    perform public.delay_preview(dp, 15, pg_temp.base());
    raise exception 'expected refused';
  exception when insufficient_privilege then null;
  end;

  perform pg_temp.act('61000000-0000-0000-0000-000000005e11');
  assert public.delay_preview(dp, 15, pg_temp.base() - interval '10 hours') ->> 'reason' = 'too_early', 'not the night before';
  assert public.delay_preview(dp, 15, pg_temp.base() + interval '31 minutes') ->> 'reason' = 'too_late', 'not after 9:30';
  assert public.delay_preview(dp, 45, pg_temp.base()) ->> 'reason' = 'minutes', 'at most 30';
  pv := public.delay_preview(dp, 15, pg_temp.base() - interval '30 minutes');
  assert (pv ->> 'allowed')::boolean and pv ->> 'mode' = 'catch_up' and (pv ->> 'people_waiting')::int = 2, pv::text;

  pv := public.delay_opening(dp, 15, pg_temp.base() - interval '30 minutes');
  assert (select doors_open_at from public.sale_days where id = dp) = pg_temp.base() + interval '15 minutes', 'doors at 9:15';
  assert (select starts_at from public.slots where id = pg_temp.slot(p, 1)) = pg_temp.base(), 'times stay put';
  assert (select grace_until from public.slots where id = pg_temp.slot(p, 1)) = pg_temp.base() + interval '30 minutes', '9:00 people go in at 9:15';
  assert (select count(*) from public.notifications where type = 'sale_delayed'
          and user_id = '61000000-0000-0000-0000-000000000a01') = 3, 'the 9:00 booking is told';
  assert (select count(*) from public.notifications where type = 'sale_delayed'
          and user_id = '61000000-0000-0000-0000-000000000b01') = 0, 'the 9:15 booking needn''t be';
  begin
    perform public.delay_opening(dp, 15, pg_temp.base());
    raise exception 'expected once';
  exception when raise_exception then
    assert sqlerrm like 'You''ve already moved the opening time today%', sqlerrm;
  end;
  raise notice 'ok - a short delay with few people waiting catches up';

  -- The 9:00 booking can still say "I'm here" at 9:20, and isn't missed until 9:30.
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01');
  perform public.check_in_self(pg_temp.booking(p, '61000000-0000-0000-0000-000000000a01'), pg_temp.base() + interval '20 minutes');
  assert (select status from public.bookings where id = pg_temp.booking(p, '61000000-0000-0000-0000-000000000a01')) = 'checked_in', 'here';
  raise notice 'ok - a catch-up delay keeps the first times open longer';
end $$;

-- ===== "Not ready to open?": move every time back (sale Q) =====
do $$
declare
  q uuid := '61000000-0000-0000-0000-000000000004';
  dq uuid := pg_temp.day_of(q);
  t0 timestamptz := pg_temp.base() - interval '10 hours';
  pv jsonb;
begin
  update public.app_settings set value = '1'::jsonb where key = 'catch_up_times';
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01'); perform public.book_slot(pg_temp.slot(q, 1), 2, t0);
  perform pg_temp.act('61000000-0000-0000-0000-000000000b01'); perform public.book_slot(pg_temp.slot(q, 2), 1, t0);
  perform pg_temp.act('61000000-0000-0000-0000-000000005e11');
  pv := public.delay_opening(dq, 30, pg_temp.base() - interval '5 minutes');
  assert pv ->> 'mode' = 'move_back', pv::text;
  assert (select min(starts_at) from public.slots where sale_id = q) = pg_temp.base() + interval '30 minutes', 'first time 9:30';
  assert (select count(*) from public.slots where sale_id = q) = 8, 'same times';
  assert (select count(*) from public.slots where sale_id = q and members_only) = 4, 'members'' hour still first';
  assert (select booked_entry_until from public.sale_days where id = dq) = pg_temp.base() + interval '150 minutes', 'walk-ins later too';
  assert (select count(*) from public.notifications where type = 'sale_delayed'
          and payload ->> 'sale_id' = q::text) = 6, 'everyone booked is told';

  -- B gives up their place: no missed booking, ever.
  perform pg_temp.act('61000000-0000-0000-0000-000000000b01');
  perform public.give_up_after_delay(pg_temp.booking(q, '61000000-0000-0000-0000-000000000b01'), pg_temp.base());
  assert (select cancel_reason from public.bookings where id = pg_temp.booking(q, '61000000-0000-0000-0000-000000000b01')) = 'delay', 'given up';
  perform public.mark_missed_bookings(pg_temp.base() + interval '7 hours');
  assert (select count(*) from public.strikes where booking_id = pg_temp.booking(q, '61000000-0000-0000-0000-000000000b01')) = 0, 'never counts';
  raise notice 'ok - a longer delay moves every time back; giving up a place never counts';
end $$;

-- ===== The family's overview =====
do $$
declare
  ov jsonb;
begin
  perform pg_temp.act('61000000-0000-0000-0000-000000000e01');
  begin
    perform public.entry_overview('61000000-0000-0000-0000-000000000002', pg_temp.base());
    raise exception 'expected refused';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act('61000000-0000-0000-0000-000000005e11');
  ov := public.entry_overview('61000000-0000-0000-0000-000000000002', pg_temp.base());
  assert jsonb_array_length(ov) = 1 and jsonb_array_length(ov -> 0 -> 'slots') = 8, ov::text;
  assert (ov -> 0 ->> 'waitlist')::int = 1, 'line count';
  assert not (ov::text like '%@test.local%') and not (ov::text like '%' || '61000000-0000-0000-0000-000000000b01' || '%'),
    'counts only, no people';
  raise notice 'ok - the family sees counts for each time and the line';
end $$;

-- ===== What the buyer screens read =====
do $$
declare
  m uuid := '61000000-0000-0000-0000-000000000002';
  c uuid := '61000000-0000-0000-0000-000000000c01';
  n int;
begin
  perform pg_temp.act(c);
  select count(*) into n from public.my_bookings();
  assert n = (select count(*) from public.bookings where user_id = c), 'all and only their own bookings';
  assert (select bool_and(code is not null and starts_at is not null) from public.my_bookings()), 'with times and codes';
  assert (select sale_title from public.my_bookings() where id = pg_temp.booking(m, c)) = 'Queue test sale 2', 'with the sale';
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01');
  assert (select count(*) from public.my_waitlist()) = 1, 'their line on sale M';
  assert (select line_position from public.my_waitlist()) = 1, 'first in line';
  perform pg_temp.act('61000000-0000-0000-0000-000000000e01');
  assert (select count(*) from public.my_bookings()) = 0 and (select count(*) from public.my_waitlist()) = 0, 'strangers see nothing';
  raise notice 'ok - my_bookings and my_waitlist return only the caller''s rows';
end $$;

-- "I can't make it today" after a missed time: it never counts.
do $$
declare
  p uuid := '61000000-0000-0000-0000-000000000003';
  b uuid := '61000000-0000-0000-0000-000000000b01';
begin
  update public.sale_days set door_opened_at = pg_temp.base() - interval '1 hour' where sale_id = p;
  perform public.mark_missed_bookings(pg_temp.base() + interval '35 minutes');
  assert (select status from public.bookings where id = pg_temp.booking(p, b)) = 'missed', 'B missed 9:15';
  assert (select count(*) from public.strikes where booking_id = pg_temp.booking(p, b)) = 1, 'counted';
  perform pg_temp.act(b);
  perform public.cant_make_it_today(pg_temp.booking(p, b), pg_temp.base() + interval '40 minutes');
  assert (select cancel_reason from public.bookings where id = pg_temp.booking(p, b)) = 'buyer', 'cancelled';
  assert (select count(*) from public.strikes where user_id = b) = 0, 'no longer counts';
  perform pg_temp.act('61000000-0000-0000-0000-000000000a01');
  begin
    perform public.cant_make_it_today(pg_temp.booking(p, '61000000-0000-0000-0000-000000000a01'), pg_temp.base() + interval '7 hours');
    raise exception 'expected finished';
  exception when raise_exception then
    assert sqlerrm like 'This booking can''t be changed now%' or sqlerrm like 'This sale has finished%', sqlerrm;
  end;
  raise notice 'ok - "I can''t make it today" works after a missed time and never counts';
end $$;

-- The booked-entry filter only finds sales with a time still free.
do $$
declare
  k uuid := '61000000-0000-0000-0000-000000000001';
begin
  assert exists (select 1 from public.search_sales(p_booked_entry => true) where sale_id = '61000000-0000-0000-0000-000000000004'),
    'a sale with room is found';
  update public.slots set capacity = 1 where sale_id = k;
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status)
  select k, sl.id, u, 1, code, 'booked'
  from (values (1, '61000000-0000-0000-0000-000000000c01'::uuid, 'FXH2'), (2, '61000000-0000-0000-0000-000000000e01'::uuid, 'FXH3')) v(n, u, code)
  join lateral (select id from public.slots where sale_id = k order by starts_at offset v.n - 1 limit 1) sl on true
  where not exists (select 1 from public.bookings b where b.slot_id = sl.id and b.status in ('booked', 'checked_in', 'admitted'));
  assert not exists (select 1 from public.search_sales(p_booked_entry => true) where sale_id = k), 'a full sale is not';
  raise notice 'ok - "Times still free to book" is capacity-aware';
end $$;

-- Internal functions can't be called by people, signed in or not.
set local role authenticated;
set local request.jwt.claims = '{"sub":"61000000-0000-0000-0000-000000000b01","role":"authenticated"}';
do $$
declare
  f text;
begin
  foreach f in array array[
    'select public.mark_missed_bookings(now() + interval ''1 year'')',
    'select public.expire_holds(now())',
    'select public.queue_notification(''61000000-0000-0000-0000-000000000a01'', ''x'', ''{}'', array[''email''])',
    'select public.member_tier_of(''61000000-0000-0000-0000-000000000a01'')',
    'select public.generate_slots(''61000000-0000-0000-0000-000000000001'')'
  ] loop
    begin
      execute f;
      raise exception 'ran: %', f;
    exception when insufficient_privilege then null;
    end;
  end loop;
  raise notice 'ok - internal functions are closed to people';
end $$;
reset role;

rollback;
