-- What the buyer screens read (my_bookings, my_waitlist), "I can't make it today", email claiming, and the
-- capacity-aware booked-entry filter. No new tables, so no new RLS.

create or replace function public.my_bookings(p_now timestamptz default now())
returns table (
  id uuid, sale_id uuid, sale_title text, sale_slug text, display_name text, suburb text, timezone text,
  status text, code text, party_size int, cancel_reason text, tentative_until timestamptz,
  slot_id uuid, starts_at timestamptz, ends_at timestamptz, members_only boolean,
  previous_starts_at timestamptz, sale_day_id uuid, day_date date, opens_at timestamptz, closes_at timestamptz,
  doors_open_at timestamptz, delay_minutes int, delay_mode text, walk_ins_from timestamptz,
  checkin_opens_at timestamptz, checked_in_at timestamptz, delay_notice_id uuid, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.sale_id, s.title, s.slug, s.display_name, s.suburb, s.timezone,
    b.status, b.code, b.party_size, b.cancel_reason, b.tentative_until,
    sl.id, sl.starts_at, public.slot_ends(sl), sl.members_only,
    prev.starts_at, sd.id, sd.day_date, sd.opens_at, sd.closes_at,
    sd.doors_open_at, sd.delay_minutes, sd.delay_mode,
    case when sd.walk_ins then coalesce(case when sd.slots_enabled then sd.booked_entry_until end, sd.opens_at) end,
    sl.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30)),
    b.checked_in_at,
    (select n.id from public.notifications n
     where n.user_id = b.user_id and n.type = 'sale_delayed' and n.channel = 'in_app' and n.read_at is null
       and n.payload ->> 'booking_id' = b.id::text
     order by n.created_at desc limit 1),
    b.created_at
  from public.bookings b
  join public.sales s on s.id = b.sale_id
  left join public.slots sl on sl.id = coalesce(b.slot_id, b.previous_slot_id)
  left join public.slots prev on prev.id = b.previous_slot_id and b.slot_id is not null
  left join public.sale_days sd on sd.id = sl.sale_day_id
  where b.user_id = (select auth.uid())
  order by sl.starts_at nulls last, b.created_at;
$$;

revoke all on function public.my_bookings(timestamptz) from public;
grant execute on function public.my_bookings(timestamptz) to authenticated;

create or replace function public.my_waitlist()
returns table (
  id uuid, sale_id uuid, sale_title text, sale_slug text, display_name text, suburb text, timezone text,
  sale_day_id uuid, day_date date, status text, party_size int, line_position int,
  slot_id uuid, offer_starts_at timestamptz, offer_expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.sale_id, s.title, s.slug, s.display_name, s.suburb, s.timezone,
    w.sale_day_id, sd.day_date, w.status, w.party_size,
    (select count(*) + 1 from public.waitlist o where o.sale_day_id = w.sale_day_id
       and o.status in ('waiting', 'offered') and o.created_at < w.created_at)::int,
    w.slot_id, sl.starts_at, w.offer_expires_at
  from public.waitlist w
  join public.sales s on s.id = w.sale_id
  join public.sale_days sd on sd.id = w.sale_day_id
  left join public.slots sl on sl.id = w.slot_id
  where w.user_id = (select auth.uid()) and w.status in ('waiting', 'offered')
  order by w.created_at;
$$;

revoke all on function public.my_waitlist() from public;
grant execute on function public.my_waitlist() to authenticated;

-- "I can't make it today" (115): from the ticket, any time before the day closes, including after the
-- time has passed or after being marked absent. It never counts as a missed booking.
create or replace function public.cant_make_it_today(p_booking_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b public.bookings;
  day public.sale_days;
begin
  p_now := public.trusted_now(p_now);
  select * into b from public.bookings where id = p_booking_id and user_id = uid for update;
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status not in ('booked', 'checked_in', 'absent', 'missed', 'tentative') then
    raise exception 'This booking can''t be changed now.' using errcode = 'P0001';
  end if;
  select sd.* into day from public.sale_days sd join public.slots sl on sl.sale_day_id = sd.id where sl.id = b.slot_id;
  if p_now >= day.closes_at then
    raise exception 'This sale has finished for the day.' using errcode = 'P0001';
  end if;
  update public.bookings set status = 'cancelled',
    cancel_reason = case when b.status = 'tentative' then 'declined' else 'buyer' end,
    cancelled_at = p_now, tentative_until = null, missed_at = null
  where id = b.id;
  if b.status = 'missed' then
    delete from public.strikes where booking_id = b.id;
    perform public.refresh_booking_standing(uid, p_now, true);
  else
    perform public.offer_freed_places(b.slot_id, p_now);
  end if;
end;
$$;

revoke all on function public.cant_make_it_today(uuid, timestamptz) from public;
grant execute on function public.cant_make_it_today(uuid, timestamptz) to authenticated;

-- Email delivery claims a queued row by moving it to 'sending' before it sends, so two runs of the
-- delivery job never send the same email.
alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('queued', 'sending', 'sent', 'failed', 'logged'));

-- ---------------------------------------------------------------------------
-- Browse: the booked-entry filter only finds sales with a time still free (capacity-aware).
-- Same signature, so existing grants stay.
-- ---------------------------------------------------------------------------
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
    -- "Times still free": booked entry with at least one time still to come that has room.
    and (not p_booked_entry or (v.booked_entry and exists (
          select 1 from public.slots sl
          where sl.sale_id = v.id and sl.ends_at > now() and public.slot_people(sl.id) < sl.capacity)))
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

