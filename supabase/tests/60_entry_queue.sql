-- Entry queue: slot generation, book_slot rules (windows, members' hour, party, capacity, one booking
-- per sale, changes), waitlist offers, "I'm here", missed bookings and the pause, door mode
-- (manifest, idempotent sync, late sync undo, absent, early birds), rescheduling, address lock,
-- cancelled sales, address reveal by tier, and RLS on every new table.
-- now() is fixed for the whole transaction, so times set relative to it are exact.
\set ON_ERROR_STOP 1
begin;

-- Fixtures: seller S, helper H, paid member P, free members F1, F2, F3, stranger X.
insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-000000005e11', 'seller6@test.local'),
  ('60000000-0000-0000-0000-000000000e01', 'helper6@test.local'),
  ('60000000-0000-0000-0000-000000000a01', 'paid6@test.local'),
  ('60000000-0000-0000-0000-000000000f01', 'free6a@test.local'),
  ('60000000-0000-0000-0000-000000000f02', 'free6b@test.local'),
  ('60000000-0000-0000-0000-000000000f03', 'free6c@test.local'),
  ('60000000-0000-0000-0000-000000000b01', 'stranger6@test.local');
update public.profiles set display_name = 'Sam Rivers' where id = '60000000-0000-0000-0000-000000000f01';
update public.profiles set display_name = 'Priya' where id = '60000000-0000-0000-0000-000000000f02';
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

insert into public.subscriptions (user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan,
  current_period_start, current_period_end, last_event_at)
values ('60000000-0000-0000-0000-000000000a01', 'fake', 'cus_6', 'sub_6', 'active', 'monthly', now(), now() + interval '30 days', now());

-- Sales (as the database owner, like an approval would):
--   Q …0001 opens in 30 h: paid and free can book; members' hour still locked for free
--   Y …0002 open now (opened 1 h ago), booked entry all day
--   Z …0003 opens in 60 h: too early for free, fine for paid
--   R …0004 opens in 20 h: members' hour released to free
--   W …0005 opens in exactly 2 h: free reveal time is now
do $$
declare
  s uuid := '60000000-0000-0000-0000-000000005e11';
  i int;
  ids uuid[] := array['60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002',
    '60000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000005']::uuid[];
  opens interval[] := array[interval '30 hours', interval '-1 hour', interval '60 hours', interval '20 hours', interval '2 hours'];
  sd uuid;
begin
  for i in 1 .. 5 loop
    insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
      published_at, display_name, street, suburb, state, postcode, location, payment_methods, pricing_style, access_flags,
      address_reveal_hours, first_hour_minutes)
    values (ids[i], s, 'Entry test sale ' || i, 'estate', 'x', '{}', '{other}', 'scheduled', 'entry-' || i,
      now() - interval '1 day', 'The Test family', i || ' Bilby Street', 'Petersham', 'NSW', '2049',
      'SRID=4326;POINT(151.15 -33.89)', '{cash}', 'priced', '{}', 48, 60);
    insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, slot_minutes, slot_capacity,
      max_party, booked_entry_until, walk_ins)
    values (ids[i], (now() + opens[i])::date, now() + opens[i], now() + opens[i] + interval '6 hours', true, 15, 3, 2,
      case when i = 2 then null else now() + opens[i] + interval '2 hours' end, true)
    returning id into sd;
    perform public.generate_slots(sd);
  end loop;
  -- Y holds 10 people per slot.
  update public.sale_days set slot_capacity = 10 where sale_id = ids[2];
  perform public.generate_slots((select id from public.sale_days where sale_id = ids[2]));

  insert into public.sale_helpers (sale_id, invited_email, user_id, status, accepted_at)
  values (ids[1], 'helper6@test.local', '60000000-0000-0000-0000-000000000e01', 'active', now()),
         (ids[2], 'helper6@test.local', '60000000-0000-0000-0000-000000000e01', 'active', now());
end $$;

-- ===== Slot generation =====
do $$ begin
  assert (select count(*) from public.slots where sale_id = '60000000-0000-0000-0000-000000000001') = 8,
    'two hours of 15-minute slots';
  assert (select count(*) from public.slots where sale_id = '60000000-0000-0000-0000-000000000001' and members_only) = 4,
    'first hour is members only';
  assert (select bool_and(capacity = 3) from public.slots where sale_id = '60000000-0000-0000-0000-000000000001'), 'capacity';
  assert (select count(*) from public.slots where sale_id = '60000000-0000-0000-0000-000000000002') = 24,
    'booked entry all day: six hours of slots';
  raise notice 'ok - slots follow the day''s entry settings';
end $$;

-- Slot ids by position, for the rest of the file.
create temp table q_slots as
  select row_number() over (order by starts_at) as n, id, sale_day_id, starts_at, ends_at
  from public.slots where sale_id = '60000000-0000-0000-0000-000000000001';
create temp table y_slots as
  select row_number() over (order by starts_at) as n, id, sale_day_id, starts_at, ends_at
  from public.slots where sale_id = '60000000-0000-0000-0000-000000000002';
grant select on q_slots, y_slots to authenticated, anon;

-- ===== Guests =====
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert (select count(*) from public.public_slots('60000000-0000-0000-0000-000000000001')) = 8, 'guests see the times';
  assert (select bool_and(not can_book and refusal = 'sign_in') from public.public_slots('60000000-0000-0000-0000-000000000001')),
    'guests must sign in to book';
  assert (select count(*) from public.slots) = 0, 'guests cannot read slots directly';
  raise notice 'ok - guests see counts only and cannot book';
end $$;
reset role;

-- ===== Free member F1 =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f01","role":"authenticated"}';
do $$
declare
  b public.bookings;
begin
  assert public.member_tier() = 'free', 'F1 is free';
  assert (select count(*) from public.slots) = 0, 'buyers cannot read slots directly';
  assert (select refusal from public.public_slots('60000000-0000-0000-0000-000000000001') where id = (select id from q_slots where n = 1))
    = 'members_only', 'members'' hour locked for free members';

  begin
    perform public.book_slot((select id from q_slots where n = 1), 1);
    raise exception 'expected members_only';
  exception when raise_exception then
    assert sqlerrm = 'This time is in members'' hour.', sqlerrm;
  end;

  begin
    perform public.book_slot((select id from q_slots where n = 5), 3);
    raise exception 'expected party refusal';
  exception when raise_exception then
    assert sqlerrm like 'That''s more people%', sqlerrm;
  end;

  b := public.book_slot((select id from q_slots where n = 5), 2);
  assert b.status = 'booked' and b.party_size = 2 and b.code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$', 'booked with a code';
  assert not b.member_at_booking, 'free booking';
  assert (select places_left from public.public_slots('60000000-0000-0000-0000-000000000001') where id = (select id from q_slots where n = 5)) = 1,
    'capacity counts people';

  -- Booking again is a change of time, not a second booking.
  b := public.book_slot((select id from q_slots where n = 6), 2);
  assert b.slot_id = (select id from q_slots where n = 6) and b.previous_slot_id = (select id from q_slots where n = 5), 'moved';
  assert (select count(*) from public.bookings where status <> 'cancelled') = 1, 'still one booking';
  assert (select places_left from public.public_slots('60000000-0000-0000-0000-000000000001') where id = (select id from q_slots where n = 5)) = 3,
    'old time freed';

  begin
    insert into public.bookings (sale_id, slot_id, user_id, party_size, code)
    values ('60000000-0000-0000-0000-000000000001', (select id from q_slots where n = 7), '60000000-0000-0000-0000-000000000f01', 1, 'AAAA');
    raise exception 'insert should have failed';
  exception when insufficient_privilege then null;
  end;
  update public.bookings set status = 'checked_in' where true;
  assert not found, 'buyers cannot update bookings directly';

  -- Booking queued a confirmation (email and in-app; never the address).
  assert (select count(*) from public.notifications where type = 'booking_confirmed') = 2, 'confirmation queued';
  assert (select bool_and(not (payload ? 'street')) from public.notifications), 'no address in notifications';

  -- Too early for free (60 h out), and members' hour released 24 h before (R, 20 h out).
  begin
    perform public.book_slot((select id from public.public_slots('60000000-0000-0000-0000-000000000003') order by starts_at offset 5 limit 1), 1);
    raise exception 'expected too_early';
  exception when raise_exception then
    assert sqlerrm = 'Booking hasn''t opened for this sale yet.', sqlerrm;
  end;
  b := public.book_slot((select id from public.public_slots('60000000-0000-0000-0000-000000000004') order by starts_at limit 1), 1);
  assert b.status = 'booked', 'members'' hour open to free members 24 h before';
  raise notice 'ok - free member: windows, members'' hour, party size, one booking per sale, changes';
end $$;

-- ===== Address by tier (decision 81) =====
do $$
declare r record;
begin
  select * into r from public.public_sales where slug = 'entry-1';
  assert not r.address_revealed and r.street is null, 'free: not at the seller''s reveal time';
  assert r.my_reveal_at = r.free_reveal_at and r.free_reveal_at = r.first_opens_at - interval '2 hours', 'free reveal time';
  select * into r from public.public_sales where slug = 'entry-5';
  assert r.address_revealed and r.street = '5 Bilby Street', 'free: exactly 2 h before opening';
  raise notice 'ok - free members see the address 2 h before opening';
end $$;
reset role;

-- ===== Paid member P =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$
declare
  b public.bookings;
  r record;
begin
  assert public.member_tier() = 'paid', 'P is paid';
  b := public.book_slot((select id from q_slots where n = 1), 2);
  assert b.member_at_booking, 'members'' hour for paid members';
  b := public.book_slot((select id from public.public_slots('60000000-0000-0000-0000-000000000003') order by starts_at limit 1), 1);
  assert b.status = 'booked', 'paid members book from 72 h';
  select * into r from public.public_sales where slug = 'entry-1';
  assert r.address_revealed and r.street = '1 Bilby Street', 'paid: seller''s reveal time (48 h)';
  assert (select count(*) from public.bookings) = 2, 'P sees only their own bookings';
  raise notice 'ok - paid member: members'' hour, 72 h window, earlier address';
end $$;
reset role;

-- ===== Capacity and the waitlist =====
-- Q slot 6 has F1 (2 of 3). F2 takes the last place; F3 finds it full and waits.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f02","role":"authenticated"}';
select public.book_slot((select id from q_slots where n = 6), 1);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f03","role":"authenticated"}';
do $$ begin
  begin
    perform public.book_slot((select id from q_slots where n = 6), 1);
    raise exception 'expected full';
  exception when raise_exception then
    assert sqlerrm = 'Sorry, that time is now full.', sqlerrm;
  end;
  begin
    perform public.join_waitlist((select sale_day_id from q_slots where n = 6), 1);
    raise exception 'expected has_room';
  exception when raise_exception then
    assert sqlerrm like 'There''s a time with room%', sqlerrm;
  end;
end $$;
reset role;

-- The day's waitlist opens only once every time F3 could book is full (102). Lock the other open
-- times to members for the moment so slot 6 is the only one F3 could have had.
update public.slots set members_only = true where id in (select id from q_slots where n in (5, 7, 8));
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f03","role":"authenticated"}';
do $$ begin
  perform public.join_waitlist((select sale_day_id from q_slots where n = 6), 2);
  assert (select status from public.waitlist) = 'waiting', 'F3 waits';
  assert (select slot_id from public.waitlist) is null, 'waiting for the day, not a time';
  assert (select bool_and(on_waitlist) from public.public_slots('60000000-0000-0000-0000-000000000001')),
    'shown as waiting on every time of the day';
  assert public.waitlist_position((select id from public.waitlist)) = 1, 'first in line';
  -- Joining twice keeps one place in line.
  perform public.join_waitlist((select sale_day_id from q_slots where n = 6), 1);
  assert (select count(*) from public.waitlist) = 1 and (select party_size from public.waitlist) = 1, 'one place, party updated';
  perform public.join_waitlist((select sale_day_id from q_slots where n = 6), 2);
  raise notice 'ok - a full day refuses cleanly and offers the day''s waitlist';
end $$;
reset role;
update public.slots set members_only = false where id in (select id from q_slots where n in (5, 7, 8));

-- F1 can't make it: 2 places free up, F3 (party of 2) is offered them on every channel.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f01","role":"authenticated"}';
select public.cancel_booking((select id from public.bookings where user_id = '60000000-0000-0000-0000-000000000f01'
  and sale_id = '60000000-0000-0000-0000-000000000001'), 'buyer');
reset role;

do $$ begin
  assert (select status from public.bookings where user_id = '60000000-0000-0000-0000-000000000f01'
          and sale_id = '60000000-0000-0000-0000-000000000001') = 'cancelled', 'cancelled';
  assert (select count(*) from public.strikes) = 0, 'cancelling never counts against anyone';
  assert (select status from public.waitlist where user_id = '60000000-0000-0000-0000-000000000f03') = 'offered', 'offered';
  assert (select offer_expires_at from public.waitlist where user_id = '60000000-0000-0000-0000-000000000f03') = now() + interval '15 minutes',
    '15 minutes to accept';
  assert (select array_agg(channel order by channel) from public.notifications
          where user_id = '60000000-0000-0000-0000-000000000f03' and type = 'waitlist_offer') = '{email,in_app,push}',
    'offer queued for push and in-app, and email while there is no push subscription';
  raise notice 'ok - a freed place is offered to the first person waiting';
end $$;

-- While the offer is open the places are held: nobody else can take them.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000b01","role":"authenticated"}';
do $$ begin
  begin
    perform public.book_slot((select id from q_slots where n = 6), 1);
    raise exception 'expected full';
  exception when raise_exception then null;
  end;
  raise notice 'ok - offered places are held';
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f03","role":"authenticated"}';
do $$
declare b public.bookings;
begin
  b := public.accept_waitlist_offer((select id from public.waitlist));
  assert b.slot_id = (select id from q_slots where n = 6) and b.party_size = 2, 'accepted';
  assert (select status from public.waitlist) = 'accepted', 'waitlist entry closed';
  raise notice 'ok - accepting an offer books the time';
end $$;
reset role;

-- An offer that runs out passes to the next person.
do $$
declare sl uuid := (select id from q_slots where n = 8);
begin
  insert into public.bookings (sale_id, slot_id, user_id, party_size, code)
  values ('60000000-0000-0000-0000-000000000001', sl, '60000000-0000-0000-0000-000000000b01', 2, 'XXX2'),
         ('60000000-0000-0000-0000-000000000001', sl, '60000000-0000-0000-0000-000000000e01', 1, 'XXX3');
  insert into public.waitlist (sale_day_id, slot_id, sale_id, user_id, party_size, status, offered_at, offer_expires_at, created_at)
  values ((select sale_day_id from q_slots where n = 8), sl, '60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000f02', 1, 'offered', now(), now() + interval '15 minutes', now() - interval '2 minutes');
  update public.bookings set status = 'cancelled', cancel_reason = 'buyer', cancelled_at = now() where code = 'XXX3';
  insert into public.waitlist (sale_day_id, sale_id, user_id, party_size, created_at)
  values ((select sale_day_id from q_slots where n = 8), '60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000a01', 1, now() - interval '1 minute');
  assert public.expire_holds(now() + interval '14 minutes') = 0, 'not yet';
  perform public.expire_holds(now() + interval '15 minutes');
  assert (select status from public.waitlist where user_id = '60000000-0000-0000-0000-000000000f02' and slot_id = sl) = 'expired', 'expired';
  assert (select status from public.waitlist where user_id = '60000000-0000-0000-0000-000000000a01' and slot_id = sl) = 'offered', 'next offered';
  perform public.expire_holds(now() + interval '15 minutes');
  assert (select count(*) from public.waitlist where slot_id = sl and status = 'offered') = 1, 'running twice changes nothing';
  raise notice 'ok - expired offers pass to the next person';
end $$;

-- ===== Concurrency of the rules on one slot: the slot row is locked (see the Vitest concurrency test) =====

-- ===== "I'm here" (sale Y, open now; 15-minute slots from 1 h ago) =====
-- Slot 6 starts in 15 min (check-in open), slot 8 starts in 45 min (not yet), slot 1 has ended.
do $$ begin
  insert into public.bookings (id, sale_id, slot_id, user_id, party_size, code, status) values
    ('60000000-0000-0000-0000-00000000b001', '60000000-0000-0000-0000-000000000002', (select id from y_slots where n = 6),
     '60000000-0000-0000-0000-000000000f01', 2, 'SAM2', 'booked'),
    ('60000000-0000-0000-0000-00000000b002', '60000000-0000-0000-0000-000000000002', (select id from y_slots where n = 8),
     '60000000-0000-0000-0000-000000000f02', 1, 'PRX7', 'booked'),
    ('60000000-0000-0000-0000-00000000b003', '60000000-0000-0000-0000-000000000002', (select id from y_slots where n = 1),
     '60000000-0000-0000-0000-000000000f03', 1, 'GNW3', 'booked');
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f02","role":"authenticated"}';
do $$ begin
  begin
    perform public.check_in_self('60000000-0000-0000-0000-00000000b002');
    raise exception 'expected too early';
  exception when raise_exception then
    assert sqlerrm like 'You can check in from 30 minutes%', sqlerrm;
  end;
  -- The clock can't be set by a buyer.
  perform public.check_in_self('60000000-0000-0000-0000-00000000b002', now() + interval '1 hour');
  raise exception 'buyer moved the clock';
exception when raise_exception then
  if sqlerrm = 'buyer moved the clock' then raise; end if;
  raise notice 'ok - "I''m here" opens 30 minutes before; buyers cannot set the clock';
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f01","role":"authenticated"}';
do $$ begin
  perform public.check_in_self('60000000-0000-0000-0000-00000000b001');
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b001') = 'checked_in', 'checked in';
  raise notice 'ok - "I''m here" within the window';
end $$;
reset role;

-- ===== Door mode =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000b01","role":"authenticated"}';
do $$ begin
  begin
    perform public.door_manifest((select id from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000002'));
    raise exception 'expected refusal';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.door_sync((select id from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000002'), '[]');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - strangers cannot open door mode';
end $$;
reset role;

-- The helper runs the door (decision 94).
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000e01","role":"authenticated"}';
do $$
declare
  m jsonb;
  day uuid := (select id from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000002');
  r jsonb;
begin
  m := public.door_manifest(day);
  assert jsonb_array_length(m -> 'bookings') = 3, 'three bookings today';
  assert (select x ->> 'name' from jsonb_array_elements(m -> 'bookings') x where x ->> 'code' = 'SAM2') = 'Sam R.', 'first name, last initial';
  assert (select x ->> 'name' from jsonb_array_elements(m -> 'bookings') x where x ->> 'code' = 'PRX7') = 'Priya', 'single name';
  assert m::text not like '%@%' and m::text not like '%Bilby%', 'no emails or address in the manifest';

  -- Roll call: Sam isn't there. Then two phones tap the same check-in for Priya (same id twice,
  -- plus a second id): first one wins, nothing double counts.
  r := public.door_sync(day, jsonb_build_array(
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0001', 'kind', 'absent', 'booking_id', '60000000-0000-0000-0000-00000000b001', 'at', now()),
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0002', 'kind', 'check_in', 'code', 'prx7', 'at', now()),
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0003', 'kind', 'check_in', 'code', 'PRX7', 'at', now()),
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0004', 'kind', 'walk_in', 'delta', 3, 'at', now())));
  assert (r ->> 'applied')::int = 3 and (r ->> 'skipped')::int = 0, r::text;
  r := public.door_sync(day, jsonb_build_array(
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0002', 'kind', 'check_in', 'code', 'PRX7', 'at', now()),
    jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0004', 'kind', 'walk_in', 'delta', 3, 'at', now())));
  assert (r ->> 'applied')::int = 0 and (r ->> 'skipped')::int = 2, 'syncing again changes nothing';
  assert (public.door_manifest(day) ->> 'walk_in_count')::int = 3, 'walk-ins counted once';
  raise notice 'ok - door sync is idempotent; first check-in wins';
end $$;
reset role;

do $$ begin
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b001') = 'absent', 'marked absent';
  assert (select count(*) from public.notifications where user_id = '60000000-0000-0000-0000-000000000f01'
          and type = 'marked_absent') = 2, 'absent notice queued (push and in-app)';
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b002') = 'checked_in', 'door check-in';
  assert (select count(*) from public.door_events where booking_id = '60000000-0000-0000-0000-00000000b002') = 2, 'two taps recorded';
  raise notice 'ok - roll call marks absent and tells the buyer';
end $$;

-- Absent Sam is back from parking the car: "I'm here" again before the slot ends (decision 91).
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f01","role":"authenticated"}';
select public.check_in_self('60000000-0000-0000-0000-00000000b001');
reset role;

-- Early bird: Priya (booked 45 min from now) is let in at Sam's roll call; her later place frees up.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000e01","role":"authenticated"}';
select public.door_sync((select id from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000002'), jsonb_build_array(
  jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0005', 'kind', 'admit', 'booking_id', '60000000-0000-0000-0000-00000000b002',
    'slot_id', (select id from y_slots where n = 6), 'at', now()),
  jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0006', 'kind', 'admit', 'booking_id', '60000000-0000-0000-0000-00000000b001',
    'slot_id', (select id from y_slots where n = 6), 'at', now())));
reset role;

do $$ begin
  assert (select status = 'checked_in' or status = 'admitted' from public.bookings where id = '60000000-0000-0000-0000-00000000b001'),
    'Sam back in';
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b002') = 'admitted', 'early bird admitted';
  assert (select slot_id from public.bookings where id = '60000000-0000-0000-0000-00000000b002') = (select id from y_slots where n = 6),
    'early bird moved to the roll call''s time';
  assert (select previous_slot_id from public.bookings where id = '60000000-0000-0000-0000-00000000b002') = (select id from y_slots where n = 8),
    'original time remembered';
  assert public.slot_people((select id from y_slots where n = 8)) = 0, 'later place freed';
  raise notice 'ok - an early bird let in completes their booking and frees their later place';
end $$;

-- ===== Missed bookings and the pause =====
-- A booking only counts as missed if the family was using door mode during that time (117).
do $$
declare
  w uuid := '60000000-0000-0000-0000-000000000005';
  b uuid;
begin
  -- Run inside a block that rolls back, so the rest of the file's bookings are untouched.
  begin
    insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status)
    values (w, (select id from public.slots where sale_id = w order by starts_at limit 1),
            '60000000-0000-0000-0000-000000000b01', 1, 'NDR2', 'booked') returning id into b;
    perform public.mark_missed_bookings(now() + interval '5 hours');
    assert (select status from public.bookings where id = b) = 'missed', 'closed as missed';
    assert (select count(*) from public.strikes where booking_id = b) = 0, 'but door mode was never opened, so it doesn''t count';
    raise exception 'roll back';
  exception when raise_exception then
    if sqlerrm <> 'roll back' then raise; end if;
  end;
  raise notice 'ok - no missed booking counts for a day the family never opened door mode';
end $$;

-- From here the family opened door mode at opening time on Y and W.
update public.sale_days set door_opened_at = opens_at
where sale_id in ('60000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000005');

do $$ begin
  -- GNW3 (slot 1, ended 45 min ago) never checked in.
  assert public.mark_missed_bookings(now()) = 1, 'one missed booking';
  assert public.mark_missed_bookings(now()) = 0, 'safe to run twice';
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b003') = 'missed', 'missed';
  assert (select strikes from public.profiles where id = '60000000-0000-0000-0000-000000000f03') = 1, 'counted';
  assert (select booking_blocked_until from public.profiles where id = '60000000-0000-0000-0000-000000000f03') is null, 'not paused yet';
  raise notice 'ok - a booking with no word by the end of its slot is a missed booking';
end $$;

-- The door tapped GNW3 in at the start of their slot, offline; the phone only synced now (decision 95).
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000005e11","role":"authenticated"}';
select public.door_sync((select id from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000002'), jsonb_build_array(
  jsonb_build_object('id', '60000000-0000-0000-0000-0000000e0007', 'kind', 'check_in', 'code', 'GNW3',
    'at', (select starts_at + interval '2 minutes' from y_slots where n = 1))));
reset role;

do $$ begin
  assert (select status from public.bookings where id = '60000000-0000-0000-0000-00000000b003') = 'checked_in', 'late sync applied';
  assert (select count(*) from public.strikes where user_id = '60000000-0000-0000-0000-000000000f03') = 0, 'missed booking undone';
  assert (select strikes from public.profiles where id = '60000000-0000-0000-0000-000000000f03') = 0, 'count refreshed';
  raise notice 'ok - a door tap that syncs late undoes the missed booking';
end $$;

-- Three missed in 90 days pause booking for 30 days (walk-in still fine). X books three times at W
-- (one booking at a time, per the one-booking rule) and never comes.
do $$
declare
  i int;
  w uuid := '60000000-0000-0000-0000-000000000005';
begin
  for i in 1 .. 3 loop
    insert into public.bookings (sale_id, slot_id, user_id, party_size, code, status)
    values (w, (select id from public.slots where sale_id = w order by starts_at offset i limit 1),
            '60000000-0000-0000-0000-000000000b01', 1, 'MSZ' || (i + 2), 'booked');
    perform public.mark_missed_bookings(now() + interval '5 hours');
  end loop;
  assert (select strikes from public.profiles where id = '60000000-0000-0000-0000-000000000b01') = 3, 'three missed';
  assert (select booking_blocked_until from public.profiles where id = '60000000-0000-0000-0000-000000000b01')
    = now() + interval '5 hours' + interval '30 days', 'paused for 30 days';
  assert (select count(*) from public.notifications where user_id = '60000000-0000-0000-0000-000000000b01' and type = 'booking_paused') = 2,
    'told once (email and in-app)';
  raise notice 'ok - three missed bookings pause booking for 30 days';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000b01","role":"authenticated"}';
do $$
declare r record;
begin
  select * into r from public.my_booking_standing();
  assert r.missed_recent = 3 and r.limit_count = 3 and r.paused_until is not null, 'standing visible to the buyer';
  assert (select count(*) from public.strikes) = 3, 'own missed bookings readable';
  begin
    perform public.book_slot((select id from y_slots where n = 20), 1);
    raise exception 'expected paused';
  exception when raise_exception then
    assert sqlerrm like 'Booking is paused on your account%', sqlerrm;
  end;
  raise notice 'ok - a paused account can''t book';
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f02","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.strikes) = 0, 'others'' missed bookings are private';
  assert (select count(*) from public.bookings where user_id <> '60000000-0000-0000-0000-000000000f02') = 0, 'others'' bookings are private';
  assert (select count(*) from public.walk_in_counts) = 0, 'walk-in counts are for the family';
  assert (select count(*) from public.door_events) = 0, 'door events are private';
  raise notice 'ok - RLS keeps bookings, missed bookings and door data private';
end $$;
reset role;

-- The seller reads their sale's bookings and counts.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.bookings where sale_id = '60000000-0000-0000-0000-000000000002') = 3, 'seller sees bookings';
  assert (select count(*) from public.slots where sale_id = '60000000-0000-0000-0000-000000000001') = 8, 'seller sees slots';
  assert (select count from public.walk_in_counts) = 3, 'seller sees walk-ins';
  raise notice 'ok - the family sees their sale''s bookings';
end $$;
reset role;

-- ===== Capacity can't drop below what's booked; address locked once booked =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  begin
    perform public.save_sale_entry('60000000-0000-0000-0000-000000000001', 60, jsonb_build_array(jsonb_build_object(
      'date', (now() + interval '30 hours')::date, 'slots_enabled', true, 'slot_minutes', 15, 'slot_capacity', 2,
      'max_party', 2, 'booked_minutes', 120, 'walk_ins', true)));
    raise exception 'expected capacity refusal';
  exception when raise_exception then
    assert sqlerrm like 'Some times already have 3 people booked%', sqlerrm;
  end;
  begin
    update public.sales set street = '99 Other Street' where id = '60000000-0000-0000-0000-000000000001';
    raise exception 'expected address lock';
  exception when raise_exception then
    assert sqlerrm like 'The address can''t change once people have booked%', sqlerrm;
  end;
  raise notice 'ok - capacity and address are protected once people have booked';
end $$;
reset role;

-- ===== Rescheduling (decision 93) =====
-- Q moves to 9am, four days from now. Capacity stays 3 per slot. Bookings on Q now:
-- P (slot 1, party 2, member), F2 (slot 6, 1), F3 (slot 6, 2), X (slot 8, 2).
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  assert public.sale_live_booking_count('60000000-0000-0000-0000-000000000001') = 4, 'four bookings to warn about';
  perform public.save_sale_days('60000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object(
    'date', ((now() + interval '4 days') at time zone 'Australia/Sydney')::date, 'open', '09:00', 'close', '15:00')));
end $$;
reset role;

do $$
declare
  new_day public.sale_days;
begin
  select * into new_day from public.sale_days where sale_id = '60000000-0000-0000-0000-000000000001';
  assert new_day.opens_at = (((now() + interval '4 days') at time zone 'Australia/Sydney')::date + time '09:00') at time zone 'Australia/Sydney', 'new opening';
  assert (select count(*) from public.slots where sale_id = '60000000-0000-0000-0000-000000000001') = 8, 'slots regenerated';
  assert (select count(*) from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and status = 'tentative') = 4,
    'everyone placed tentatively';
  assert (select s.starts_at from public.bookings b join public.slots s on s.id = b.slot_id
          where b.user_id = '60000000-0000-0000-0000-000000000a01' and b.sale_id = new_day.sale_id) = new_day.opens_at,
    'same time after opening';
  assert (select bool_and(tentative_until = new_day.opens_at - interval '48 hours') from public.bookings
          where sale_id = new_day.sale_id and status = 'tentative' and slot_id in (select id from public.slots where starts_at >= new_day.opens_at + interval '48 hours'))
    is not false, 'reply by 48 h before';
  assert (select count(*) from public.notifications where type = 'booking_tentative') = 12, 'everyone asked on every channel (push, email, in-app; SMS is off, decision 137)';
  raise notice 'ok - a reschedule holds everyone a tentative place';
end $$;

-- F2 accepts; F3 declines (no mark against them); X runs out of time.
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f02","role":"authenticated"}';
select public.accept_tentative_booking((select id from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and user_id = '60000000-0000-0000-0000-000000000f02' and status = 'tentative'));
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"60000000-0000-0000-0000-000000000f03","role":"authenticated"}';
select public.cancel_booking((select id from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and user_id = '60000000-0000-0000-0000-000000000f03' and status = 'tentative'));
reset role;
do $$ begin
  perform public.expire_holds(now() + interval '3 days');
  assert (select status from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and user_id = '60000000-0000-0000-0000-000000000f02' and status <> 'cancelled') = 'booked', 'accepted';
  assert (select cancel_reason from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and user_id = '60000000-0000-0000-0000-000000000f03' order by cancelled_at desc nulls last limit 1) = 'declined', 'declined';
  assert (select cancel_reason from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001' and user_id = '60000000-0000-0000-0000-000000000b01') = 'hold_expired', 'hold ran out';
  assert (select count(*) from public.strikes where booking_id in (select id from public.bookings where sale_id = '60000000-0000-0000-0000-000000000001')) = 0,
    'nothing counts against anyone';
  raise notice 'ok - tentative places: accept, decline, or run out';
end $$;

-- ===== A cancelled sale tells everyone booked =====
do $$ begin
  update public.sales set status = 'cancelled' where id = '60000000-0000-0000-0000-000000000004';
  assert (select cancel_reason from public.bookings where sale_id = '60000000-0000-0000-0000-000000000004') = 'sale_cancelled', 'cancelled';
  assert (select count(*) from public.notifications where type = 'sale_cancelled') = 3, 'told on every channel (push, email, in-app; SMS is off)';
  raise notice 'ok - cancelling a sale cancels and tells its bookings';
end $$;

rollback;
