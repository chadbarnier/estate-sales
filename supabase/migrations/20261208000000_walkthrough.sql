-- Milestone 4: room walkthrough, standout items, keep list, helpers, pricing questionnaire.
-- Every table has RLS enabled and its policies defined in this file.
--
-- Who sees what:
--   * The family (owner + active helpers) and admins read the tables through RLS.
--   * Everyone else reads only through public_items, public_item_photos(), public_rooms(),
--     public_catalogue_summary(), search_items() and the extended public_sales.
--   * Keep items (status 'keep') are never returned by any of those. The only thing buyers see
--     of a not-for-sale entry is `public_label`, the words the seller typed for buyers.

-- ---------------------------------------------------------------------------
-- Settings added in this milestone (also listed in seed.sql)
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('catalogue_max_items', '500'::jsonb),
  ('helper_invite_days', '14'::jsonb),
  ('helpers_max', '10'::jsonb),
  ('min_listing_photos', '5'::jsonb),
  ('min_listing_rooms', '2'::jsonb)
on conflict (key) do nothing;

create or replace function public.setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key and jsonb_typeof(value) = 'number'), p_default);
$$;

revoke all on function public.setting_int(text, int) from public;
grant execute on function public.setting_int(text, int) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create table public.sale_helpers (
  sale_id uuid not null references public.sales (id) on delete cascade,
  invited_email text not null check (invited_email = lower(invited_email) and invited_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  user_id uuid references public.profiles (id) on delete cascade,
  invited_by uuid references public.profiles (id) on delete set null,
  token_hash text unique,
  expires_at timestamptz,
  status text not null default 'invited' check (status in ('invited', 'active', 'removed')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (sale_id, invited_email),
  check (status <> 'active' or user_id is not null)
);

create index sale_helpers_user_idx on public.sale_helpers (user_id) where status = 'active';

alter table public.sale_helpers enable row level security;

create or replace function public.is_sale_owner(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.sales s where s.id = p_sale_id and s.owner_id = (select auth.uid()));
$$;

create or replace function public.is_sale_helper(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sale_helpers h
    where h.sale_id = p_sale_id and h.status = 'active' and h.user_id = (select auth.uid())
  );
$$;

-- Owner or active helper.
create or replace function public.is_sale_family(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_sale_owner(p_sale_id) or public.is_sale_helper(p_sale_id);
$$;

-- M2 versions checked the owner only. Helpers may edit the listing and its rooms and items too;
-- deleting, submitting and inviting stay with the owner (those check owner_id themselves).
create or replace function public.owns_editable_sale(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sales s
    where s.id = p_sale_id and public.sale_is_editable(s.status)
      and (s.owner_id = (select auth.uid()) or public.is_sale_helper(s.id))
  );
$$;

create or replace function public.can_read_sale(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or public.is_sale_family(p_sale_id);
$$;

revoke all on function public.is_sale_owner(uuid) from public;
revoke all on function public.is_sale_helper(uuid) from public;
revoke all on function public.is_sale_family(uuid) from public;
grant execute on function public.is_sale_owner(uuid) to authenticated, service_role;
grant execute on function public.is_sale_helper(uuid) to authenticated, service_role;
grant execute on function public.is_sale_family(uuid) to authenticated, service_role;

create policy "sales: helpers read" on public.sales for select to authenticated
  using ((select public.is_sale_helper(id)));
create policy "sales: helpers edit editable sales" on public.sales for update to authenticated
  using ((select public.is_sale_helper(id)) and public.sale_is_editable(status))
  with check ((select public.is_sale_helper(id)));
-- protect_sale_columns (M2) already stops anyone but the system changing owner_id or status.

create policy "sale_helpers: family and admins read" on public.sale_helpers for select to authenticated
  using ((select public.can_read_sale(sale_id)));
-- No insert/update/delete policies: invites go through the functions below.

-- The owner invites by email. The app makes a random token, emails it, and passes it here;
-- only its sha256 is stored.
create or replace function public.invite_helper(p_sale_id uuid, p_email text, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  email text := lower(trim(coalesce(p_email, '')));
  owner_email text;
  existing public.sale_helpers;
  n int;
begin
  if not public.is_sale_owner(p_sale_id) then
    raise exception 'Only the person running the sale can invite helpers.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sales where id = p_sale_id and status not in ('ended', 'cancelled', 'rejected')) then
    raise exception 'This sale can''t take new helpers.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_token, '')) < 32 then
    raise exception 'Invalid token.' using errcode = '22023';
  end if;
  select u.email into owner_email from auth.users u where u.id = (select auth.uid());
  if lower(owner_email) = email then
    raise exception 'That''s your own email address.' using errcode = 'P0001', hint = 'own_email';
  end if;

  select * into existing from public.sale_helpers where sale_id = p_sale_id and invited_email = email for update;
  if found and existing.status = 'active' then
    raise exception 'They''re already helping with this sale.' using errcode = 'P0001', hint = 'already_helping';
  end if;
  if not found then
    select count(*) into n from public.sale_helpers where sale_id = p_sale_id and status <> 'removed';
    if n >= public.setting_int('helpers_max', 10) then
      raise exception 'A sale can have up to % helpers.', public.setting_int('helpers_max', 10)
        using errcode = 'P0001', hint = 'helpers_max';
    end if;
  end if;

  insert into public.sale_helpers (sale_id, invited_email, invited_by, token_hash, expires_at, status, user_id, accepted_at)
  values (p_sale_id, email, (select auth.uid()), encode(sha256(convert_to(p_token, 'UTF8')), 'hex'),
          now() + make_interval(days => public.setting_int('helper_invite_days', 14)), 'invited', null, null)
  on conflict (sale_id, invited_email) do update set
    invited_by = excluded.invited_by,
    token_hash = excluded.token_hash,
    expires_at = excluded.expires_at,
    status = 'invited',
    user_id = null,
    accepted_at = null,
    created_at = now();
end;
$$;

-- What the invite page shows before anyone signs in. Only someone holding the token can call it.
create or replace function public.helper_invite_preview(p_token text)
returns table (sale_id uuid, sale_title text, inviter_name text, masked_email text, status text, expired boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select h.sale_id,
    s.title,
    coalesce(nullif(trim(p.display_name), ''), 'The family'),
    left(h.invited_email, 1) || '•••' || substring(h.invited_email from position('@' in h.invited_email)),
    h.status,
    h.expires_at <= now()
  from public.sale_helpers h
  join public.sales s on s.id = h.sale_id
  left join public.profiles p on p.id = h.invited_by
  where h.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

-- The invited person accepts while signed in with the invited email address.
create or replace function public.accept_helper_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.sale_helpers;
  me text;
begin
  if (select auth.uid()) is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  select * into h from public.sale_helpers
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  for update;
  if not found or h.status = 'removed' then
    raise exception 'This invite is no longer valid.' using errcode = 'P0001', hint = 'invalid';
  end if;
  if h.status = 'active' and h.user_id = (select auth.uid()) then
    return h.sale_id;
  end if;
  if h.status <> 'invited' or h.expires_at <= now() then
    raise exception 'This invite has expired.' using errcode = 'P0001', hint = 'expired';
  end if;
  select lower(u.email) into me from auth.users u where u.id = (select auth.uid());
  if me is distinct from h.invited_email then
    raise exception 'This invite was sent to a different email address.' using errcode = 'P0001', hint = 'wrong_email';
  end if;
  if public.is_sale_owner(h.sale_id) then
    raise exception 'You already run this sale.' using errcode = 'P0001', hint = 'own_sale';
  end if;

  update public.sale_helpers set status = 'active', user_id = (select auth.uid()), accepted_at = now(), token_hash = null
  where sale_id = h.sale_id and invited_email = h.invited_email;
  return h.sale_id;
end;
$$;

-- The owner removes anyone; a helper can remove themself.
create or replace function public.remove_helper(p_sale_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.sale_helpers;
begin
  select * into h from public.sale_helpers
  where sale_id = p_sale_id and invited_email = lower(trim(coalesce(p_email, ''))) for update;
  if not found then
    raise exception 'Helper not found.' using errcode = 'P0002';
  end if;
  if not (public.is_sale_owner(p_sale_id) or h.user_id = (select auth.uid())) then
    raise exception 'Only the person running the sale can remove helpers.' using errcode = '42501';
  end if;
  update public.sale_helpers set status = 'removed', token_hash = null
  where sale_id = h.sale_id and invited_email = h.invited_email;
end;
$$;

revoke all on function public.invite_helper(uuid, text, text) from public;
revoke all on function public.helper_invite_preview(text) from public;
revoke all on function public.accept_helper_invite(text) from public;
revoke all on function public.remove_helper(uuid, text) from public;
grant execute on function public.invite_helper(uuid, text, text) to authenticated;
grant execute on function public.helper_invite_preview(text) to anon, authenticated;
grant execute on function public.accept_helper_invite(text) to authenticated;
grant execute on function public.remove_helper(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
create table public.sale_rooms (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  kind text not null check (kind in ('bedroom', 'living', 'dining', 'kitchen', 'laundry', 'study', 'garage', 'shed',
    'outdoor', 'granny_flat', 'storage', 'other')),
  name text not null check (char_length(trim(name)) between 1 and 40),
  sort int not null default 0,
  status text not null default 'todo' check (status in ('todo', 'done', 'nothing_for_sale')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sale_rooms_sale_idx on public.sale_rooms (sale_id, sort);

alter table public.sale_rooms enable row level security;

create policy "sale_rooms: family and admins read" on public.sale_rooms for select to authenticated
  using ((select public.can_read_sale(sale_id)));
create policy "sale_rooms: family inserts" on public.sale_rooms for insert to authenticated
  with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_rooms: family updates" on public.sale_rooms for update to authenticated
  using ((select public.owns_editable_sale(sale_id))) with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_rooms: family deletes" on public.sale_rooms for delete to authenticated
  using ((select public.owns_editable_sale(sale_id)));

create or replace function public.check_sale_room()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.sale_id is distinct from old.sale_id then
    raise exception 'A room can''t move to another sale.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.sale_rooms where sale_id = new.sale_id) >= 30 then
    raise exception 'A sale can have up to 30 rooms.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger check_sale_room
  before insert or update on public.sale_rooms
  for each row execute function public.check_sale_room();

-- Sale photos belong to a room (null for photos added before rooms existed).
alter table public.sale_photos add column room_id uuid references public.sale_rooms (id) on delete set null;
create index sale_photos_room_idx on public.sale_photos (room_id);

create or replace function public.check_photo_room()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.room_id is not null
    and not exists (select 1 from public.sale_rooms r where r.id = new.room_id and r.sale_id = new.sale_id) then
    raise exception 'That room belongs to another sale.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger check_photo_room
  before insert or update of room_id, sale_id on public.sale_photos
  for each row execute function public.check_photo_room();

-- ---------------------------------------------------------------------------
-- Items: standout things (for sale or sold), not-for-sale things (keep), drafts
-- ---------------------------------------------------------------------------
create table public.items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  room_id uuid references public.sale_rooms (id) on delete set null,
  title text check (char_length(title) <= 80),
  description text check (char_length(description) <= 500),
  tag text check (char_length(tag) <= 40),
  category text check (category in (
    'furniture', 'mid_century', 'antiques', 'art', 'china_glass', 'kitchenware', 'tools_workshop', 'garden',
    'books', 'vinyl_music', 'collectables', 'jewellery', 'clothing_textiles', 'electronics', 'appliances',
    'outdoor_camping', 'toys', 'sewing_craft', 'vehicles_trailers', 'other')),
  price_cents int check (price_cents between 0 and 10000000),
  make_offer boolean not null default false,
  condition text check (condition in ('excellent', 'good', 'fair', 'for_parts')),
  dimensions text check (char_length(dimensions) <= 80),
  status text not null default 'draft' check (status in ('draft', 'keep', 'for_sale', 'sold')),
  -- Keep items only. keep_note is for the family; public_label is what the seller chose to tell buyers
  -- ("Sewing machine"), shown as "everything is for sale except …". Null = say nothing.
  keep_note text check (char_length(keep_note) <= 200),
  public_label text check (char_length(public_label) <= 60),
  published_at timestamptz,
  sort int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('english'::regconfig, coalesce(tag, '') || ' ' || replace(coalesce(category, ''), '_', ' ')), 'B')
    || setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'C')
  ) stored
);

create index items_sale_idx on public.items (sale_id, status, sort);
create index items_room_idx on public.items (room_id);
create index items_search_tsv_idx on public.items using gin (search_tsv);
create index items_title_trgm_idx on public.items using gin (title extensions.gin_trgm_ops);

alter table public.items enable row level security;

create policy "items: family and admins read" on public.items for select to authenticated
  using ((select public.can_read_sale(sale_id)));
create policy "items: family inserts" on public.items for insert to authenticated
  with check ((select public.owns_editable_sale(sale_id)));
create policy "items: family updates" on public.items for update to authenticated
  using ((select public.owns_editable_sale(sale_id))) with check ((select public.owns_editable_sale(sale_id)));
create policy "items: family deletes" on public.items for delete to authenticated
  using ((select public.owns_editable_sale(sale_id)));

create or replace function public.protect_item_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.title := nullif(trim(new.title), '');
  new.public_label := nullif(trim(new.public_label), '');

  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.created_by := (select auth.uid());
      new.created_at := now();
      new.published_at := null;
    elsif new.sale_id is distinct from old.sale_id
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
      or new.published_at is distinct from old.published_at then
      raise exception 'This can''t be changed directly.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT'
    and (select count(*) from public.items where sale_id = new.sale_id) >= public.setting_int('catalogue_max_items', 500) then
    raise exception 'A sale can have up to % items.', public.setting_int('catalogue_max_items', 500) using errcode = '22023';
  end if;

  if new.room_id is not null
    and not exists (select 1 from public.sale_rooms r where r.id = new.room_id and r.sale_id = new.sale_id) then
    raise exception 'That room belongs to another sale.' using errcode = '22023';
  end if;

  if new.status in ('for_sale', 'sold') then
    if new.title is null or new.category is null then
      raise exception 'Give it a name and a category before it goes on sale.' using errcode = '22023';
    end if;
    -- First time on sale. Never moves after that, so the catalogue window can't be gamed.
    new.published_at := coalesce(new.published_at, now());
  end if;
  if new.status <> 'keep' then
    new.public_label := null;
  end if;

  return new;
end;
$$;

create trigger protect_item_columns
  before insert or update on public.items
  for each row execute function public.protect_item_columns();

-- ---------------------------------------------------------------------------
-- Item photos (same private bucket as sale photos; only the server writes it)
-- ---------------------------------------------------------------------------
create table public.item_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  storage_path text not null unique,
  thumb_path text not null unique,
  width int not null check (width > 0),
  height int not null check (height > 0),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create index item_photos_item_idx on public.item_photos (item_id, sort);

alter table public.item_photos enable row level security;

create or replace function public.item_sale_id(p_item_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sale_id from public.items where id = p_item_id;
$$;

revoke all on function public.item_sale_id(uuid) from public;
grant execute on function public.item_sale_id(uuid) to authenticated, service_role;

create policy "item_photos: family and admins read" on public.item_photos for select to authenticated
  using ((select public.can_read_sale(public.item_sale_id(item_id))));
create policy "item_photos: family inserts" on public.item_photos for insert to authenticated
  with check ((select public.owns_editable_sale(public.item_sale_id(item_id))));
create policy "item_photos: family updates" on public.item_photos for update to authenticated
  using ((select public.owns_editable_sale(public.item_sale_id(item_id))))
  with check ((select public.owns_editable_sale(public.item_sale_id(item_id))));
create policy "item_photos: family deletes" on public.item_photos for delete to authenticated
  using ((select public.owns_editable_sale(public.item_sale_id(item_id))));

create or replace function public.limit_item_photos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.item_id is distinct from old.item_id then
    raise exception 'A photo can''t move to another item.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.item_photos where item_id = new.item_id) >= 6 then
    raise exception 'An item can have up to 6 photos.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger limit_item_photos
  before insert or update on public.item_photos
  for each row execute function public.limit_item_photos();

-- ---------------------------------------------------------------------------
-- Pricing questionnaire
-- ---------------------------------------------------------------------------
alter table public.sales
  add column offers_welcome boolean not null default false,
  add column price_cap_cents int check (price_cap_cents between 100 and 10000000),
  add column bundle_deals boolean not null default false,
  add column last_hour_discount_pct int not null default 0 check (last_hour_discount_pct between 0 and 90),
  add column fill_a_bag_cents int check (fill_a_bag_cents between 100 and 100000);

-- 'offers_welcome' was a pricing style; it's now a flag on 'priced'.
alter table public.sales drop constraint if exists sales_pricing_style_check;
update public.sales set pricing_style = 'priced', offers_welcome = true where pricing_style = 'offers_welcome';
alter table public.sales add constraint sales_pricing_style_check
  check (pricing_style in ('priced', 'everything_must_go', 'price_cap', 'make_offer'));

-- ---------------------------------------------------------------------------
-- Submit check: 5 photos across 2 rooms; a price cap needs an amount
-- ---------------------------------------------------------------------------
create or replace function public.sale_missing_fields(p_sale_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.sales;
  missing text[] := '{}';
  n_days int;
  n_past int;
  n_photos int;
  n_rooms int;
begin
  select * into s from public.sales where id = p_sale_id;
  if not found then
    return array['sale'];
  end if;

  if coalesce(trim(s.title), '') = '' then missing := array_append(missing, 'title'); end if;
  if s.sale_type is null then missing := array_append(missing, 'sale_type'); end if;
  if coalesce(trim(s.description), '') = '' then missing := array_append(missing, 'description'); end if;
  if cardinality(s.categories) = 0 then missing := array_append(missing, 'categories'); end if;

  select count(*), count(*) filter (where day_date < public.local_today(s.timezone))
    into n_days, n_past from public.sale_days where sale_id = p_sale_id;
  if n_days = 0 or n_days > 4 then missing := array_append(missing, 'days'); end if;
  if n_past > 0 then missing := array_append(missing, 'days_in_past'); end if;

  if s.location is null or coalesce(s.street, '') = '' or coalesce(s.suburb, '') = ''
    or s.state is null or s.postcode is null then
    missing := array_append(missing, 'address');
  end if;

  select count(*), count(distinct room_id) into n_photos, n_rooms from public.sale_photos where sale_id = p_sale_id;
  if n_photos < public.setting_int('min_listing_photos', 5) then missing := array_append(missing, 'photos'); end if;
  if n_rooms < public.setting_int('min_listing_rooms', 2) then missing := array_append(missing, 'photo_rooms'); end if;

  if cardinality(s.payment_methods) = 0 then missing := array_append(missing, 'payment_methods'); end if;
  if s.pricing_style is null then missing := array_append(missing, 'pricing_style'); end if;
  if s.pricing_style = 'price_cap' and s.price_cap_cents is null then missing := array_append(missing, 'price_cap'); end if;

  return missing;
end;
$$;

-- ---------------------------------------------------------------------------
-- public_sales: add pricing details and the listed item count (columns appended)
-- ---------------------------------------------------------------------------
-- item_count counts standout items (for sale or sold, with a photo) from the start of the paid
-- window. Never keep items or drafts. Guests see the count and category totals only.
create or replace view public.public_sales
with (security_barrier = true)
as
select
  s.id,
  s.slug,
  s.title,
  s.sale_type,
  s.description,
  s.highlights,
  s.categories,
  s.suburb,
  s.state,
  s.postcode,
  s.timezone,
  s.address_reveal_hours,
  s.payment_methods,
  s.pricing_style,
  s.access_flags,
  s.trailer_needed,
  s.first_hour_minutes,
  s.published_at,
  s.cover_photo_id,
  d.first_day,
  d.last_day,
  d.first_opens_at,
  d.last_closes_at,
  d.days,
  d.members_hour,
  d.booked_entry,
  d.walk_ins,
  ph.photo_count,
  r.reveal_at,
  case
    when now() >= d.last_closes_at then 'ended'
    when d.open_now then 'open'
    when now() < d.first_opens_at then 'upcoming'
    else 'between'
  end as phase,
  coalesce(s.owner_id = (select auth.uid()), false) as is_owner,
  case when v.signed_in then s.display_name end as display_name,
  case when v.signed_in then s.house_rules end as house_rules,
  case when v.signed_in then s.wet_weather end as wet_weather,
  case when v.signed_in then extensions.st_y(s.fuzzed_center::extensions.geometry) end as fuzzed_lat,
  case when v.signed_in then extensions.st_x(s.fuzzed_center::extensions.geometry) end as fuzzed_lng,
  case when v.signed_in then ph.cover_path end as cover_path,
  a.address_visible as address_revealed,
  case when a.address_visible then s.street end as street,
  case when a.address_visible then extensions.st_y(s.location::extensions.geometry) end as lat,
  case when a.address_visible then extensions.st_x(s.location::extensions.geometry) end as lng,
  case when a.address_visible then s.parking_notes end as parking_notes,
  case when a.address_visible then s.access_notes end as access_notes,
  case when a.address_visible then s.large_item_pickup end as large_item_pickup,
  -- M4
  s.offers_welcome,
  s.price_cap_cents,
  s.bundle_deals,
  s.last_hour_discount_pct,
  s.fill_a_bag_cents,
  ic.item_count
from public.sales s
cross join lateral (select (select auth.uid()) is not null as signed_in) v
cross join lateral (
  select
    min(sd.day_date) as first_day,
    max(sd.day_date) as last_day,
    min(sd.opens_at) as first_opens_at,
    max(sd.closes_at) as last_closes_at,
    bool_or(now() >= sd.opens_at and now() < sd.closes_at) as open_now,
    coalesce(bool_or(sd.slots_enabled), false) as booked_entry,
    coalesce(bool_or(sd.walk_ins), false) as walk_ins,
    coalesce((array_agg(sd.slots_enabled order by sd.day_date))[1], false) as members_hour,
    jsonb_agg(jsonb_build_object(
      'date', sd.day_date,
      'opens_at', sd.opens_at,
      'closes_at', sd.closes_at,
      'discount_pct', sd.discount_pct,
      'slots_enabled', sd.slots_enabled,
      'booked_entry_until', sd.booked_entry_until,
      'walk_ins', sd.walk_ins
    ) order by sd.day_date) as days
  from public.sale_days sd
  where sd.sale_id = s.id
) d
cross join lateral (
  select
    count(*)::int as photo_count,
    (select p2.storage_path from public.sale_photos p2 where p2.id = s.cover_photo_id) as cover_path
  from public.sale_photos p
  where p.sale_id = s.id
) ph
cross join lateral (select d.first_opens_at - make_interval(hours => s.address_reveal_hours) as reveal_at) r
cross join lateral (
  select v.signed_in and now() >= r.reveal_at and now() < d.last_closes_at as address_visible
) a
cross join lateral (
  select count(*)::int as item_count
  from public.items i
  where i.sale_id = s.id
    and i.status in ('for_sale', 'sold')
    and exists (select 1 from public.item_photos ip where ip.item_id = i.id)
    and now() >= greatest(i.published_at, s.published_at,
                          d.first_opens_at - make_interval(days => public.setting_int('paid_catalogue_max_days', 7)))
) ic
where s.status in ('scheduled', 'live', 'ended')
  and s.published_at is not null
  and s.slug is not null
  and d.first_opens_at is not null
  and d.last_closes_at > now() - make_interval(days => public.setting_int('public_page_days_after_end', 30));

revoke all on public.public_sales from public, anon, authenticated;
grant select on public.public_sales to anon, authenticated, service_role;

-- Photos of a public sale, now with their room. Signed-in members only, as before.
drop function public.public_sale_photos(uuid);
create function public.public_sale_photos(p_sale_id uuid)
returns table (id uuid, storage_path text, width int, height int, alt_text text, is_cover boolean, room_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.storage_path, p.width, p.height, p.alt_text, p.id = s.cover_photo_id, p.room_id
  from public.sale_photos p
  join public.sales s on s.id = p.sale_id
  where p.sale_id = p_sale_id
    and (select auth.uid()) is not null
    and public.is_public_sale(p_sale_id)
  order by (p.id = s.cover_photo_id) desc nulls last, p.sort, p.created_at;
$$;

revoke all on function public.public_sale_photos(uuid) from public;
grant execute on function public.public_sale_photos(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Rooms of a public sale, for everyone: names and what's not for sale (public labels only)
-- ---------------------------------------------------------------------------
create or replace function public.public_rooms(p_sale_id uuid)
returns table (id uuid, name text, kind text, sort int, photo_count int, not_for_sale text[])
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.name, r.kind, r.sort,
    (select count(*)::int from public.sale_photos p where p.room_id = r.id),
    coalesce((select array_agg(i.public_label order by i.sort, i.created_at)
              from public.items i
              where i.room_id = r.id and i.status = 'keep' and i.public_label is not null), '{}')
  from public.sale_rooms r
  where r.sale_id = p_sale_id
    and public.is_public_sale(p_sale_id)
    and r.status <> 'nothing_for_sale'
    and (exists (select 1 from public.sale_photos p where p.room_id = r.id)
         or exists (select 1 from public.items i where i.room_id = r.id and i.status = 'keep' and i.public_label is not null))
  order by r.sort, r.created_at;
$$;

revoke all on function public.public_rooms(uuid) from public;
grant execute on function public.public_rooms(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- public_items: standout items the caller may see right now
-- ---------------------------------------------------------------------------
-- Paid members: from the item's publish time, but not before opening − paid_catalogue_max_days.
-- Free members: from opening − catalogue_public_hours. Guests: never (count and categories only).
-- Only 'for_sale' and 'sold' items with at least one photo; never 'keep' or 'draft'.
create view public.public_items
with (security_barrier = true)
as
select
  i.id,
  i.sale_id,
  i.room_id,
  r.name as room_name,
  i.title,
  i.description,
  i.category,
  i.tag,
  i.price_cents,
  i.make_offer,
  i.condition,
  i.dimensions,
  i.status = 'sold' as sold,
  i.sort,
  w.paid_from as listed_at,
  (select ip.thumb_path from public.item_photos ip where ip.item_id = i.id order by ip.sort, ip.created_at limit 1) as thumb_path,
  (select count(*)::int from public.item_photos ip where ip.item_id = i.id) as photo_count
from public.items i
join public.public_sales v on v.id = i.sale_id
left join public.sale_rooms r on r.id = i.room_id
cross join lateral (select public.member_tier() as tier) t
cross join lateral (
  select
    greatest(i.published_at, v.published_at,
             v.first_opens_at - make_interval(days => public.setting_int('paid_catalogue_max_days', 7))) as paid_from,
    greatest(i.published_at, v.published_at,
             v.first_opens_at - make_interval(hours => public.setting_int('catalogue_public_hours', 48))) as free_from
) w
where i.status in ('for_sale', 'sold')
  and exists (select 1 from public.item_photos ip where ip.item_id = i.id)
  and ((t.tier = 'paid' and now() >= w.paid_from)
       or (t.tier = 'free' and now() >= w.free_from));

comment on view public.public_items is
  'Standout items the caller may see now: paid members from publish (at most paid_catalogue_max_days before opening), free members from catalogue_public_hours before opening, guests never. Keep and draft items never.';

revoke all on public.public_items from public, anon, authenticated;
grant select on public.public_items to anon, authenticated, service_role;

create or replace function public.public_item_photos(p_item_id uuid)
returns table (id uuid, storage_path text, thumb_path text, width int, height int)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.storage_path, p.thumb_path, p.width, p.height
  from public.item_photos p
  where p.item_id = p_item_id
    and exists (select 1 from public.public_items v where v.id = p_item_id)
  order by p.sort, p.created_at;
$$;

revoke all on function public.public_item_photos(uuid) from public;
grant execute on function public.public_item_photos(uuid) to anon, authenticated, service_role;

-- Count and category totals of listed standout items, for everyone (guests included).
create or replace function public.public_catalogue_summary(p_sale_id uuid)
returns table (category text, item_count int)
language sql
stable
security definer
set search_path = ''
as $$
  select i.category, count(*)::int
  from public.items i
  join public.public_sales v on v.id = i.sale_id
  where i.sale_id = p_sale_id
    and i.status in ('for_sale', 'sold')
    and exists (select 1 from public.item_photos ip where ip.item_id = i.id)
    and now() >= greatest(i.published_at, v.published_at,
                          v.first_opens_at - make_interval(days => public.setting_int('paid_catalogue_max_days', 7)))
  group by i.category
  order by count(*) desc, i.category;
$$;

revoke all on function public.public_catalogue_summary(uuid) from public;
grant execute on function public.public_catalogue_summary(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Item search across sales: paid members only
-- ---------------------------------------------------------------------------
create or replace function public.search_items(
  p_q text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km int default null,
  p_categories text[] default null,
  p_limit int default 24,
  p_offset int default 0
)
returns table (item_id uuid, sale_id uuid, distance_km int, rank real)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := nullif(trim(left(coalesce(p_q, ''), 100)), '');
  tsq tsquery;
  origin extensions.geography;
begin
  if public.member_tier() <> 'paid' then
    return;
  end if;
  if q is null and (p_categories is null or cardinality(p_categories) = 0) then
    return;
  end if;
  if p_radius_km is not null and p_radius_km not in (5, 10, 25, 50) then
    raise exception 'Distance must be 5, 10, 25 or 50 km.' using errcode = '22023';
  end if;
  if p_lat is not null and p_lng is not null then
    if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      raise exception 'Invalid location.' using errcode = '22023';
    end if;
    origin := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;
  if q is not null then
    tsq := websearch_to_tsquery('english'::regconfig, q);
  end if;

  return query
  select
    pi.id,
    pi.sale_id,
    case when origin is not null then round(extensions.st_distance(s.fuzzed_center, origin) / 1000.0)::int end,
    case when q is null then 0::real
      else (coalesce(ts_rank(i.search_tsv, tsq), 0) + extensions.word_similarity(q, coalesce(i.title, '')))::real
    end as r
  from public.public_items pi
  join public.items i on i.id = pi.id
  join public.sales s on s.id = pi.sale_id
  join public.public_sales v on v.id = pi.sale_id
  where v.phase <> 'ended'
    and not pi.sold
    and (q is null or i.search_tsv @@ tsq or extensions.word_similarity(q, coalesce(i.title, '')) >= 0.5)
    and (p_categories is null or cardinality(p_categories) = 0 or pi.category = any (p_categories))
    and (origin is null or p_radius_km is null or extensions.st_dwithin(s.fuzzed_center, origin, p_radius_km * 1000.0))
  order by r desc, v.first_opens_at, pi.id
  limit least(greatest(coalesce(p_limit, 24), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.search_items(text, double precision, double precision, int, text[], int, int) from public;
grant execute on function public.search_items(text, double precision, double precision, int, text[], int, int)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- search_sales: "Has standout items" filter and "Most items" sort
-- ---------------------------------------------------------------------------
drop function public.search_sales(text, date, date, boolean, double precision, double precision, int,
  text[], text[], text[], boolean, boolean, text[], text, int, int);

create function public.search_sales(
  p_q text default null,
  p_from date default null,
  p_to date default null,
  p_open_now boolean default false,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km int default null,
  p_types text[] default null,
  p_categories text[] default null,
  p_payment text[] default null,
  p_booked_entry boolean default false,
  p_walk_ins boolean default false,
  p_access text[] default null,
  p_sort text default 'soonest',
  p_limit int default 50,
  p_offset int default 0,
  p_has_items boolean default false
)
returns table (sale_id uuid, distance_km int, rank real)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := nullif(trim(left(coalesce(p_q, ''), 100)), '');
  tsq tsquery;
  origin extensions.geography;
begin
  if p_radius_km is not null and p_radius_km not in (5, 10, 25, 50) then
    raise exception 'Distance must be 5, 10, 25 or 50 km.' using errcode = '22023';
  end if;
  if p_sort not in ('soonest', 'nearest', 'newest', 'most_items') then
    raise exception 'Unknown sort %', p_sort using errcode = '22023';
  end if;
  if p_lat is not null and p_lng is not null then
    if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      raise exception 'Invalid location.' using errcode = '22023';
    end if;
    origin := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;
  if q is not null then
    tsq := websearch_to_tsquery('english'::regconfig, q);
  end if;

  return query
  select
    v.id,
    case when origin is not null then round(extensions.st_distance(s.fuzzed_center, origin) / 1000.0)::int end,
    case when q is null then 0::real
      else (coalesce(ts_rank(s.search_tsv, tsq), 0)
            + extensions.word_similarity(q, coalesce(s.title, '')))::real
    end as r
  from public.public_sales v
  join public.sales s on s.id = v.id
  where v.phase <> 'ended'
    and (q is null
         or s.search_tsv @@ tsq
         or extensions.word_similarity(q, coalesce(s.title, '') || ' ' || public.text_array_to_string(s.highlights)) >= 0.5)
    and (p_from is null or exists (
          select 1 from public.sale_days sd
          where sd.sale_id = v.id and sd.day_date between p_from and coalesce(p_to, p_from)))
    and (not p_open_now or v.phase = 'open')
    and (origin is null or p_radius_km is null
         or extensions.st_dwithin(s.fuzzed_center, origin, p_radius_km * 1000.0))
    and (p_types is null or cardinality(p_types) = 0 or v.sale_type = any (p_types))
    and (p_categories is null or cardinality(p_categories) = 0 or v.categories && p_categories)
    and (p_payment is null or cardinality(p_payment) = 0 or v.payment_methods @> p_payment)
    and (not p_booked_entry or v.booked_entry)
    and (not p_walk_ins or v.walk_ins)
    and (p_access is null or cardinality(p_access) = 0 or v.access_flags @> p_access)
    and (not coalesce(p_has_items, false) or v.item_count > 0)
  order by
    case when p_sort = 'nearest' and origin is not null then extensions.st_distance(s.fuzzed_center, origin) end asc nulls last,
    case when p_sort = 'newest' then v.published_at end desc nulls last,
    case when p_sort = 'most_items' then v.item_count end desc nulls last,
    case when v.phase = 'open' then 0 else 1 end,
    v.first_opens_at asc,
    v.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.search_sales(text, date, date, boolean, double precision, double precision, int,
  text[], text[], text[], boolean, boolean, text[], text, int, int, boolean) from public;
grant execute on function public.search_sales(text, date, date, boolean, double precision, double precision, int,
  text[], text[], text[], boolean, boolean, text[], text, int, int, boolean) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Day discounts now live in the Pricing step: saving dates keeps them unless given
-- ---------------------------------------------------------------------------
create or replace function public.save_sale_days(p_sale_id uuid, p_days jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  tz text;
  first_date date;
  d jsonb;
  v_date date;
  v_open timestamptz;
  v_close timestamptz;
begin
  if not public.owns_editable_sale(p_sale_id) then
    raise exception 'You can''t change this sale right now.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) not between 1 and 4 then
    raise exception 'A sale has one to four days.' using errcode = '22023';
  end if;

  select timezone into tz from public.sales where id = p_sale_id;
  select min((x ->> 'date')::date) into first_date from jsonb_array_elements(p_days) x;

  delete from public.sale_days
  where sale_id = p_sale_id
    and day_date not in (select (x ->> 'date')::date from jsonb_array_elements(p_days) x);

  for d in select * from jsonb_array_elements(p_days) loop
    v_date := (d ->> 'date')::date;
    v_open := (v_date + (d ->> 'open')::time) at time zone tz;
    v_close := (v_date + (d ->> 'close')::time) at time zone tz;

    insert into public.sale_days (sale_id, day_date, opens_at, closes_at, discount_pct, slots_enabled, booked_entry_until)
    values (
      p_sale_id, v_date, v_open, v_close, coalesce((d ->> 'discount_pct')::int, 0),
      v_date = first_date,
      least(v_open + interval '2 hours', v_close)
    )
    on conflict (sale_id, day_date) do update set
      opens_at = excluded.opens_at,
      closes_at = excluded.closes_at,
      discount_pct = case when d ? 'discount_pct' then excluded.discount_pct else public.sale_days.discount_pct end,
      booked_entry_until = case
        when public.sale_days.booked_entry_until is null then null
        else least(greatest(public.sale_days.booked_entry_until - public.sale_days.opens_at, interval '30 minutes') + excluded.opens_at, excluded.closes_at)
      end;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What a family member needs to know about the sale they're working on, without reading the
-- owner's private onboarding answers: the tone of copy to use and who runs the sale.
-- ---------------------------------------------------------------------------
create or replace function public.sale_family_info(p_sale_id uuid)
returns table (is_owner boolean, seller_mode text, owner_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.owner_id = (select auth.uid()),
    coalesce(sp.seller_mode, 'standard'),
    coalesce(nullif(trim(p.display_name), ''), 'The person running the sale')
  from public.sales s
  left join public.seller_profiles sp on sp.user_id = s.owner_id
  left join public.profiles p on p.id = s.owner_id
  where s.id = p_sale_id and public.can_read_sale(p_sale_id);
$$;

revoke all on function public.sale_family_info(uuid) from public;
grant execute on function public.sale_family_info(uuid) to authenticated;
