-- Milestone 3: discovery.
-- Public, tier- and time-gated reads of approved sales; search; saved sales.
-- Every table has RLS enabled and its policies defined in this file.
--
-- The `sales`, `sale_days` and `sale_photos` tables stay closed to everyone but the owner and admins.
-- Everyone else reads sales only through `public_sales`, `public_sale_photos()` and `search_sales()`,
-- which decide column by column what the caller may see at this moment.

-- ---------------------------------------------------------------------------
-- Settings added in this milestone (also listed in seed.sql)
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('saved_sales_free_limit', '10'::jsonb),
  ('public_page_days_after_end', '30'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Membership tier of the caller
-- ---------------------------------------------------------------------------
-- 'guest' (signed out), 'free' or 'paid'. Until Milestone 5 adds subscriptions, 'paid' means the
-- founding-member period is running: founding_until (a date) is today or later in the launch city.
-- M5 extends this one function; everything that depends on tier calls it.
create or replace function public.member_tier()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then 'guest'
    when (
      select (s.value #>> '{}')::date >= public.local_today()
      from public.app_settings s
      where s.key = 'founding_until' and jsonb_typeof(s.value) = 'string'
    ) is true then 'paid'
    else 'free'
  end;
$$;

revoke all on function public.member_tier() from public;
grant execute on function public.member_tier() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Full-text search on sales
-- ---------------------------------------------------------------------------
-- array_to_string is only STABLE; text[] -> text is immutable in practice, and generated
-- columns need an immutable expression.
create or replace function public.text_array_to_string(arr text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_to_string(arr, ' '), '');
$$;

alter table public.sales add column search_tsv tsvector generated always as (
  setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A')
  || setweight(to_tsvector('english'::regconfig,
       public.text_array_to_string(highlights) || ' ' || replace(public.text_array_to_string(categories), '_', ' ')), 'B')
  || setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'C')
) stored;

create index sales_search_tsv_idx on public.sales using gin (search_tsv);
create index sales_title_trgm_idx on public.sales using gin (title extensions.gin_trgm_ops);
create index sales_fuzzed_center_idx on public.sales using gist (fuzzed_center);

-- ---------------------------------------------------------------------------
-- public_sales: what the caller may see of each approved sale, right now
-- ---------------------------------------------------------------------------
-- Runs with the view owner's rights (security_invoker off) so it can read the closed tables,
-- and is select-only. Every gated column is computed here and nowhere else.
create view public.public_sales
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
  -- Signed-in members
  case when v.signed_in then s.display_name end as display_name,
  case when v.signed_in then s.house_rules end as house_rules,
  case when v.signed_in then s.wet_weather end as wet_weather,
  case when v.signed_in then extensions.st_y(s.fuzzed_center::extensions.geometry) end as fuzzed_lat,
  case when v.signed_in then extensions.st_x(s.fuzzed_center::extensions.geometry) end as fuzzed_lng,
  case when v.signed_in then ph.cover_path end as cover_path,
  -- Signed-in members, from reveal time until the sale ends
  a.address_visible as address_revealed,
  case when a.address_visible then s.street end as street,
  case when a.address_visible then extensions.st_y(s.location::extensions.geometry) end as lat,
  case when a.address_visible then extensions.st_x(s.location::extensions.geometry) end as lng,
  case when a.address_visible then s.parking_notes end as parking_notes,
  case when a.address_visible then s.access_notes end as access_notes,
  case when a.address_visible then s.large_item_pickup end as large_item_pickup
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
    -- Members' hour exists when the first day has booked entry.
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
where s.status in ('scheduled', 'live', 'ended')
  and s.published_at is not null
  and s.slug is not null
  and d.first_opens_at is not null
  and d.last_closes_at > now() - make_interval(days => coalesce(
        (select (value #>> '{}')::int from public.app_settings where key = 'public_page_days_after_end'), 30));

comment on view public.public_sales is
  'Approved sales as the caller may see them now. Street, exact point and location-hinting notes only for signed-in users from reveal_at until the sale ends.';

revoke all on public.public_sales from public, anon, authenticated;
grant select on public.public_sales to anon, authenticated, service_role;

-- Is this sale publicly listed (in any phase)? Used by policies and functions below.
create or replace function public.is_public_sale(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.public_sales where id = p_sale_id);
$$;

revoke all on function public.is_public_sale(uuid) from public;
grant execute on function public.is_public_sale(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Photos of a public sale: signed-in members only. Guests get nothing here; the app shows them
-- a blurred thumbnail it makes itself.
-- ---------------------------------------------------------------------------
create or replace function public.public_sale_photos(p_sale_id uuid)
returns table (id uuid, storage_path text, width int, height int, alt_text text, is_cover boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.storage_path, p.width, p.height, p.alt_text, p.id = s.cover_photo_id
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
-- Search
-- ---------------------------------------------------------------------------
-- Returns matching sale ids in order, with distance (whole km, measured from the fuzzed point,
-- never the address) and a text rank. The app reads the rows themselves from public_sales.
create or replace function public.search_sales(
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
  p_offset int default 0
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
  if p_sort not in ('soonest', 'nearest', 'newest') then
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
  order by
    case when p_sort = 'nearest' and origin is not null then extensions.st_distance(s.fuzzed_center, origin) end asc nulls last,
    case when p_sort = 'newest' then v.published_at end desc nulls last,
    -- soonest: sales open now first, then by next opening
    case when v.phase = 'open' then 0 else 1 end,
    v.first_opens_at asc,
    v.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.search_sales(text, date, date, boolean, double precision, double precision, int,
  text[], text[], text[], boolean, boolean, text[], text, int, int) from public;
grant execute on function public.search_sales(text, date, date, boolean, double precision, double precision, int,
  text[], text[], text[], boolean, boolean, text[], text, int, int) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Saved sales (favourites)
-- ---------------------------------------------------------------------------
create table public.saved_sales (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  sale_id uuid not null references public.sales (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, sale_id)
);

create index saved_sales_sale_idx on public.saved_sales (sale_id);

alter table public.saved_sales enable row level security;

create policy "saved_sales: owner reads" on public.saved_sales for select to authenticated
  using (user_id = (select auth.uid()));
create policy "saved_sales: owner saves public sales" on public.saved_sales for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_public_sale(sale_id));
create policy "saved_sales: owner removes" on public.saved_sales for delete to authenticated
  using (user_id = (select auth.uid()));
-- No update policy: a saved sale is either there or not.

-- Free members may save up to saved_sales_free_limit sales; paid members have no limit.
-- Only sales still listed count, so finished sales don't use up the allowance.
create or replace function public.limit_saved_sales()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int := coalesce((select (value #>> '{}')::int from public.app_settings where key = 'saved_sales_free_limit'), 10);
begin
  -- Security definer, so check the caller via auth.uid(); server jobs (no user) aren't limited.
  if (select auth.uid()) is not null and public.member_tier() <> 'paid' then
    perform pg_advisory_xact_lock(hashtextextended('saved_sales:' || new.user_id::text, 0));
    if (select count(*) from public.saved_sales ss
        join public.public_sales v on v.id = ss.sale_id
        where ss.user_id = new.user_id and v.phase <> 'ended') >= lim then
      raise exception 'You can save up to % sales on a free membership.', lim using errcode = 'P0001', hint = 'saved_sales_limit';
    end if;
  end if;
  return new;
end;
$$;

create trigger limit_saved_sales
  before insert on public.saved_sales
  for each row execute function public.limit_saved_sales();
