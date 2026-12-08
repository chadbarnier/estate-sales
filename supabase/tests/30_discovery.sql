-- Discovery: public_sales gating, reveal timing, photos, search, saved sales, member tier.
-- now() is fixed for the whole transaction, which makes it a fake clock: times below are set
-- relative to it, so "exactly at reveal time" can be tested to the microsecond.
\set ON_ERROR_STOP 1
begin;

-- Fixtures: seller S (…5e11), buyer B (…00b1), buyer C (…00c2).
insert into auth.users (id, email) values
  ('30000000-0000-0000-0000-000000005e11', 'seller3@test.local'),
  ('30000000-0000-0000-0000-0000000000b1', 'buyer-b@test.local'),
  ('30000000-0000-0000-0000-0000000000c2', 'buyer-c@test.local');

-- Sales are set up as the database owner (like the admin approval would), with fixed ids:
--   P …0001 public, opens in exactly 48 h (reveal_at = now())       Marrickville
--   F …0002 public, opens in 10 days                                  Newtown
--   E …0003 public, ended yesterday                                   Leichhardt
--   D …0004 draft, R …0005 in review, X …0006 rejected (never public)
--   O …0007 public, open right now                                    Ashfield
do $$
declare
  s uuid := '30000000-0000-0000-0000-000000005e11';
begin
  insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
    published_at, display_name, street, suburb, state, postcode, location, parking_notes, access_notes,
    large_item_pickup, house_rules, payment_methods, pricing_style, access_flags, address_reveal_hours)
  values
    ('30000000-0000-0000-0000-000000000001', s, 'Mid-century furniture and teak chairs', 'estate',
     'A whole home of furniture and kitchenware.', '{"Teak sideboard","Royal Doulton"}', '{furniture,mid_century}',
     'scheduled', 'p-sale', now() - interval '2 days', 'The Smith family', '17 Quokka Lane', 'Marrickville', 'NSW', '2204',
     'SRID=4326;POINT(151.1550 -33.9110)', 'Park on Quokka Lane', 'Two steps at the door', 'Sunday 3-5pm',
     'No early birds', '{cash,card}', 'priced', '{single_level}', 48),
    ('30000000-0000-0000-0000-000000000002', s, 'Workshop tools and garden', 'downsizing',
     'Makita tools, ladders and a ride-on mower.', '{}', '{tools_workshop,garden}',
     'scheduled', 'f-sale', now() - interval '1 day', 'The Lee family', '9 Wombat Road', 'Newtown', 'NSW', '2042',
     'SRID=4326;POINT(151.1790 -33.8980)', null, null, null, null, '{cash,payid}', 'make_offer', '{}', 48),
    ('30000000-0000-0000-0000-000000000003', s, 'Books and vinyl', 'estate',
     'Records and paperbacks.', '{}', '{books,vinyl_music}',
     'scheduled', 'e-sale', now() - interval '10 days', null, '3 Echidna Street', 'Leichhardt', 'NSW', '2040',
     'SRID=4326;POINT(151.1570 -33.8830)', null, null, null, null, '{cash}', 'priced', '{}', 48),
    ('30000000-0000-0000-0000-000000000004', s, 'Draft sale', 'estate', 'x', '{}', '{other}',
     'draft', null, null, null, '1 Draft St', 'Glebe', 'NSW', '2037', 'SRID=4326;POINT(151.18 -33.88)', null, null, null, null, '{cash}', 'priced', '{}', 48),
    ('30000000-0000-0000-0000-000000000005', s, 'Review sale', 'estate', 'x', '{}', '{other}',
     'in_review', null, null, null, '1 Review St', 'Glebe', 'NSW', '2037', 'SRID=4326;POINT(151.18 -33.88)', null, null, null, null, '{cash}', 'priced', '{}', 48),
    ('30000000-0000-0000-0000-000000000006', s, 'Rejected sale', 'estate', 'x', '{}', '{other}',
     'rejected', 'x-sale', now() - interval '1 day', null, '1 Reject St', 'Glebe', 'NSW', '2037', 'SRID=4326;POINT(151.18 -33.88)', null, null, null, null, '{cash}', 'priced', '{}', 48),
    ('30000000-0000-0000-0000-000000000007', s, 'Kitchenware and china', 'moving',
     'Plates, glasses and a dining setting.', '{}', '{kitchenware,china_glass}',
     'scheduled', 'o-sale', now() - interval '5 days', null, '5 Possum Place', 'Ashfield', 'NSW', '2131',
     'SRID=4326;POINT(151.1250 -33.8890)', null, null, null, null, '{cash}', 'priced', '{wheelchair,single_level}', 24);

  insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, walk_ins) values
    ('30000000-0000-0000-0000-000000000001', (now() + interval '48 hours')::date, now() + interval '48 hours', now() + interval '54 hours', true, true),
    ('30000000-0000-0000-0000-000000000001', (now() + interval '72 hours')::date, now() + interval '72 hours', now() + interval '78 hours', false, true),
    ('30000000-0000-0000-0000-000000000002', (now() + interval '10 days')::date, now() + interval '10 days', now() + interval '10 days 6 hours', false, false),
    ('30000000-0000-0000-0000-000000000003', (now() - interval '1 day')::date, now() - interval '30 hours', now() - interval '24 hours', false, true),
    ('30000000-0000-0000-0000-000000000004', (now() + interval '5 days')::date, now() + interval '5 days', now() + interval '5 days 6 hours', false, true),
    ('30000000-0000-0000-0000-000000000005', (now() + interval '5 days')::date, now() + interval '5 days', now() + interval '5 days 6 hours', false, true),
    ('30000000-0000-0000-0000-000000000006', (now() + interval '5 days')::date, now() + interval '5 days', now() + interval '5 days 6 hours', false, true),
    ('30000000-0000-0000-0000-000000000007', (now() - interval '1 hour')::date, now() - interval '1 hour', now() + interval '5 hours', false, true);
  -- Booked times for the day that uses them (the browse filter looks for a free time).
  perform public.generate_slots(id) from public.sale_days where sale_id = '30000000-0000-0000-0000-000000000001' and slots_enabled;

  insert into public.sale_photos (id, sale_id, storage_path, width, height, sort)
  select ('30000000-0000-0000-0000-0000000010' || lpad(g::text, 2, '0'))::uuid,
         '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001/' || g || '.jpg', 1600, 1200, g
  from generate_series(1, 5) g;
  update public.sales set cover_photo_id = '30000000-0000-0000-0000-000000001003'
  where id = '30000000-0000-0000-0000-000000000001';
  insert into public.sale_photos (sale_id, storage_path, width, height)
  values ('30000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004/1.jpg', 10, 10);
end $$;

-- ===== Guests =====
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare r record;
begin
  assert public.member_tier() = 'guest', 'guest tier';
  assert (select array_agg(slug order by slug) from public.public_sales where slug in ('p-sale','f-sale','e-sale','o-sale','x-sale'))
         = array['e-sale','f-sale','o-sale','p-sale'], 'only approved sales are public (no draft/in review/rejected)';
  assert not exists (select 1 from public.public_sales where id in (
    '30000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000006')),
    'unapproved sales never appear';

  for r in select * from public.public_sales loop
    assert r.street is null and r.lat is null and r.lng is null, 'guests never get the street or exact point';
    assert r.fuzzed_lat is null and r.fuzzed_lng is null, 'guests get no coordinates at all';
    assert r.display_name is null and r.parking_notes is null and r.access_notes is null
       and r.large_item_pickup is null and r.house_rules is null, 'guests get no private notes or family name';
    assert r.cover_path is null, 'guests get no photo paths';
    assert r.address_revealed is false, 'not revealed for guests';
    assert not r.is_owner, 'guest is not the owner';
  end loop;

  select * into r from public.public_sales where slug = 'p-sale';
  assert r.suburb = 'Marrickville' and r.title like 'Mid-century%' and r.photo_count = 5, 'guests see the suburb, title and photo count';
  assert r.reveal_at = now(), 'reveal_at = first opening - 48 h';
  assert r.phase = 'upcoming' and r.members_hour and r.booked_entry and r.walk_ins, 'phase and entry flags';
  assert jsonb_array_length(r.days) = 2, 'days included';

  assert (select count(*) from public.public_sale_photos('30000000-0000-0000-0000-000000000001')) = 0, 'guests: no photo paths';
  assert (select count(*) from public.sales) = 0, 'guests still cannot read the sales table';
  assert (select count(*) from public.sale_days) = 0, 'guests still cannot read sale days';
  assert (select count(*) from public.saved_sales) = 0, 'guests: saved sales';
  assert (select phase from public.public_sales where slug = 'e-sale') = 'ended', 'ended phase';
  assert (select phase from public.public_sales where slug = 'o-sale') = 'open', 'open phase';
  raise notice 'ok - guests see only the suburb-level view of approved sales';
end $$;

-- Guests can't save sales.
do $$ begin
  begin
    insert into public.saved_sales (user_id, sale_id) values ('30000000-0000-0000-0000-0000000000b1', '30000000-0000-0000-0000-000000000001');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - guests cannot save sales';
end $$;
reset role;

-- ===== Signed-in buyer B: reveal timing =====
-- B is a paid member here (founding period running): the seller's reveal time applies. Free members
-- see the address later (decision 81), tested in 60_entry_queue.sql.
update public.app_settings set value = to_jsonb((public.local_today() + 1)::text) where key = 'founding_until';
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$
declare r record;
begin
  assert public.member_tier() = 'paid', 'founding period: paid';

  -- P: reveal_at is exactly now() -> revealed.
  select * into r from public.public_sales where slug = 'p-sale';
  assert r.address_revealed and r.street = '17 Quokka Lane', 'address visible exactly at reveal time';
  assert abs(r.lat - (-33.9110)) < 1e-9 and abs(r.lng - 151.1550) < 1e-9, 'exact point after reveal';
  assert r.parking_notes = 'Park on Quokka Lane' and r.large_item_pickup = 'Sunday 3-5pm', 'location notes after reveal';
  assert r.display_name = 'The Smith family' and r.house_rules = 'No early birds', 'signed-in fields';
  assert r.fuzzed_lat is not null and r.cover_path like '%/3.jpg', 'fuzzed point and cover path for members';

  -- F: 10 days out -> not yet.
  select * into r from public.public_sales where slug = 'f-sale';
  assert not r.address_revealed and r.street is null and r.lat is null, 'not revealed before reveal time';
  assert r.fuzzed_lat is not null and r.display_name = 'The Lee family', 'fuzzed point and name before reveal';

  -- E: ended -> hidden again.
  select * into r from public.public_sales where slug = 'e-sale';
  assert not r.address_revealed and r.street is null, 'address hidden once the sale has ended';

  -- O: open now, 24 h reveal -> visible.
  assert (select street from public.public_sales where slug = 'o-sale') = '5 Possum Place', 'visible while open';

  -- Photos: cover first, all five.
  assert (select count(*) from public.public_sale_photos('30000000-0000-0000-0000-000000000001')) = 5, 'members see all photos';
  assert (select storage_path from public.public_sale_photos('30000000-0000-0000-0000-000000000001') limit 1) like '%/3.jpg', 'cover first';
  assert (select count(*) from public.public_sale_photos('30000000-0000-0000-0000-000000000004')) = 0, 'no photos of drafts';
  assert (select count(*) from public.sales) = 0, 'buyers cannot read the sales table';
  raise notice 'ok - signed in: address exactly from reveal time until the sale ends';
end $$;
reset role;

-- One microsecond before reveal time.
update public.sale_days set opens_at = opens_at + interval '1 microsecond', closes_at = closes_at + interval '1 microsecond'
where sale_id = '30000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$
declare r record;
begin
  select * into r from public.public_sales where slug = 'p-sale';
  assert r.reveal_at = now() + interval '1 microsecond', 'reveal 1 µs away';
  assert not r.address_revealed and r.street is null and r.lat is null and r.parking_notes is null,
    'hidden one microsecond before reveal time';
  raise notice 'ok - hidden 1 µs before reveal time';
end $$;

-- The view is read-only: no write privileges, and not updatable in any case.
do $$ begin
  assert not has_table_privilege('authenticated', 'public.public_sales', 'INSERT,UPDATE,DELETE,TRUNCATE'), 'members: select only';
  assert not has_table_privilege('anon', 'public.public_sales', 'INSERT,UPDATE,DELETE,TRUNCATE'), 'guests: select only';
  begin
    update public.public_sales set title = 'hacked' where slug = 'f-sale';
    raise exception 'expected failure';
  exception when insufficient_privilege or object_not_in_prerequisite_state or feature_not_supported then null;
  end;
  begin
    delete from public.public_sales where slug = 'f-sale';
    raise exception 'expected failure';
  exception when insufficient_privilege or object_not_in_prerequisite_state or feature_not_supported then null;
  end;
  raise notice 'ok - public_sales is read-only';
end $$;
reset role;

update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

-- Back to exactly at reveal for the rest.
update public.sale_days set opens_at = opens_at - interval '1 microsecond', closes_at = closes_at - interval '1 microsecond'
where sale_id = '30000000-0000-0000-0000-000000000001';

-- ===== Search =====
-- Put F's public point exactly 3 km east of its address, to prove distance uses the fuzzed point.
alter table public.sales disable trigger protect_sale_columns;
update public.sales
set fuzzed_center = extensions.st_project(location, 3000, radians(90))::extensions.geography
where id = '30000000-0000-0000-0000-000000000002';
alter table public.sales enable trigger protect_sale_columns;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare
  ids uuid[];
  d int;
begin
  -- Default: upcoming and open sales, open first then soonest; ended sales excluded.
  select array_agg(sale_id) into ids from public.search_sales();
  assert ids[1] = '30000000-0000-0000-0000-000000000007', 'open now first';
  assert ids[2] = '30000000-0000-0000-0000-000000000001' and ids[3] = '30000000-0000-0000-0000-000000000002', 'then soonest';
  assert not ('30000000-0000-0000-0000-000000000003' = any (ids)), 'ended sales are not listed';
  assert not ('30000000-0000-0000-0000-000000000004' = any (ids)), 'drafts are not listed';

  -- Stemming: "chair" finds "chairs"; highlights are searched; typos match by trigram.
  assert (select array_agg(sale_id) from public.search_sales(p_q => 'chair')) = array['30000000-0000-0000-0000-000000000001'::uuid], 'stemmed match';
  assert (select array_agg(sale_id) from public.search_sales(p_q => 'royal doulton')) = array['30000000-0000-0000-0000-000000000001'::uuid], 'highlight match';
  assert (select array_agg(sale_id) from public.search_sales(p_q => 'makita')) = array['30000000-0000-0000-0000-000000000002'::uuid], 'description match';
  assert (select array_agg(sale_id) from public.search_sales(p_q => 'furnture')) = array['30000000-0000-0000-0000-000000000001'::uuid], 'typo match';
  assert (select array_agg(sale_id) from public.search_sales(p_q => 'vinyl')) is null, 'ended sale not found by search';
  assert (select count(*) from public.search_sales(p_q => 'Quokka')) = 0, 'street is not searchable';
  assert (select count(*) from public.search_sales(p_q => 'Smith')) = 0, 'family name is not searchable';

  -- Filters
  assert (select array_agg(sale_id) from public.search_sales(p_from => (now() + interval '10 days')::date, p_to => (now() + interval '10 days')::date))
         = array['30000000-0000-0000-0000-000000000002'::uuid], 'date range';
  assert (select array_agg(sale_id) from public.search_sales(p_open_now => true)) = array['30000000-0000-0000-0000-000000000007'::uuid], 'open now';
  assert (select array_agg(sale_id) from public.search_sales(p_types => '{downsizing}')) = array['30000000-0000-0000-0000-000000000002'::uuid], 'type';
  assert (select array_agg(sale_id) from public.search_sales(p_categories => '{garden,china_glass}') ) @> array['30000000-0000-0000-0000-000000000002'::uuid, '30000000-0000-0000-0000-000000000007'::uuid]
     and (select count(*) from public.search_sales(p_categories => '{garden,china_glass}')) = 2, 'categories (any of)';
  assert (select array_agg(sale_id) from public.search_sales(p_payment => '{card}')) = array['30000000-0000-0000-0000-000000000001'::uuid], 'card accepted';
  assert (select array_agg(sale_id) from public.search_sales(p_payment => '{payid}')) = array['30000000-0000-0000-0000-000000000002'::uuid], 'payid accepted';
  assert (select array_agg(sale_id) from public.search_sales(p_booked_entry => true)) = array['30000000-0000-0000-0000-000000000001'::uuid], 'booked entry';
  assert (select count(*) from public.search_sales(p_walk_ins => true)) = 2, 'walk-ins';
  assert (select array_agg(sale_id) from public.search_sales(p_access => '{wheelchair}')) = array['30000000-0000-0000-0000-000000000007'::uuid], 'access';

  -- Distance from F's address: the fuzzed point is 3 km away, so it's in 5 km, not in... and reported as 3.
  select distance_km into d from public.search_sales(p_lat => -33.8980, p_lng => 151.1790, p_radius_km => 5)
  where sale_id = '30000000-0000-0000-0000-000000000002';
  assert d = 3, format('distance measured from the fuzzed point (got %s)', d);
  -- A 5 km circle around a point 7 km west of the address doesn't reach the fuzzed point (10 km away)...
  assert not exists (
    select 1 from public.search_sales(
      p_lat => extensions.st_y(extensions.st_project('SRID=4326;POINT(151.1790 -33.8980)'::extensions.geography, 7000, radians(270))::extensions.geometry),
      p_lng => extensions.st_x(extensions.st_project('SRID=4326;POINT(151.1790 -33.8980)'::extensions.geography, 7000, radians(270))::extensions.geometry),
      p_radius_km => 5)
    where sale_id = '30000000-0000-0000-0000-000000000002'), 'radius uses the fuzzed point, not the address';
  -- Nearest sort
  assert (select sale_id from public.search_sales(p_lat => -33.8890, p_lng => 151.1250, p_sort => 'nearest') limit 1)
         = '30000000-0000-0000-0000-000000000007', 'nearest first';

  begin
    perform * from public.search_sales(p_lat => -33.9, p_lng => 151.1, p_radius_km => 1);
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'ok - search, filters, sort and distance from the fuzzed point';
end $$;
reset role;

-- ===== Saved sales =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  insert into public.saved_sales (sale_id) values ('30000000-0000-0000-0000-000000000001');
  assert (select user_id from public.saved_sales) = '30000000-0000-0000-0000-0000000000b1', 'user_id defaults to the caller';

  begin
    insert into public.saved_sales (sale_id) values ('30000000-0000-0000-0000-000000000004');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.saved_sales (user_id, sale_id) values ('30000000-0000-0000-0000-0000000000c2', '30000000-0000-0000-0000-000000000002');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - save public sales only, only for yourself';
end $$;
reset role;

update public.app_settings set value = '1' where key = 'saved_sales_free_limit';

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  begin
    insert into public.saved_sales (sale_id) values ('30000000-0000-0000-0000-000000000002');
    raise exception 'expected failure';
  exception when raise_exception then
    assert sqlerrm like 'You can save up to 1 sales%', sqlerrm;
  end;
  raise notice 'ok - free members are limited';
end $$;

-- C can't see B's saved sales.
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.saved_sales) = 0, 'saved sales are private';
  delete from public.saved_sales;
  raise notice 'ok - saved sales are private';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.saved_sales where user_id = '30000000-0000-0000-0000-0000000000b1') = 1, 'C could not delete B''s';
end $$;

-- Founding period on: everyone signed in is paid, so no limit.
update public.app_settings set value = to_jsonb(public.local_today()::text) where key = 'founding_until';
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'founding period (until today, inclusive) makes members paid';
  insert into public.saved_sales (sale_id) values ('30000000-0000-0000-0000-000000000002');
  assert (select count(*) from public.saved_sales) = 2, 'paid members are not limited';
  delete from public.saved_sales where sale_id = '30000000-0000-0000-0000-000000000002';
  assert found, 'members can remove saved sales';
  raise notice 'ok - founding period: paid tier, unlimited saves';
end $$;
reset role;

update public.app_settings set value = to_jsonb((public.local_today() - 1)::text) where key = 'founding_until';
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'founding period over';
  raise notice 'ok - member tier follows founding_until';
end $$;
reset role;

rollback;
