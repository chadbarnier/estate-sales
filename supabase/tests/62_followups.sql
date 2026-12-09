-- Milestone 6 follow-ups: tidy times (131), adults (133), leaving (134), "Ask for help" (132),
-- the search log (135), Insights and "After your sale" (136).
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('62000000-0000-0000-0000-000000005e11', 'seller62@test.local'),
  ('62000000-0000-0000-0000-000000000b01', 'b62@test.local'),
  ('62000000-0000-0000-0000-000000000c01', 'c62@test.local'),
  ('62000000-0000-0000-0000-000000000ad1', 'admin62@test.local'),
  ('62000000-0000-0000-0000-000000000e01', 'stranger62@test.local');
update public.profiles set role = 'admin' where id = '62000000-0000-0000-0000-000000000ad1';
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

create function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'service_role')::text, true);
$$;
create function pg_temp.base() returns timestamptz language sql as $$
  select date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' + interval '2 days 9 hours';
$$;
create function pg_temp.slot(p_n int) returns uuid language sql as $$
  select id from public.slots where sale_id = '62000000-0000-0000-0000-000000000001' order by starts_at offset p_n - 1 limit 1;
$$;
create function pg_temp.booking(p_user uuid) returns uuid language sql as $$
  select id from public.bookings where sale_id = '62000000-0000-0000-0000-000000000001' and user_id = p_user
  order by created_at desc limit 1;
$$;

-- One sale opening at base (9am UTC), 15-minute times, 4 adults each, no members' hour.
do $$
declare
  sd uuid;
begin
  insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
    published_at, display_name, street, suburb, state, postcode, location, payment_methods, pricing_style, access_flags,
    address_reveal_hours, first_hour_minutes, timezone)
  values ('62000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000005e11', 'Follow-up sale', 'estate',
    'x', '{}', '{other}', 'scheduled', 'followup-62', now() - interval '1 day', 'The Test family', '1 Possum Lane',
    'Marrickville', 'NSW', '2204', 'SRID=4326;POINT(151.15 -33.91)', '{cash}', 'priced', '{}', 48, 60, 'UTC');
  insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, slot_minutes, slot_capacity,
    max_party, booked_entry_until, walk_ins)
  values ('62000000-0000-0000-0000-000000000001', (pg_temp.base() at time zone 'UTC')::date, pg_temp.base(),
    pg_temp.base() + interval '4 hours', true, 15, 4, 2, pg_temp.base() + interval '2 hours', true)
  returning id into sd;
  update public.sales set first_hour_minutes = 60 where id = '62000000-0000-0000-0000-000000000001';
  perform public.generate_slots(sd);
  update public.slots set members_only = false where sale_id = '62000000-0000-0000-0000-000000000001';
end $$;

-- ===== Tidy times (131) and adults (133) =====
do $$
declare
  ok boolean;
begin
  perform pg_temp.act('62000000-0000-0000-0000-000000005e11');
  begin
    perform public.save_sale_days('62000000-0000-0000-0000-000000000001',
      jsonb_build_array(jsonb_build_object('date', '2027-02-06', 'open', '09:25', 'close', '15:00')));
    raise exception 'expected refusal';
  exception when invalid_parameter_value then
    assert sqlerrm = 'Opening and closing times are on the hour or half hour.', sqlerrm;
  end;
  begin
    perform public.save_sale_days('62000000-0000-0000-0000-000000000001',
      jsonb_build_array(jsonb_build_object('date', '2027-02-06', 'open', '09:30', 'close', '15:45')));
    raise exception 'expected refusal';
  exception when invalid_parameter_value then null;
  end;

  ok := false;
  begin
    update public.sale_days set slot_minutes = 20 where sale_id = '62000000-0000-0000-0000-000000000001';
  exception when check_violation then ok := true;
  end;
  assert ok, 'arrivals every 20 minutes refused';
  ok := false;
  begin
    update public.sale_days set max_party = 3 where sale_id = '62000000-0000-0000-0000-000000000001';
  exception when check_violation then ok := true;
  end;
  assert ok, 'three adults on one booking refused';
  assert (select bool_and(extract(minute from starts_at)::int % 15 = 0) from public.slots
          where sale_id = '62000000-0000-0000-0000-000000000001'), 'times land on the quarter hour';
  raise notice 'ok - opening times on the half hour, arrivals every 15 or 30 minutes, up to 2 adults';
end $$;

-- ===== Leaving (134) and who came (133) =====
do $$
declare
  t timestamptz := pg_temp.base() - interval '1 day';
  bb uuid;
  cb uuid;
  day uuid := (select id from public.sale_days where sale_id = '62000000-0000-0000-0000-000000000001');
begin
  perform pg_temp.act('62000000-0000-0000-0000-000000000b01');
  perform public.book_slot(pg_temp.slot(1), 2, t);
  bb := pg_temp.booking('62000000-0000-0000-0000-000000000b01');
  perform pg_temp.act('62000000-0000-0000-0000-000000000c01');
  perform public.book_slot(pg_temp.slot(1), 1, t);
  cb := pg_temp.booking('62000000-0000-0000-0000-000000000c01');

  -- "I've left" only after being let in.
  begin
    perform public.i_have_left(cb, pg_temp.base());
    raise exception 'expected refusal';
  exception when raise_exception then
    assert sqlerrm = 'This is for after the family has let you in.', sqlerrm;
  end;

  -- The door lets B in with 1 adult and 2 children, and C in as booked.
  perform pg_temp.act('62000000-0000-0000-0000-000000005e11');
  perform public.door_sync(day, jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'kind', 'admit', 'booking_id', bb, 'adults', 1, 'kids', 2,
                       'at', pg_temp.base() + interval '2 minutes'),
    jsonb_build_object('id', gen_random_uuid(), 'kind', 'admit', 'booking_id', cb,
                       'at', pg_temp.base() + interval '3 minutes')), pg_temp.base() + interval '5 minutes');
  assert (select arrived_adults = 1 and arrived_kids = 2 from public.bookings where id = bb), 'B: 1 adult, 2 children';
  assert (select arrived_adults = 1 and arrived_kids = 0 from public.bookings where id = cb), 'C: as booked';

  -- C says "I've left" first; the door's later tap doesn't change it.
  perform pg_temp.act('62000000-0000-0000-0000-000000000c01');
  perform public.i_have_left(cb, pg_temp.base() + interval '23 minutes');
  perform pg_temp.act('62000000-0000-0000-0000-000000005e11');
  perform public.door_sync(day, jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'kind', 'leave', 'booking_id', cb, 'at', pg_temp.base() + interval '40 minutes'),
    jsonb_build_object('id', gen_random_uuid(), 'kind', 'leave', 'booking_id', bb, 'at', pg_temp.base() + interval '47 minutes')),
    pg_temp.base() + interval '50 minutes');
  assert (select left_at = pg_temp.base() + interval '23 minutes' from public.bookings where id = cb), 'first one wins';
  assert (select left_at = pg_temp.base() + interval '47 minutes' from public.bookings where id = bb), 'door recorded B';

  -- Someone else's booking can't be marked as left.
  perform pg_temp.act('62000000-0000-0000-0000-000000000e01');
  begin
    perform public.i_have_left(bb, pg_temp.base());
    raise exception 'expected refusal';
  exception when no_data_found then null;
  end;

  assert (select (b ->> 'left_at') is not null and (b ->> 'arrived_kids')::int = 2
          from jsonb_array_elements((select public.door_manifest(day) from (select pg_temp.act('62000000-0000-0000-0000-000000005e11')) x) -> 'bookings') b
          where b ->> 'id' = bb::text), 'door list shows who came and who left';
  raise notice 'ok - leaving: door or buyer, first one wins; the door records who came';
end $$;

-- ===== After your sale and Insights (136) =====
do $$
declare
  s jsonb;
  i jsonb;
  day_date date := (pg_temp.base() at time zone 'UTC')::date;
begin
  perform pg_temp.act('62000000-0000-0000-0000-000000005e11');
  assert public.sale_summary('62000000-0000-0000-0000-000000000001', pg_temp.base()) = '[]'::jsonb, 'nothing before the day ends';
  s := public.sale_summary('62000000-0000-0000-0000-000000000001', pg_temp.base() + interval '5 hours') -> 0;
  assert (s ->> 'booked')::int = 2 and (s ->> 'came')::int = 2 and (s ->> 'did_not_come')::int = 0, s::text;
  assert (s ->> 'children_came')::int = 2 and (s ->> 'adults_came')::int = 2, s::text;
  assert (s ->> 'average_stay_minutes')::numeric = 33, s::text;   -- (21 + 45) / 2
  assert jsonb_array_length(s -> 'busiest') = 1, s::text;

  perform pg_temp.act('62000000-0000-0000-0000-000000000e01');
  begin
    perform public.sale_summary('62000000-0000-0000-0000-000000000001');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_insights(day_date - 1, day_date + 1);
    raise exception 'expected refusal';
  exception when insufficient_privilege then null;
  end;

  insert into public.search_log (query, place, results, created_at)
  values ('Piano', null, 3, pg_temp.base()), ('piano', 'Marrickville', 0, pg_temp.base()), (null, 'Newtown', 1, pg_temp.base());

  perform pg_temp.act('62000000-0000-0000-0000-000000000ad1');
  i := public.admin_insights(day_date - 1, day_date + 1, 'NSW', 'marrickville', pg_temp.base() + interval '5 hours');
  assert (i ->> 'sales')::int = 1, i::text;
  assert (i -> 'bookings' ->> 'booked')::int = 2 and (i -> 'bookings' ->> 'came')::int = 2, i::text;
  assert (i -> 'party' ->> 'booked_2_came_1')::int = 1 and (i -> 'party' ->> 'children_came')::int = 2, i::text;
  assert (i -> 'let_in' ->> 'median_minutes')::numeric = 2.5, i::text;
  assert (i -> 'stay' ->> 'count')::int = 2, i::text;
  assert (i -> 'searches' -> 0 ->> 'query') = 'piano' and (i -> 'searches' -> 0 ->> 'count')::int = 2, i::text;
  assert (i ->> 'searches_with_no_results')::int = 1, i::text;
  assert (i -> 'popular_times' -> 0 ->> 'time') = '09:00', i::text;
  assert (i -> 'arrival' ->> 'tapped_here')::int = 0, 'a door let-in is not an "I''m here" tap';
  i := public.admin_insights(day_date - 1, day_date + 1, 'VIC', null, pg_temp.base() + interval '5 hours');
  assert (i ->> 'sales')::int = 0, 'area filter';
  raise notice 'ok - After your sale for the family, Insights for admins';
end $$;

-- ===== Ask for help (132) =====
do $$
declare
  r uuid;
  r2 uuid;
begin
  perform pg_temp.act('62000000-0000-0000-0000-000000000b01');
  begin
    perform public.ask_for_help('   ');
    raise exception 'expected refusal';
  exception when raise_exception then
    assert sqlerrm = 'Please tell us what''s happening.', sqlerrm;
  end;
  -- B booked the sale, so it's attached.
  r := public.ask_for_help('The gate is locked.', 'booking', '62000000-0000-0000-0000-000000000001', pg_temp.base());
  assert (select sale_id is not null and status = 'open' from public.help_requests where id = r), 'sale attached';
  assert (select count(*) from public.notifications where type = 'help_request'
          and user_id = '62000000-0000-0000-0000-000000000ad1' and channel = 'push') = 1, 'admins pushed on sale day';

  -- A stranger can't attach someone else's sale.
  perform pg_temp.act('62000000-0000-0000-0000-000000000e01');
  r2 := public.ask_for_help('Hello', 'general', '62000000-0000-0000-0000-000000000001', pg_temp.base() - interval '3 days');
  assert (select sale_id is null from public.help_requests where id = r2), 'not attached';
  begin
    perform public.reply_to_help(r, 'me too');
    raise exception 'expected refusal';
  exception when no_data_found then null;
  end;

  perform pg_temp.act('62000000-0000-0000-0000-000000000ad1');
  perform public.reply_to_help(r, 'We''ve called the family; they''re coming down now.');
  assert (select status = 'answered' from public.help_requests where id = r), 'answered';
  assert (select count(*) from public.notifications where type = 'help_reply'
          and user_id = '62000000-0000-0000-0000-000000000b01' and channel in ('in_app', 'push')) = 2, 'reply in the app';

  perform pg_temp.act('62000000-0000-0000-0000-000000000b01');
  perform public.reply_to_help(r, 'Thank you.');
  assert (select status = 'open' and (select count(*) from public.help_messages m where m.request_id = r) = 3
          from public.help_requests where id = r), 'reopened by the reply';
  perform public.close_help_request(r);

  -- Only admins start a conversation.
  begin
    perform public.start_help_conversation('62000000-0000-0000-0000-000000000c01', 'Hi');
    raise exception 'expected refusal';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act('62000000-0000-0000-0000-000000000ad1');
  r2 := public.start_help_conversation('62000000-0000-0000-0000-000000000c01', 'Would you like a hand with your listing?');
  assert (select started_by_admin from public.help_requests where id = r2), 'started by us';
  raise notice 'ok - ask for help: messages, replies as app notifications, sales attached only for people involved';
end $$;

-- RLS: help, search log.
set local role authenticated;
set local request.jwt.claims = '{"sub":"62000000-0000-0000-0000-000000000c01","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.help_requests) = 1, 'C sees only the conversation with them';
  assert (select count(*) from public.help_messages) = 1, 'and its message';
  assert (select count(*) from public.search_log) = 0, 'search log is admin only';
end $$;
set local request.jwt.claims = '{"sub":"62000000-0000-0000-0000-000000000ad1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.help_requests where user_id::text like '62000000%') = 3, 'admins see all';
  assert (select count(*) from public.search_log) >= 3, 'admins read the search log';
end $$;
set local request.jwt.claims = '{"sub":"62000000-0000-0000-0000-000000000c01","role":"authenticated"}';
do $$
declare
  f text;
begin
  foreach f in array array[
    'insert into public.help_requests (user_id) values (''62000000-0000-0000-0000-000000000c01'')',
    'insert into public.search_log (query) values (''x'')',
    'select public.notify_admins_of_help(gen_random_uuid(), now())',
    'select public.is_sale_day(gen_random_uuid(), now())'
  ] loop
    begin
      execute f;
      raise exception 'ran: %', f;
    exception when insufficient_privilege then null;
    end;
  end loop;
  raise notice 'ok - RLS on help and the search log; helpers closed';
end $$;
reset role;

rollback;
