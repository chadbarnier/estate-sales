-- Seller profiles, care tasks, sales, days, photos and the review flow.
\set ON_ERROR_STOP 1
begin;

-- Fixtures: seller S (…5e11), other user O (…0be2), admin A (…00ad).
insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-000000005e11', 'seller@test.local'),
  ('20000000-0000-0000-0000-000000000be2', 'other@test.local'),
  ('20000000-0000-0000-0000-0000000000ad', 'admin2@test.local');
update public.profiles set role = 'admin' where id = '20000000-0000-0000-0000-0000000000ad';

-- ===== Seller onboarding and care tasks (as S) =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';

do $$ begin
  insert into public.seller_profiles (user_id, sale_reason, care_card_opt_in, card_recipient_name,
    card_postal_address, loved_one_first_name, seller_mode, marketing_opt_out)
  values ('20000000-0000-0000-0000-000000005e11', 'loss', true, 'Jane Citizen',
    '{"line1":"1 Test St","suburb":"Marrickville","state":"NSW","postcode":"2204"}', 'Margaret', 'standard', false);

  assert (select seller_mode from public.seller_profiles) = 'bereavement', 'mode derived from reason, not client';
  assert (select marketing_opt_out from public.seller_profiles), 'bereavement switches marketing off';
  assert (select count(*) from public.care_tasks) = 0, 'sellers cannot see care tasks';
  raise notice 'ok - bereavement mode derived; care tasks hidden from seller';
end $$;

do $$ begin
  update public.seller_profiles set concierge_requested = true, concierge_preferred_time = 'Weekday mornings';
  assert found, 'seller can update own profile';
end $$;

reset role;
do $$
declare t record;
begin
  select * into t from public.care_tasks
   where seller_id = '20000000-0000-0000-0000-000000005e11' and type = 'condolence_card';
  assert t.status = 'todo', 'condolence card task created';
  assert t.due_date = public.add_business_days(public.local_today(), 3), 'due within 3 business days';
  assert (select count(*) from public.care_tasks
          where seller_id = '20000000-0000-0000-0000-000000005e11' and type = 'concierge_call' and status = 'todo') = 1,
    'concierge call task created';
  raise notice 'ok - condolence card and concierge tasks created';
end $$;

do $$ begin
  assert public.add_business_days('2026-12-04', 3) = '2026-12-09', 'Fri + 3 business days = Wed';
  assert public.add_business_days('2026-12-07', 1) = '2026-12-08', 'Mon + 1 = Tue';
  raise notice 'ok - business days';
end $$;

-- Other user can't see S's private answers.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000000be2","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.seller_profiles) = 0, 'other users cannot read seller profiles';
  raise notice 'ok - seller profiles are private';
end $$;

-- S changes reason: card details are dropped and the open card task cancelled.
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  update public.seller_profiles set sale_reason = 'downsizing';
  assert (select card_postal_address is null and loved_one_first_name is null and seller_mode = 'standard'
          from public.seller_profiles), 'card details cleared when no longer bereaved';
end $$;
reset role;
do $$ begin
  assert (select status from public.care_tasks
          where seller_id = '20000000-0000-0000-0000-000000005e11' and type = 'condolence_card') = 'cancelled',
    'card task cancelled';
  raise notice 'ok - changing reason clears card details and cancels the card';
end $$;

-- ===== Sales (as S) =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';

do $$
declare
  sid uuid;
  f1 extensions.geography;
  f2 extensions.geography;
begin
  insert into public.sales (owner_id, title, status, slug, published_at)
  values ('20000000-0000-0000-0000-000000005e11', 'Full house contents', 'scheduled', 'forged', now())
  returning id into sid;
  assert (select status = 'draft' and slug is null and published_at is null from public.sales where id = sid),
    'new sales are always drafts';

  begin
    update public.sales set status = 'in_review' where id = sid;
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;

  update public.sales set location = 'SRID=4326;POINT(151.1550 -33.9110)', street = '1 Test St',
    suburb = 'Marrickville', state = 'NSW', postcode = '2204' where id = sid;
  select fuzzed_center into f1 from public.sales where id = sid;
  assert f1 is not null, 'fuzzed centre set';
  assert extensions.st_distance(f1, (select location from public.sales where id = sid)) <= 400.5,
    'fuzzed centre within 400 m';

  update public.sales set title = 'Full house contents, tools and china' where id = sid;
  assert (select fuzzed_center from public.sales where id = sid) = f1, 'fuzzed centre stable across edits';

  update public.sales set fuzzed_center = 'SRID=4326;POINT(0 0)' where id = sid;
  assert (select fuzzed_center from public.sales where id = sid) = f1, 'client cannot set the fuzzed centre';

  update public.sales set location = 'SRID=4326;POINT(151.2000 -33.8800)' where id = sid;
  select fuzzed_center into f2 from public.sales where id = sid;
  assert f2 <> f1, 'new address gets a new fuzzed centre';

  perform set_config('test.sale_id', sid::text, true);
  raise notice 'ok - sale status and location fuzzing protected';
end $$;

-- Days: local times converted with the sale's timezone, across daylight saving.
do $$
declare sid uuid := current_setting('test.sale_id')::uuid;
begin
  perform public.save_sale_days(sid, '[
    {"date":"2027-01-09","open":"08:00","close":"15:00","discount_pct":0},
    {"date":"2027-04-04","open":"08:00","close":"14:00","discount_pct":25}]');
  assert (select opens_at from public.sale_days where sale_id = sid and day_date = '2027-01-09')
    = '2027-01-08 21:00:00+00', 'summer time (AEDT, +11)';
  assert (select opens_at from public.sale_days where sale_id = sid and day_date = '2027-04-04')
    = '2027-04-03 22:00:00+00', 'after daylight saving ends (AEST, +10)';
  assert (select slots_enabled from public.sale_days where sale_id = sid and day_date = '2027-01-09'),
    'slots on for day 1';
  assert not (select slots_enabled from public.sale_days where sale_id = sid and day_date = '2027-04-04'),
    'slots off for later days';

  perform public.save_sale_entry(sid, 75, '[{"date":"2027-01-09","slots_enabled":true,"slot_minutes":30,
    "slot_capacity":12,"max_party":2,"booked_minutes":90,"walk_ins":false}]');
  assert (select first_hour_minutes from public.sales where id = sid) = 75, 'first-hour window saved';
  assert (select booked_entry_until - opens_at from public.sale_days where sale_id = sid and day_date = '2027-01-09')
    = interval '90 minutes', 'booked entry window saved';

  -- Re-saving dates keeps entry settings for days that stay.
  perform public.save_sale_days(sid, '[{"date":"2027-01-09","open":"09:00","close":"15:00"}]');
  assert (select count(*) from public.sale_days where sale_id = sid) = 1, 'removed days deleted';
  assert (select slot_minutes = 30 and booked_entry_until - opens_at = interval '90 minutes'
          from public.sale_days where sale_id = sid), 'entry settings kept';

  begin
    perform public.save_sale_days(sid, '[{"date":"2027-01-09","open":"09:00","close":"10:00"},
      {"date":"2027-01-10","open":"09:00","close":"10:00"},{"date":"2027-01-11","open":"09:00","close":"10:00"},
      {"date":"2027-01-12","open":"09:00","close":"10:00"},{"date":"2027-01-13","open":"09:00","close":"10:00"}]');
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'ok - sale days, timezones and entry settings';
end $$;

-- Other user can't see or change S's sale.
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000000be2","role":"authenticated"}';
do $$
declare sid uuid := current_setting('test.sale_id')::uuid;
begin
  assert (select count(*) from public.sales) = 0, 'other users cannot read drafts';
  assert (select count(*) from public.sale_days) = 0, 'or their days';
  begin
    perform public.save_sale_days(sid, '[{"date":"2027-01-09","open":"09:00","close":"10:00"}]');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sale_photos (sale_id, storage_path, width, height) values (sid, 'x/evil.jpg', 1, 1);
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.submit_sale_for_review(sid);
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - other users cannot touch the sale';
end $$;

-- Submit: incomplete, then complete.
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$
declare
  sid uuid := current_setting('test.sale_id')::uuid;
  missing text[];
  d date := public.local_today() + 30;
begin
  missing := public.submit_sale_for_review(sid);
  assert 'photos' = any(missing) and 'description' = any(missing) and 'payment_methods' = any(missing),
    'reports what is missing';
  assert (select status from public.sales where id = sid) = 'draft', 'stays a draft';

  perform public.save_sale_days(sid, jsonb_build_array(jsonb_build_object('date', d, 'open', '08:00', 'close', '15:00')));
  update public.sales set sale_type = 'estate', description = 'Mid-century furniture and tools.',
    categories = '{furniture,tools_workshop}', payment_methods = '{cash,payid}', pricing_style = 'priced'
  where id = sid;
  insert into public.sale_rooms (id, sale_id, kind, name, sort) values
    ('20000000-0000-0000-0000-00000000a001', sid, 'living', 'Lounge', 1),
    ('20000000-0000-0000-0000-00000000a002', sid, 'kitchen', 'Kitchen', 2);
  insert into public.sale_photos (sale_id, storage_path, width, height, sort, room_id)
  select sid, sid || '/' || g || '.jpg', 1600, 1200, g, '20000000-0000-0000-0000-00000000a001'
  from generate_series(1, 5) g;

  -- M4: five photos in one room aren't enough; they must cover two rooms.
  missing := public.submit_sale_for_review(sid);
  assert missing = array['photo_rooms'], 'photos must cover two rooms: ' || missing::text;
  update public.sale_photos set room_id = '20000000-0000-0000-0000-00000000a002'
  where sale_id = sid and sort = 5;

  missing := public.submit_sale_for_review(sid);
  assert cardinality(missing) = 0, 'complete listing submits: ' || missing::text;
  assert (select status = 'in_review' and cover_photo_id is not null from public.sales where id = sid),
    'in review with a cover photo';

  update public.sales set title = 'changed during review' where id = sid;
  assert not found, 'locked while in review';

  begin
    perform public.review_sale(sid, 'approve', null, '{}');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - submit validates and locks the listing';
end $$;
reset role;

-- ===== Admin review =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-0000000000ad","role":"authenticated"}';
do $$
declare
  sid uuid := current_setting('test.sale_id')::uuid;
  all_checks jsonb := '{"real_estate_sale":true,"photos_appropriate":true,"no_personal_info":true,
                        "address_valid":true,"no_prohibited_items":true}';
  s public.sales;
begin
  begin
    perform public.review_sale(sid, 'approve', null, '{"real_estate_sale":true}');
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.review_sale(sid, 'request_changes', '  ', all_checks);
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;

  s := public.review_sale(sid, 'request_changes', 'Please remove the photo with family pictures on the wall.', '{}');
  assert s.status = 'draft' and s.review_message like 'Please remove%', 'changes requested';
  perform set_config('test.admin_done', '1', true);
end $$;

set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$
declare sid uuid := current_setting('test.sale_id')::uuid;
begin
  assert (select count(*) from public.sale_reviews where sale_id = sid) = 1, 'seller can read review history';
  assert cardinality(public.submit_sale_for_review(sid)) = 0, 'resubmitted';
  perform public.withdraw_sale_from_review(sid);
  assert (select status from public.sales where id = sid) = 'draft', 'withdrawn';
  assert cardinality(public.submit_sale_for_review(sid)) = 0, 'resubmitted again';
end $$;

set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-0000000000ad","role":"authenticated"}';
do $$
declare
  sid uuid := current_setting('test.sale_id')::uuid;
  s public.sales;
begin
  s := public.review_sale(sid, 'approve', null, '{"real_estate_sale":true,"photos_appropriate":true,
    "no_personal_info":true,"address_valid":true,"no_prohibited_items":true}');
  assert s.status = 'scheduled' and s.published_at is not null, 'approved';
  assert s.slug like 'full-house-contents-tools-and-china-marrickville-%', 'slug: ' || s.slug;
  assert (select count(*) from public.sale_reviews where sale_id = sid) = 2, 'review history kept';
  assert (select count(*) from public.admin_audit where target = 'sale:' || sid) = 2, 'review decisions audited';
  assert (select count(*) from public.care_tasks) >= 2, 'admin sees care tasks';
  raise notice 'ok - admin review: request changes, resubmit, approve';
end $$;

set local request.jwt.claims = '{"sub":"20000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$
declare
  sid uuid := current_setting('test.sale_id')::uuid;
  sid2 uuid;
begin
  update public.sales set description = 'Updated after approval.' where id = sid;
  assert found, 'approved sales stay editable';
  delete from public.sales where id = sid;
  assert not found, 'approved sales cannot be deleted';

  insert into public.sales (owner_id, title) values ('20000000-0000-0000-0000-000000005e11', 'Second') returning id into sid2;
  insert into public.sale_photos (sale_id, storage_path, width, height)
  select sid2, sid2 || '/' || g || '.jpg', 10, 10 from generate_series(1, 40) g;
  begin
    insert into public.sale_photos (sale_id, storage_path, width, height) values (sid2, sid2 || '/41.jpg', 10, 10);
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;
  delete from public.sales where id = sid2;
  assert found, 'drafts can be deleted';
  raise notice 'ok - editing after approval, deletion rules, 40-photo limit';
end $$;
reset role;

-- Guests see nothing from these tables (public views arrive in Milestone 3).
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert (select count(*) from public.sales) = 0, 'guests: sales';
  assert (select count(*) from public.sale_photos) = 0, 'guests: photos';
  assert (select count(*) from public.seller_profiles) = 0, 'guests: seller profiles';
  assert (select count(*) from public.care_tasks) = 0, 'guests: care tasks';
  assert (select count(*) from public.notifications) = 0, 'guests: notifications';
  raise notice 'ok - guests see none of it';
end $$;
reset role;

rollback;
