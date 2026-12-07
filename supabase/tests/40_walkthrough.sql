-- Milestone 4: helpers, rooms, items, keep list and catalogue windows.
-- now() is fixed for the whole transaction, so window boundaries are tested to the microsecond.
\set ON_ERROR_STOP 1
begin;

-- Fixtures: owner S (…5e11), helper H (…0e1f), stranger X (…0bad), buyer B (…00b1).
insert into auth.users (id, email) values
  ('40000000-0000-0000-0000-000000005e11', 'owner4@test.local'),
  ('40000000-0000-0000-0000-000000000e1f', 'helper4@test.local'),
  ('40000000-0000-0000-0000-000000000bad', 'stranger4@test.local'),
  ('40000000-0000-0000-0000-0000000000b1', 'buyer4@test.local');

-- Sales (as the database owner, like an admin approval):
--   W …0001 public, opens in exactly 48 h      (free window starts now)
--   V …0002 public, opens in 48 h + 1 ms        (free: not yet; paid: yes)
--   U …0003 public, opens in exactly 7 days     (paid window starts now)
--   T …0004 public, opens in 7 days + 1 ms      (paid: not yet)
--   D …0005 draft
do $$
declare
  s uuid := '40000000-0000-0000-0000-000000005e11';
  opens timestamptz;
  i int := 0;
  rec record;
begin
  for rec in select * from (values
      ('40000000-0000-0000-0000-000000000001'::uuid, 'w-sale', interval '48 hours', 'scheduled'),
      ('40000000-0000-0000-0000-000000000002'::uuid, 'v-sale', interval '48 hours 1 millisecond', 'scheduled'),
      ('40000000-0000-0000-0000-000000000003'::uuid, 'u-sale', interval '7 days', 'scheduled'),
      ('40000000-0000-0000-0000-000000000004'::uuid, 't-sale', interval '7 days 1 millisecond', 'scheduled'),
      ('40000000-0000-0000-0000-000000000005'::uuid, null, interval '20 days', 'draft')) x(id, slug, gap, status)
  loop
    i := i + 1;
    opens := now() + rec.gap;
    insert into public.sales (id, owner_id, title, sale_type, description, categories, status, slug, published_at,
      street, suburb, state, postcode, location, payment_methods, pricing_style)
    values (rec.id, s, 'Sale ' || i, 'estate', 'A house of things.', '{furniture}', rec.status, rec.slug,
      case when rec.status = 'scheduled' then now() - interval '10 days' end,
      i || ' Quokka Lane', 'Marrickville', 'NSW', '2204', 'SRID=4326;POINT(151.1550 -33.9110)', '{cash}', 'priced');
    insert into public.sale_days (sale_id, day_date, opens_at, closes_at)
    values (rec.id, opens::date, opens, opens + interval '6 hours');
  end loop;

  insert into public.sale_rooms (id, sale_id, kind, name, sort) values
    ('40000000-0000-0000-0000-00000000a001', '40000000-0000-0000-0000-000000000001', 'living', 'Lounge', 1),
    ('40000000-0000-0000-0000-00000000a002', '40000000-0000-0000-0000-000000000001', 'kitchen', 'Kitchen', 2),
    ('40000000-0000-0000-0000-00000000a003', '40000000-0000-0000-0000-000000000001', 'laundry', 'Laundry', 3);
  update public.sale_rooms set status = 'nothing_for_sale' where id = '40000000-0000-0000-0000-00000000a003';
  insert into public.sale_photos (sale_id, storage_path, width, height, room_id) values
    ('40000000-0000-0000-0000-000000000001', 'w/lounge-1.jpg', 1600, 1200, '40000000-0000-0000-0000-00000000a001'),
    ('40000000-0000-0000-0000-000000000001', 'w/kitchen-1.jpg', 1600, 1200, '40000000-0000-0000-0000-00000000a002'),
    ('40000000-0000-0000-0000-000000000001', 'w/laundry-1.jpg', 1600, 1200, '40000000-0000-0000-0000-00000000a003');

  -- Items on W. i6 is "published" a second from now, so no one may see it yet.
  insert into public.items (id, sale_id, room_id, title, category, status, keep_note, public_label, published_at, price_cents) values
    ('40000000-0000-0000-0000-0000000001a1', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a001',
     'Teak sideboard', 'furniture', 'for_sale', null, null, null, 45000),
    ('40000000-0000-0000-0000-0000000001a2', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a001',
     'Mum''s sewing box', 'sewing_craft', 'keep', 'Sarah wants this', 'Sewing machine', null, null),
    ('40000000-0000-0000-0000-0000000001a3', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a001',
     'Secret draft lamp', 'furniture', 'draft', null, null, null, null),
    ('40000000-0000-0000-0000-0000000001a4', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a002',
     'Photo-less mixer', 'kitchenware', 'for_sale', null, null, null, null),
    ('40000000-0000-0000-0000-0000000001a5', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a002',
     'Crystal decanter', 'china_glass', 'sold', null, null, null, 3500),
    ('40000000-0000-0000-0000-0000000001a6', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a002',
     'Future toaster', 'kitchenware', 'for_sale', null, null, now() + interval '1 second', null),
    ('40000000-0000-0000-0000-0000000002a1', '40000000-0000-0000-0000-000000000002', null,
     'Vinyl collection', 'vinyl_music', 'for_sale', null, null, null, null),
    ('40000000-0000-0000-0000-0000000003a1', '40000000-0000-0000-0000-000000000003', null,
     'Ride-on mower', 'garden', 'for_sale', null, null, null, null),
    ('40000000-0000-0000-0000-0000000004a1', '40000000-0000-0000-0000-000000000004', null,
     'Bench vice', 'tools_workshop', 'for_sale', null, null, null, null);

  insert into public.item_photos (item_id, storage_path, thumb_path, width, height)
  select id, 'items/' || id || '.jpg', 'items/' || id || '-t.jpg', 1600, 1200
  from public.items where id <> '40000000-0000-0000-0000-0000000001a4';

  update public.app_settings set value = 'null'::jsonb where key = 'founding_until';
end $$;

-- ===== Item rules (as the owner) =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$
declare
  it public.items;
begin
  begin
    insert into public.items (sale_id, title, status) values ('40000000-0000-0000-0000-000000000001', 'No category', 'for_sale');
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;

  insert into public.items (sale_id, room_id, title, category, status, published_at)
  values ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000a001', 'Armchair', 'furniture',
          'for_sale', now() - interval '30 days')
  returning * into it;
  assert it.published_at = now(), 'published_at is set by the database, not the client';
  assert it.created_by = '40000000-0000-0000-0000-000000005e11', 'created_by set';

  begin
    update public.items set published_at = now() - interval '30 days' where id = it.id;
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.items set sale_id = '40000000-0000-0000-0000-000000000002' where id = it.id;
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.items (sale_id, room_id, title) values
      ('40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-00000000a001', 'Wrong room');
    raise exception 'expected failure';
  exception when invalid_parameter_value then null;
  end;

  update public.items set status = 'keep', public_label = '  Armchair  ' where id = it.id returning * into it;
  assert it.public_label = 'Armchair', 'public label trimmed';
  update public.items set status = 'for_sale' where id = it.id returning * into it;
  assert it.public_label is null, 'public label only on keep items';
  delete from public.items where id = it.id;

  begin
    update public.sales set pricing_style = 'offers_welcome' where id = '40000000-0000-0000-0000-000000000001';
    raise exception 'expected failure';
  exception when check_violation then null;
  end;
  update public.sales set pricing_style = 'price_cap', price_cap_cents = null where id = '40000000-0000-0000-0000-000000000005';
  assert 'price_cap' = any (public.sale_missing_fields('40000000-0000-0000-0000-000000000005')), 'price cap needs an amount';
  update public.sale_days set discount_pct = 25 where sale_id = '40000000-0000-0000-0000-000000000005';
  perform public.save_sale_days('40000000-0000-0000-0000-000000000005', jsonb_build_array(jsonb_build_object(
    'date', (select day_date from public.sale_days where sale_id = '40000000-0000-0000-0000-000000000005'),
    'open', '09:00', 'close', '15:00')));
  assert (select discount_pct from public.sale_days where sale_id = '40000000-0000-0000-0000-000000000005') = 25,
    'saving dates keeps the discount set in the pricing step';
  raise notice 'ok - item rules and pricing';
end $$;
reset role;

-- ===== Guests =====
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare
  blob text;
begin
  assert (select count(*) from public.public_items) = 0, 'guests see no items';
  assert (select count(*) from public.public_item_photos('40000000-0000-0000-0000-0000000001a1')) = 0, 'guests get no item photos';
  assert (select count(*) from public.search_items('sideboard')) = 0, 'guests cannot search items';
  assert (select item_count from public.public_sales where id = '40000000-0000-0000-0000-000000000001') = 2,
    'count: sideboard and decanter (not keep, draft, photo-less or future)';
  assert (select jsonb_object_agg(category, item_count) from public.public_catalogue_summary('40000000-0000-0000-0000-000000000001'))
    = '{"furniture":1,"china_glass":1}'::jsonb, 'category totals';
  assert (select item_count from public.public_sales where id = '40000000-0000-0000-0000-000000000004') = 0,
    'no count before the paid window';
  assert (select array_agg(name order by sort) from public.public_rooms('40000000-0000-0000-0000-000000000001'))
    = array['Lounge', 'Kitchen'], 'rooms with photos; not the nothing-for-sale room';
  assert (select not_for_sale from public.public_rooms('40000000-0000-0000-0000-000000000001') where name = 'Lounge')
    = array['Sewing machine'], 'public label shown';
  assert (select count(*) from public.public_rooms('40000000-0000-0000-0000-000000000005')) = 0, 'draft rooms hidden';

  blob := concat_ws(' ',
    (select json_agg(r)::text from public.public_rooms('40000000-0000-0000-0000-000000000001') r),
    (select json_agg(r)::text from public.public_catalogue_summary('40000000-0000-0000-0000-000000000001') r),
    (select json_agg(r)::text from public.public_sales r where id = '40000000-0000-0000-0000-000000000001'));
  assert blob not ilike '%Sarah%' and blob not ilike '%sewing box%' and blob not ilike '%Secret draft%',
    'keep notes, keep titles and drafts never leak';
  assert (select count(*) from public.items) = 0 and (select count(*) from public.sale_rooms) = 0
    and (select count(*) from public.item_photos) = 0 and (select count(*) from public.sale_helpers) = 0,
    'tables closed to guests';
  raise notice 'ok - guests: count and categories only';
end $$;
reset role;

-- ===== Free member (founding period off) =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$
declare
  blob text;
begin
  assert public.member_tier() = 'free', 'free tier';
  assert (select array_agg(title order by title) from public.public_items)
    = array['Crystal decanter', 'Teak sideboard'], 'free: W only, exactly at opening − 48 h (not V at 48 h + 1 ms)';
  assert (select sold from public.public_items where title = 'Crystal decanter'), 'sold flag';
  assert (select count(*) from public.public_item_photos('40000000-0000-0000-0000-0000000001a1')) = 1, 'photos of visible items';
  assert (select count(*) from public.public_item_photos('40000000-0000-0000-0000-0000000002a1')) = 0, 'no photos before window';
  assert (select count(*) from public.public_item_photos('40000000-0000-0000-0000-0000000001a2')) = 0, 'never keep photos';
  assert (select count(*) from public.search_items('sideboard')) = 0, 'item search is for paid members';
  assert (select count(*) from public.items) = 0, 'other users cannot read items';
  blob := (select json_agg(r)::text from public.public_items r);
  assert blob not ilike '%Sarah%' and blob not ilike '%sewing%', 'no keep data';
  raise notice 'ok - free members: from opening − 48 h';
end $$;
reset role;

-- ===== Paid member (founding period on) =====
update public.app_settings set value = to_jsonb(public.local_today()::text) where key = 'founding_until';
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$
begin
  assert public.member_tier() = 'paid', 'paid tier';
  assert (select array_agg(title order by title) from public.public_items)
    = array['Crystal decanter', 'Ride-on mower', 'Teak sideboard', 'Vinyl collection'],
    'paid: from publish, at most 7 days before (U exactly at 7 days, not T at 7 days + 1 ms, not the future item)';
  assert (select array_agg(item_id) from public.search_items('sideboard')) = array['40000000-0000-0000-0000-0000000001a1'::uuid],
    'paid item search';
  assert (select count(*) from public.search_items('sewing')) = 0, 'keep items are not searchable';
  assert (select count(*) from public.search_items('decanter')) = 0, 'sold items are not in search';
  assert (select count(*) from public.search_items('secret draft')) = 0, 'drafts are not searchable';
  assert (select array_agg(sale_id) from public.search_sales(p_has_items => true, p_sort => 'most_items'))
    @> array['40000000-0000-0000-0000-000000000001'::uuid], 'has-items filter';
  assert (select (array_agg(sale_id))[1] from public.search_sales(p_sort => 'most_items'))
    = '40000000-0000-0000-0000-000000000001', 'most items first';
  raise notice 'ok - paid members: from publish, up to 7 days before';
end $$;
reset role;
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

-- ===== Helpers =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  insert into public.seller_profiles (user_id, sale_reason, seller_mode) values
    ('40000000-0000-0000-0000-000000005e11', 'loss', 'standard');
  perform public.invite_helper('40000000-0000-0000-0000-000000000001', ' Helper4@Test.local ', repeat('a', 40));
  perform public.invite_helper('40000000-0000-0000-0000-000000000005', 'helper4@test.local', repeat('d', 40));
  perform public.invite_helper('40000000-0000-0000-0000-000000000001', 'late@test.local', repeat('b', 40));
  begin
    perform public.invite_helper('40000000-0000-0000-0000-000000000001', 'owner4@test.local', repeat('c', 40));
    raise exception 'expected failure';
  exception when raise_exception then
    null;
  end;
  assert (select count(*) from public.sale_helpers where sale_id = '40000000-0000-0000-0000-000000000001') = 2, 'two invites';
  assert (select token_hash from public.sale_helpers where invited_email = 'helper4@test.local'
          and sale_id = '40000000-0000-0000-0000-000000000001') <> repeat('a', 40), 'only the hash is stored';
end $$;
reset role;
update public.sale_helpers set expires_at = now() - interval '1 second' where invited_email = 'late@test.local';

-- A stranger can't invite, and can't accept someone else's invite.
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000bad","role":"authenticated"}';
do $$ begin
  begin
    perform public.invite_helper('40000000-0000-0000-0000-000000000001', 'friend@test.local', repeat('e', 40));
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.accept_helper_invite(repeat('a', 40));
    raise exception 'expected failure';
  exception when raise_exception then
    assert sqlerrm like '%different email%', sqlerrm;
  end;
  assert (select masked_email from public.helper_invite_preview(repeat('a', 40))) = 'h•••@test.local', 'masked email';
  assert (select count(*) from public.helper_invite_preview('wrong-token-wrong-token-wrong-token')) = 0, 'bad token';
end $$;
reset role;

-- The helper accepts and can edit the listing, rooms and items, but not delete, submit, invite or read the
-- owner's private onboarding answers.
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000e1f","role":"authenticated"}';
do $$
declare
  n int;
begin
  begin
    perform public.accept_helper_invite(repeat('b', 40));
    raise exception 'expected failure';
  exception when raise_exception then null;
  end;
  assert public.accept_helper_invite(repeat('a', 40)) = '40000000-0000-0000-0000-000000000001', 'accepted';
  assert public.accept_helper_invite(repeat('d', 40)) = '40000000-0000-0000-0000-000000000005', 'accepted draft sale';
  begin
    perform public.accept_helper_invite(repeat('a', 40));
    raise exception 'expected failure';
  exception when raise_exception then null; -- token is used up
  end;

  update public.sales set title = 'Edited by a helper' where id = '40000000-0000-0000-0000-000000000001';
  assert found, 'helper edits the listing';
  begin
    update public.sales set owner_id = '40000000-0000-0000-0000-000000000e1f' where id = '40000000-0000-0000-0000-000000000001';
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  insert into public.sale_rooms (sale_id, kind, name) values ('40000000-0000-0000-0000-000000000001', 'garage', 'Garage');
  insert into public.items (sale_id, title, category, status) values ('40000000-0000-0000-0000-000000000001', 'Toolbox', 'tools_workshop', 'for_sale');
  select count(*) into n from public.items where sale_id = '40000000-0000-0000-0000-000000000001' and status = 'keep';
  assert n = 1, 'helpers see the keep list';
  assert (select keep_note from public.items where id = '40000000-0000-0000-0000-0000000001a2') = 'Sarah wants this', 'and its notes';
  assert (select count(*) from public.sale_helpers where sale_id = '40000000-0000-0000-0000-000000000001') = 2, 'helpers see helpers';

  delete from public.sales where id = '40000000-0000-0000-0000-000000000005';
  assert not found, 'helpers cannot delete a sale';
  begin
    perform public.submit_sale_for_review('40000000-0000-0000-0000-000000000005');
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.invite_helper('40000000-0000-0000-0000-000000000001', 'cousin@test.local', repeat('f', 40));
    raise exception 'expected failure';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.seller_profiles) = 0, 'helpers cannot read the owner''s onboarding answers';
  assert (select seller_mode = 'bereavement' and not is_owner from public.sale_family_info('40000000-0000-0000-0000-000000000001')),
    'helpers get the tone to use, not the answers';
  raise notice 'ok - helpers edit the listing and items, nothing more';
end $$;
reset role;

-- The owner removes the helper; access ends at once.
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000005e11","role":"authenticated"}';
do $$ begin
  perform public.remove_helper('40000000-0000-0000-0000-000000000001', 'helper4@test.local');
end $$;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000e1f","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.items where sale_id = '40000000-0000-0000-0000-000000000001') = 0, 'removed helper sees nothing';
  update public.sales set title = 'x' where id = '40000000-0000-0000-0000-000000000001';
  assert not found, 'removed helper cannot edit';
  assert (select count(*) from public.items where sale_id = '40000000-0000-0000-0000-000000000005') = 0, 'draft sale: no items yet';
  assert (select count(*) from public.sales where id = '40000000-0000-0000-0000-000000000005') = 1, 'still helping the other sale';
  -- A helper can leave on their own.
  perform public.remove_helper('40000000-0000-0000-0000-000000000005', 'helper4@test.local');
  assert (select count(*) from public.sales where id = '40000000-0000-0000-0000-000000000005') = 0, 'left';
  raise notice 'ok - removing a helper ends access';
end $$;
reset role;

-- A stranger never sees the family's tables.
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000bad","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.items) = 0 and (select count(*) from public.sale_rooms) = 0
    and (select count(*) from public.item_photos) = 0 and (select count(*) from public.sale_helpers) = 0, 'closed';
  assert (select count(*) from public.sale_family_info('40000000-0000-0000-0000-000000000001')) = 0, 'no family info';
  insert into public.items (sale_id, title) values ('40000000-0000-0000-0000-000000000001', 'Sneaky');
  raise exception 'expected failure';
exception when insufficient_privilege then
  raise notice 'ok - strangers cannot read or write a family''s items';
end $$;
reset role;

rollback;
