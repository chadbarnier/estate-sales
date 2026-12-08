-- Milestone 6: entry queue.
--
-- Timed entry slots, bookings, waitlist, buyer self check-in, roll call with early birds, door mode
-- with offline sync, walk-in counts, missed bookings ("Keeping your bookings"; the table keeps the
-- spec's internal name `strikes`, decision 86) and address reveal by tier (decision 81).
--
-- Every change of state goes through a security definer function here; clients can only read, and
-- only what RLS allows. Time-based rules take `p_now` (default now()) so tests can fix the clock.
-- Decisions: 81, 85, 86, 90–97.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('booking_open_paid_hours', '72'::jsonb),
  ('booking_open_free_hours', '48'::jsonb),
  ('first_hour_release_hours', '24'::jsonb),
  ('free_address_reveal_hours', '2'::jsonb),
  ('checkin_open_minutes', '30'::jsonb),
  ('missed_booking_limit', '3'::jsonb),
  ('missed_booking_window_days', '90'::jsonb),
  ('booking_pause_days', '30'::jsonb),
  ('waitlist_hold_minutes', '15'::jsonb),
  ('reschedule_warning_bookings', '5'::jsonb),
  ('reschedule_accept_hours', '48'::jsonb)
on conflict (key) do nothing;

-- Notifications written by the database are 'queued' until the app delivers them (email now; push
-- and SMS from M7, decision 92). In-app notices are shown from the table and marked read.
alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('queued', 'sent', 'failed', 'logged'));
create index notifications_queued_idx on public.notifications (created_at) where status = 'queued';

create or replace function public.mark_notification_read(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = coalesce(read_at, now())
  where id = p_id and user_id = (select auth.uid());
$$;

revoke all on function public.mark_notification_read(uuid) from public;
grant execute on function public.mark_notification_read(uuid) to authenticated;

-- Queue one message on several channels. Payload never holds the street address or contact details.
create or replace function public.queue_notification(p_user_id uuid, p_type text, p_payload jsonb, p_channels text[])
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, payload, channel, status)
  select p_user_id, p_type, coalesce(p_payload, '{}'::jsonb), c, 'queued'
  from unnest(p_channels) c;
$$;

revoke all on function public.queue_notification(uuid, text, jsonb, text[]) from public;

-- Only jobs and the service role may set the clock (tests and pg_cron). Inside a security definer
-- function current_user is the owner, so look at the request's role instead.
create or replace function public.trusted_now(p_now timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case
    when coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') in ('', 'service_role')
      then coalesce(p_now, now())
    else now()
  end;
$$;

-- ---------------------------------------------------------------------------
-- Tier of any user (member_tier() only knows the caller). Same rules as member_tier().
-- ---------------------------------------------------------------------------
create or replace function public.member_tier_of(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then 'guest'
    when (
      select (s.value #>> '{}')::date >= public.local_today()
      from public.app_settings s
      where s.key = 'founding_until' and jsonb_typeof(s.value) = 'string'
    ) is true then 'paid'
    when exists (
      select 1 from public.subscriptions sub
      where sub.user_id = p_user_id
        and (
          (sub.status in ('trialing', 'active')
            and not (sub.cancel_at_period_end and sub.current_period_end is not null and sub.current_period_end <= now()))
          or (sub.status = 'past_due' and sub.grace_until > now())
        )
    ) then 'paid'
    else 'free'
  end;
$$;

revoke all on function public.member_tier_of(uuid) from public;

-- ---------------------------------------------------------------------------
-- Address reveal by tier (decision 81)
-- ---------------------------------------------------------------------------
-- Paid members: the seller's reveal time (reveal_at). Free members: free_address_reveal_hours before
-- Day 1 opens. Hidden again once the last day closes (decision 32). New columns are appended so the
-- view keeps its shape: my_reveal_at is when *this caller* sees the address.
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
  ic.item_count,
  -- M6
  r.free_reveal_at,
  case when v.signed_in then r.my_reveal_at end as my_reveal_at
from public.sales s
cross join lateral (select (select auth.uid()) is not null as signed_in, public.member_tier() as tier) v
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
cross join lateral (
  select
    d.first_opens_at - make_interval(hours => s.address_reveal_hours) as reveal_at,
    d.first_opens_at - make_interval(hours => public.setting_int('free_address_reveal_hours', 2)) as free_reveal_at,
    case when v.tier = 'paid'
      then d.first_opens_at - make_interval(hours => s.address_reveal_hours)
      else d.first_opens_at - make_interval(hours => public.setting_int('free_address_reveal_hours', 2))
    end as my_reveal_at
) r
cross join lateral (
  select v.signed_in and now() >= r.my_reveal_at and now() < d.last_closes_at as address_visible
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

comment on view public.public_sales is
  'Approved sales as the caller may see them now. Street, exact point and location-hinting notes for signed-in users from their reveal time (paid: reveal_at; free: free_reveal_at) until the sale ends.';

revoke all on public.public_sales from public, anon, authenticated;
grant select on public.public_sales to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.slots (
  id uuid primary key default gen_random_uuid(),
  sale_day_id uuid not null references public.sale_days (id) on delete cascade,
  sale_id uuid not null references public.sales (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Minutes after the day's opening; used to match times when a sale is rescheduled (decision 93).
  offset_minutes int not null,
  capacity int not null check (capacity between 1 and 40),
  members_only boolean not null default false,
  created_at timestamptz not null default now(),
  unique (sale_day_id, starts_at),
  check (ends_at > starts_at)
);

create index slots_sale_idx on public.slots (sale_id, starts_at);

alter table public.slots enable row level security;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  -- Null only for finished bookings whose slot was removed by a reschedule.
  slot_id uuid references public.slots (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  party_size int not null check (party_size between 1 and 4),
  code text not null check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$'),
  status text not null default 'booked'
    check (status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative', 'cancelled', 'missed')),
  cancel_reason text
    check (cancel_reason in ('buyer', 'walk_ins', 'declined', 'hold_expired', 'sale_changed', 'sale_cancelled')),
  member_at_booking boolean not null default false,
  previous_slot_id uuid references public.slots (id) on delete set null,
  created_at timestamptz not null default now(),
  changed_at timestamptz,
  checked_in_at timestamptz,
  absent_at timestamptz,
  admitted_at timestamptz,
  cancelled_at timestamptz,
  missed_at timestamptz,
  tentative_until timestamptz,
  unique (sale_id, code),
  check ((status = 'cancelled') = (cancel_reason is not null)),
  check (status in ('cancelled', 'missed', 'admitted') or slot_id is not null),
  check (status <> 'tentative' or tentative_until is not null)
);

-- One live booking per person per sale (spec rule 2). Capacity counts people, not bookings.
create unique index bookings_one_per_sale on public.bookings (sale_id, user_id)
  where status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative');
create index bookings_slot_idx on public.bookings (slot_id, status);
create index bookings_user_idx on public.bookings (user_id, created_at desc);

alter table public.bookings enable row level security;

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.slots (id) on delete cascade,
  sale_id uuid not null references public.sales (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  party_size int not null check (party_size between 1 and 4),
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'accepted', 'expired', 'left', 'closed')),
  created_at timestamptz not null default now(),
  offered_at timestamptz,
  offer_expires_at timestamptz,
  check (status <> 'offered' or offer_expires_at is not null)
);

create unique index waitlist_one_per_slot on public.waitlist (slot_id, user_id) where status in ('waiting', 'offered');
create index waitlist_queue_idx on public.waitlist (slot_id, created_at) where status in ('waiting', 'offered');

alter table public.waitlist enable row level security;

create table public.walk_in_counts (
  sale_day_id uuid primary key references public.sale_days (id) on delete cascade,
  count int not null default 0 check (count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.walk_in_counts enable row level security;

-- Missed bookings. Internal name from the spec; buyers never see the word (decision 86).
create table public.strikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  reason text not null default 'missed' check (reason in ('missed')),
  created_at timestamptz not null default now()
);

create index strikes_user_idx on public.strikes (user_id, created_at desc);

alter table public.strikes enable row level security;

-- Door taps, one row per tap made on a phone. The client makes the id, so syncing twice is harmless.
create table public.door_events (
  id uuid primary key,
  sale_day_id uuid not null references public.sale_days (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  slot_id uuid references public.slots (id) on delete set null,
  kind text not null check (kind in ('check_in', 'absent', 'admit', 'walk_in')),
  delta int check (delta between -50 and 50),
  happened_at timestamptz not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  received_at timestamptz not null default now(),
  applied boolean not null default false
);

create index door_events_day_idx on public.door_events (sale_day_id, received_at);

alter table public.door_events enable row level security;

-- ---------------------------------------------------------------------------
-- RLS: reads only. Every write goes through the functions below.
-- ---------------------------------------------------------------------------
create policy "slots: family and admins read" on public.slots for select to authenticated
  using ((select public.is_sale_family(sale_id)) or (select public.is_admin()));

create policy "bookings: own" on public.bookings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "bookings: family and admins read" on public.bookings for select to authenticated
  using ((select public.is_sale_family(sale_id)) or (select public.is_admin()));

create policy "waitlist: own" on public.waitlist for select to authenticated
  using (user_id = (select auth.uid()));
create policy "waitlist: admins read" on public.waitlist for select to authenticated
  using ((select public.is_admin()));

create policy "walk_in_counts: family and admins read" on public.walk_in_counts for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.sale_days sd where sd.id = sale_day_id and public.is_sale_family(sd.sale_id))
  );

create policy "strikes: own" on public.strikes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "strikes: admins read" on public.strikes for select to authenticated
  using ((select public.is_admin()));

create policy "door_events: admins read" on public.door_events for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
-- A 4-character code without look-alikes (no 0/O, 1/I/L), unique within the sale (decision 90).
create or replace function public.new_booking_code(p_sale_id uuid)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into c from generate_series(1, 4);
    exit when not exists (select 1 from public.bookings b where b.sale_id = p_sale_id and b.code = c);
  end loop;
  return c;
end;
$$;

revoke all on function public.new_booking_code(uuid) from public;

-- "Sam R.": first name and last initial, for the door list (spec). Never contact details.
create or replace function public.door_name(p_display_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(trim(p_display_name), '') = '' then 'Guest'
    when array_length(regexp_split_to_array(trim(p_display_name), '\s+'), 1) = 1 then trim(p_display_name)
    else (regexp_split_to_array(trim(p_display_name), '\s+'))[1] || ' '
      || upper(left((regexp_split_to_array(trim(p_display_name), '\s+'))[array_length(regexp_split_to_array(trim(p_display_name), '\s+'), 1)], 1)) || '.'
  end;
$$;

-- People holding places in a slot: live bookings plus waitlist offers still open.
create or replace function public.slot_people(p_slot_id uuid, p_now timestamptz default now())
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum(b.party_size) from public.bookings b
              where b.slot_id = p_slot_id and b.status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative')), 0)::int
    + coalesce((select sum(w.party_size) from public.waitlist w
                where w.slot_id = p_slot_id and w.status = 'offered' and w.offer_expires_at > p_now), 0)::int;
$$;

revoke all on function public.slot_people(uuid, timestamptz) from public;

create or replace function public.sale_first_opens_at(p_sale_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select min(opens_at) from public.sale_days where sale_id = p_sale_id;
$$;

revoke all on function public.sale_first_opens_at(uuid) from public;

-- Why the caller can't book this slot now, or null if they can (ignoring capacity).
-- Rules 1, 3 and 4, plus the booking pause (rule 6) and the slot having ended.
create or replace function public.booking_refusal(p_slot_id uuid, p_tier text, p_user_id uuid, p_now timestamptz default now())
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sl public.slots;
  first_open timestamptz;
  sale_status text;
begin
  select * into sl from public.slots where id = p_slot_id;
  if sl.id is null then return 'not_found'; end if;
  select status into sale_status from public.sales where id = sl.sale_id;
  if sale_status not in ('scheduled', 'live') or not public.is_public_sale(sl.sale_id) then return 'not_open'; end if;
  if p_tier = 'guest' then return 'sign_in'; end if;
  if p_now >= sl.ends_at then return 'ended'; end if;
  if exists (select 1 from public.profiles p where p.id = p_user_id and p.booking_blocked_until > p_now) then
    return 'paused';
  end if;
  first_open := public.sale_first_opens_at(sl.sale_id);
  if p_now < first_open - make_interval(hours => case when p_tier = 'paid'
       then public.setting_int('booking_open_paid_hours', 72) else public.setting_int('booking_open_free_hours', 48) end) then
    return 'too_early';
  end if;
  if sl.members_only and p_tier <> 'paid'
     and p_now < first_open - make_interval(hours => public.setting_int('first_hour_release_hours', 24)) then
    return 'members_only';
  end if;
  return null;
end;
$$;

revoke all on function public.booking_refusal(uuid, text, uuid, timestamptz) from public;

create or replace function public.refusal_message(p_reason text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'not_found' then 'We couldn''t find that time.'
    when 'not_open' then 'This sale isn''t taking bookings.'
    when 'sign_in' then 'Sign in to book a time.'
    when 'ended' then 'That time has finished.'
    when 'paused' then 'Booking is paused on your account for now. You''re still welcome to walk in.'
    when 'too_early' then 'Booking hasn''t opened for this sale yet.'
    when 'members_only' then 'This time is in members'' hour.'
    when 'full' then 'Sorry, that time is now full.'
    when 'party' then 'That''s more people than this sale allows per booking.'
    else 'Something went wrong. Please try again.'
  end;
$$;

-- ---------------------------------------------------------------------------
-- Offering freed places (decision 92)
-- ---------------------------------------------------------------------------
-- Before "I'm here" opens for a time, a freed place goes to the waitlist, first come first served,
-- to whoever's party fits. After that it's left for early birds at roll call.
create or replace function public.offer_freed_places(p_slot_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sl public.slots;
  free_places int;
  w record;
  sale_title text;
begin
  select * into sl from public.slots where id = p_slot_id for update;
  if sl.id is null then return; end if;
  if p_now >= sl.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30)) then return; end if;

  free_places := sl.capacity - public.slot_people(sl.id, p_now);
  if free_places <= 0 then return; end if;
  select title into sale_title from public.sales where id = sl.sale_id;

  for w in
    select * from public.waitlist
    where slot_id = sl.id and status = 'waiting'
    order by created_at
  loop
    exit when free_places <= 0;
    continue when w.party_size > free_places;
    update public.waitlist set status = 'offered', offered_at = p_now,
      offer_expires_at = p_now + make_interval(mins => public.setting_int('waitlist_hold_minutes', 15))
    where id = w.id;
    free_places := free_places - w.party_size;
    perform public.queue_notification(w.user_id, 'waitlist_offer',
      jsonb_build_object('waitlist_id', w.id, 'sale_id', sl.sale_id, 'sale_title', sale_title,
        'starts_at', sl.starts_at, 'expires_at', p_now + make_interval(mins => public.setting_int('waitlist_hold_minutes', 15))),
      array['push', 'sms', 'email', 'in_app']);
  end loop;
end;
$$;

revoke all on function public.offer_freed_places(uuid, timestamptz) from public;

-- ---------------------------------------------------------------------------
-- Booking (spec rule 2: one booking per person per sale; changing time is a move)
-- ---------------------------------------------------------------------------
-- Locks the slot row, so concurrent bookings for one slot queue behind each other and capacity is
-- exact (acceptance criterion: 50 concurrent bookings on a 10-person slot make exactly 10).
create or replace function public.book_slot(p_slot_id uuid, p_party_size int, p_now timestamptz default now())
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  tier text := public.member_tier();
  sl public.slots;
  day public.sale_days;
  existing public.bookings;
  own_offer public.waitlist;
  reason text;
  used int;
  result public.bookings;
  old_slot uuid;
  sale_title text;
begin
  p_now := public.trusted_now(p_now);

  select * into sl from public.slots where id = p_slot_id for update;
  reason := public.booking_refusal(p_slot_id, tier, uid, p_now);

  select * into existing from public.bookings
  where sale_id = sl.sale_id and user_id = uid
    and status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative')
  for update;

  -- An open waitlist offer for this slot lets the holder book it even in members' hour release
  -- edge cases; it still needs every other rule.
  select * into own_offer from public.waitlist
  where slot_id = p_slot_id and user_id = uid and status = 'offered' and offer_expires_at > p_now;

  if reason is not null then
    raise exception '%', public.refusal_message(reason) using errcode = 'P0001', hint = reason;
  end if;

  select * into day from public.sale_days where id = sl.sale_day_id;
  if p_party_size is null or p_party_size < 1 or p_party_size > day.max_party then
    raise exception '%', public.refusal_message('party') using errcode = 'P0001', hint = 'party';
  end if;

  if existing.id is not null and existing.status = 'admitted' then
    raise exception 'You''ve already been let in to this sale.' using errcode = 'P0001', hint = 'admitted';
  end if;

  used := public.slot_people(sl.id, p_now)
    - case when existing.slot_id = sl.id then existing.party_size else 0 end
    - coalesce(own_offer.party_size, 0);
  if used + p_party_size > sl.capacity then
    raise exception '%', public.refusal_message('full') using errcode = 'P0001', hint = 'full';
  end if;

  select title into sale_title from public.sales where id = sl.sale_id;

  if existing.id is null then
    insert into public.bookings (sale_id, slot_id, user_id, party_size, code, member_at_booking)
    values (sl.sale_id, sl.id, uid, p_party_size, public.new_booking_code(sl.sale_id), tier = 'paid')
    returning * into result;
    perform public.queue_notification(uid, 'booking_confirmed',
      jsonb_build_object('booking_id', result.id, 'sale_id', sl.sale_id, 'sale_title', sale_title,
        'starts_at', sl.starts_at, 'code', result.code, 'party_size', p_party_size),
      array['email', 'in_app']);
  else
    old_slot := existing.slot_id;
    update public.bookings set
      slot_id = sl.id,
      party_size = p_party_size,
      status = case when old_slot is distinct from sl.id or existing.status = 'tentative' then 'booked' else existing.status end,
      previous_slot_id = case when old_slot is distinct from sl.id then old_slot else previous_slot_id end,
      changed_at = case when old_slot is distinct from sl.id then p_now else changed_at end,
      checked_in_at = case when old_slot is distinct from sl.id then null else checked_in_at end,
      absent_at = case when old_slot is distinct from sl.id then null else absent_at end,
      tentative_until = null,
      member_at_booking = member_at_booking or tier = 'paid'
    where id = existing.id
    returning * into result;
    if old_slot is distinct from sl.id then
      perform public.queue_notification(uid, 'booking_changed',
        jsonb_build_object('booking_id', result.id, 'sale_id', sl.sale_id, 'sale_title', sale_title,
          'starts_at', sl.starts_at, 'code', result.code, 'party_size', p_party_size),
        array['email', 'in_app']);
    end if;
  end if;

  update public.waitlist set status = 'accepted'
  where slot_id = sl.id and user_id = uid and status in ('waiting', 'offered');

  if old_slot is not null and old_slot is distinct from sl.id then
    perform public.offer_freed_places(old_slot, p_now);
  elsif existing.id is not null and existing.party_size > p_party_size then
    perform public.offer_freed_places(sl.id, p_now);
  end if;

  return result;
end;
$$;

revoke all on function public.book_slot(uuid, int, timestamptz) from public;
grant execute on function public.book_slot(uuid, int, timestamptz) to authenticated;

-- "I can't make it" (reason 'buyer') or "Join the walk-ins" (reason 'walk_ins'). Any time before the
-- slot ends, never counted against the buyer (rule 5). Also declines a tentative reschedule.
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default 'buyer', p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b public.bookings;
  sl public.slots;
begin
  p_now := public.trusted_now(p_now);
  if p_reason not in ('buyer', 'walk_ins') then
    raise exception 'Unknown reason.' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = p_booking_id and user_id = uid for update;
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status not in ('booked', 'checked_in', 'absent', 'tentative') then
    raise exception 'This booking can''t be changed now.' using errcode = 'P0001';
  end if;
  select * into sl from public.slots where id = b.slot_id;
  if p_now >= sl.ends_at then
    raise exception 'That time has finished.' using errcode = 'P0001';
  end if;

  update public.bookings set status = 'cancelled',
    cancel_reason = case when b.status = 'tentative' then 'declined' else p_reason end,
    cancelled_at = p_now, tentative_until = null
  where id = b.id;
  perform public.offer_freed_places(b.slot_id, p_now);
end;
$$;

revoke all on function public.cancel_booking(uuid, text, timestamptz) from public;
grant execute on function public.cancel_booking(uuid, text, timestamptz) to authenticated;

-- Keep a tentative time after a reschedule (decision 93).
create or replace function public.accept_tentative_booking(p_booking_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  p_now := public.trusted_now(p_now);
  select * into b from public.bookings where id = p_booking_id and user_id = (select auth.uid()) for update;
  if b.id is null or b.status <> 'tentative' or b.tentative_until <= p_now then
    raise exception 'This time is no longer held for you.' using errcode = 'P0001';
  end if;
  update public.bookings set status = 'booked', tentative_until = null where id = b.id;
end;
$$;

revoke all on function public.accept_tentative_booking(uuid, timestamptz) from public;
grant execute on function public.accept_tentative_booking(uuid, timestamptz) to authenticated;

-- "I'm here": from checkin_open_minutes before the slot until it ends (decisions 85, 91). Also works
-- after being marked absent, so someone back from parking the car is called at the next roll call.
create or replace function public.check_in_self(p_booking_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
  sl public.slots;
begin
  p_now := public.trusted_now(p_now);
  select * into b from public.bookings where id = p_booking_id and user_id = (select auth.uid()) for update;
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status = 'checked_in' then return; end if;
  if b.status not in ('booked', 'absent') then
    raise exception 'This booking can''t be checked in.' using errcode = 'P0001';
  end if;
  select * into sl from public.slots where id = b.slot_id;
  if p_now < sl.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30)) then
    raise exception 'You can check in from % minutes before your time.', public.setting_int('checkin_open_minutes', 30)
      using errcode = 'P0001', hint = 'too_early';
  end if;
  if p_now >= sl.ends_at then
    raise exception 'Your time has finished. You''re still welcome to walk in.' using errcode = 'P0001', hint = 'ended';
  end if;
  update public.bookings set status = 'checked_in', checked_in_at = p_now, absent_at = null where id = b.id;
end;
$$;

revoke all on function public.check_in_self(uuid, timestamptz) from public;
grant execute on function public.check_in_self(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Waitlist (rule 7)
-- ---------------------------------------------------------------------------
create or replace function public.join_waitlist(p_slot_id uuid, p_party_size int, p_now timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sl public.slots;
  reason text;
  max_party int;
  wid uuid;
begin
  p_now := public.trusted_now(p_now);
  select * into sl from public.slots where id = p_slot_id;
  reason := public.booking_refusal(p_slot_id, public.member_tier(), uid, p_now);
  if reason is not null then
    raise exception '%', public.refusal_message(reason) using errcode = 'P0001', hint = reason;
  end if;
  select sd.max_party into max_party from public.sale_days sd where sd.id = sl.sale_day_id;
  if p_party_size is null or p_party_size not between 1 and max_party then
    raise exception '%', public.refusal_message('party') using errcode = 'P0001', hint = 'party';
  end if;
  if exists (select 1 from public.bookings b where b.slot_id = sl.id and b.user_id = uid
             and b.status in ('booked', 'checked_in', 'absent', 'tentative')) then
    raise exception 'You''re already booked at this time.' using errcode = 'P0001', hint = 'booked';
  end if;
  if public.slot_people(sl.id, p_now) + p_party_size <= sl.capacity then
    raise exception 'There''s room at this time, so you can book it now.' using errcode = 'P0001', hint = 'has_room';
  end if;
  insert into public.waitlist (slot_id, sale_id, user_id, party_size)
  values (sl.id, sl.sale_id, uid, p_party_size)
  on conflict (slot_id, user_id) where status in ('waiting', 'offered') do update set party_size = excluded.party_size
  returning id into wid;
  return wid;
end;
$$;

revoke all on function public.join_waitlist(uuid, int, timestamptz) from public;
grant execute on function public.join_waitlist(uuid, int, timestamptz) to authenticated;

create or replace function public.leave_waitlist(p_waitlist_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.waitlist;
begin
  p_now := public.trusted_now(p_now);
  update public.waitlist set status = 'left'
  where id = p_waitlist_id and user_id = (select auth.uid()) and status in ('waiting', 'offered')
  returning * into w;
  if w.id is not null and w.offered_at is not null then
    perform public.offer_freed_places(w.slot_id, p_now);
  end if;
end;
$$;

revoke all on function public.leave_waitlist(uuid, timestamptz) from public;
grant execute on function public.leave_waitlist(uuid, timestamptz) to authenticated;

-- Accepting an offer is booking the slot; book_slot counts the caller's own held places as free.
create or replace function public.accept_waitlist_offer(p_waitlist_id uuid, p_now timestamptz default now())
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.waitlist;
begin
  p_now := public.trusted_now(p_now);
  select * into w from public.waitlist where id = p_waitlist_id and user_id = (select auth.uid());
  if w.id is null or w.status <> 'offered' or w.offer_expires_at <= p_now then
    raise exception 'Sorry, this offer has ended.' using errcode = 'P0001', hint = 'expired';
  end if;
  return public.book_slot(w.slot_id, w.party_size, p_now);
end;
$$;

revoke all on function public.accept_waitlist_offer(uuid, timestamptz) from public;
grant execute on function public.accept_waitlist_offer(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- What anyone may see of a sale's times: counts only, never who booked
-- ---------------------------------------------------------------------------
create or replace function public.public_slots(p_sale_id uuid)
returns table (
  id uuid, sale_day_id uuid, day_date date, starts_at timestamptz, ends_at timestamptz,
  capacity int, places_left int, members_only boolean, max_party int, can_book boolean, refusal text,
  on_waitlist boolean, mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select sl.id, sl.sale_day_id, sd.day_date, sl.starts_at, sl.ends_at, sl.capacity,
    greatest(sl.capacity - public.slot_people(sl.id), 0),
    sl.members_only, sd.max_party,
    r.reason is null, r.reason,
    exists (select 1 from public.waitlist w where w.slot_id = sl.id and w.user_id = (select auth.uid())
            and w.status in ('waiting', 'offered')),
    exists (select 1 from public.bookings b where b.slot_id = sl.id and b.user_id = (select auth.uid())
            and b.status in ('booked', 'checked_in', 'absent', 'tentative'))
  from public.slots sl
  join public.sale_days sd on sd.id = sl.sale_day_id
  cross join lateral (select public.booking_refusal(sl.id, public.member_tier(), (select auth.uid())) as reason) r
  where sl.sale_id = p_sale_id and public.is_public_sale(p_sale_id)
  order by sl.starts_at;
$$;

revoke all on function public.public_slots(uuid) from public;
grant execute on function public.public_slots(uuid) to anon, authenticated, service_role;

-- Live status for the listing on sale day: "Open now · admitting 9:45 · walk-ins from 11:00".
create or replace function public.sale_live_status(p_sale_id uuid, p_now timestamptz default now())
returns table (open_now boolean, admitting_starts_at timestamptz, walk_ins_from timestamptz, walk_ins_now boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    true,
    (select sl.starts_at from public.slots sl where sl.sale_day_id = sd.id
       and sl.starts_at <= p_now and sl.ends_at > p_now order by sl.starts_at desc limit 1),
    case when sd.walk_ins then coalesce(case when sd.slots_enabled then sd.booked_entry_until end, sd.opens_at) end,
    sd.walk_ins and (not sd.slots_enabled or p_now >= coalesce(sd.booked_entry_until, sd.closes_at))
  from public.sale_days sd
  where sd.sale_id = p_sale_id and public.is_public_sale(p_sale_id)
    and p_now >= sd.opens_at and p_now < sd.closes_at;
$$;

revoke all on function public.sale_live_status(uuid, timestamptz) from public;
grant execute on function public.sale_live_status(uuid, timestamptz) to anon, authenticated, service_role;

-- "Keeping your bookings" on /me: the caller's own count and any pause (decision 86).
create or replace function public.my_booking_standing(p_now timestamptz default now())
returns table (missed_recent int, limit_count int, window_days int, paused_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::int from public.strikes s where s.user_id = (select auth.uid())
       and s.created_at > p_now - make_interval(days => public.setting_int('missed_booking_window_days', 90))),
    public.setting_int('missed_booking_limit', 3),
    public.setting_int('missed_booking_window_days', 90),
    (select p.booking_blocked_until from public.profiles p where p.id = (select auth.uid()) and p.booking_blocked_until > p_now);
$$;

revoke all on function public.my_booking_standing(timestamptz) from public;
grant execute on function public.my_booking_standing(timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Missed bookings (rule 6) and their undo (decision 95)
-- ---------------------------------------------------------------------------
create or replace function public.refresh_booking_standing(p_user_id uuid, p_now timestamptz default now(), p_undo boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  was_paused boolean;
begin
  select count(*) into n from public.strikes
  where user_id = p_user_id
    and created_at > p_now - make_interval(days => public.setting_int('missed_booking_window_days', 90));
  select coalesce(booking_blocked_until > p_now, false) into was_paused from public.profiles where id = p_user_id;
  update public.profiles set
    strikes = n,
    booking_blocked_until = case
      when n >= public.setting_int('missed_booking_limit', 3) and not was_paused
        then p_now + make_interval(days => public.setting_int('booking_pause_days', 30))
      when p_undo and n < public.setting_int('missed_booking_limit', 3) then null
      else booking_blocked_until
    end
  where id = p_user_id;
  if n >= public.setting_int('missed_booking_limit', 3) and not was_paused then
    perform public.queue_notification(p_user_id, 'booking_paused',
      jsonb_build_object('until', p_now + make_interval(days => public.setting_int('booking_pause_days', 30))),
      array['email', 'in_app']);
  end if;
end;
$$;

revoke all on function public.refresh_booking_standing(uuid, timestamptz, boolean) from public;

-- Scheduled job (pg_cron, decision 80). Safe to run twice. Returns the number marked.
create or replace function public.mark_missed_bookings(p_now timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  b record;
  n int := 0;
begin
  for b in
    select bk.id, bk.user_id from public.bookings bk
    join public.slots sl on sl.id = bk.slot_id
    where bk.status in ('booked', 'absent') and sl.ends_at <= p_now
    for update of bk skip locked
  loop
    update public.bookings set status = 'missed', missed_at = p_now where id = b.id;
    insert into public.strikes (user_id, booking_id, created_at) values (b.user_id, b.id, p_now)
    on conflict (booking_id) do nothing;
    perform public.refresh_booking_standing(b.user_id, p_now);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.mark_missed_bookings(timestamptz) from public;

-- Waitlist offers and tentative holds that ran out. Safe to run twice.
create or replace function public.expire_holds(p_now timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    update public.waitlist set status = 'expired'
    where status = 'offered' and offer_expires_at <= p_now
    returning slot_id
  loop
    perform public.offer_freed_places(r.slot_id, p_now);
    n := n + 1;
  end loop;
  for r in
    update public.bookings set status = 'cancelled', cancel_reason = 'hold_expired', cancelled_at = p_now, tentative_until = null
    where status = 'tentative' and tentative_until <= p_now
    returning slot_id
  loop
    perform public.offer_freed_places(r.slot_id, p_now);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.expire_holds(timestamptz) from public;

-- ---------------------------------------------------------------------------
-- Door mode (seller and accepted helpers, decision 94)
-- ---------------------------------------------------------------------------
create or replace function public.can_run_door(p_sale_day_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sale_days sd join public.sales s on s.id = sd.sale_id
    where sd.id = p_sale_day_id and s.status in ('scheduled', 'live')
      and (public.is_sale_family(s.id) or public.is_admin())
  );
$$;

revoke all on function public.can_run_door(uuid) from public;
grant execute on function public.can_run_door(uuid) to authenticated;

-- Everything door mode needs, for the offline copy on the phone (decision 96): names as "Sam R.",
-- party size, code, status and times. Never contact details.
create or replace function public.door_manifest(p_sale_day_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.can_run_door(p_sale_day_id) then
    raise exception 'Door mode is for the family running this sale.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'generated_at', p_now,
    'sale_id', sd.sale_id,
    'sale_title', s.title,
    'sale_day_id', sd.id,
    'day_date', sd.day_date,
    'timezone', s.timezone,
    'opens_at', sd.opens_at,
    'closes_at', sd.closes_at,
    'booked_entry_until', sd.booked_entry_until,
    'walk_ins', sd.walk_ins,
    'walk_in_count', coalesce((select w.count from public.walk_in_counts w where w.sale_day_id = sd.id), 0),
    'checkin_open_minutes', public.setting_int('checkin_open_minutes', 30),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('id', sl.id, 'starts_at', sl.starts_at, 'ends_at', sl.ends_at,
        'capacity', sl.capacity, 'members_only', sl.members_only) order by sl.starts_at)
      from public.slots sl where sl.sale_day_id = sd.id), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'slot_id', b.slot_id, 'code', b.code, 'name', public.door_name(p.display_name),
        'party_size', b.party_size, 'status', b.status, 'member', b.member_at_booking,
        'checked_in_at', b.checked_in_at, 'previous_slot_id', b.previous_slot_id,
        'cancel_reason', b.cancel_reason, 'changed_at', b.changed_at) order by sl.starts_at, b.created_at)
      from public.bookings b
      join public.slots sl on sl.id = coalesce(b.slot_id, b.previous_slot_id)
      left join public.profiles p on p.id = b.user_id
      where sl.sale_day_id = sd.id and b.status <> 'tentative'), '[]'::jsonb),
    -- People who moved out of a time today, for the "changed plans" count.
    'moved_out', coalesce((
      select jsonb_agg(jsonb_build_object('from_slot_id', b.previous_slot_id, 'booking_id', b.id))
      from public.bookings b join public.slots sl on sl.id = b.previous_slot_id
      where sl.sale_day_id = sd.id and b.slot_id is distinct from b.previous_slot_id and b.status <> 'admitted'), '[]'::jsonb)
  ) into result
  from public.sale_days sd join public.sales s on s.id = sd.sale_id
  where sd.id = p_sale_day_id;
  return result;
end;
$$;

revoke all on function public.door_manifest(uuid, timestamptz) from public;
grant execute on function public.door_manifest(uuid, timestamptz) to authenticated;

-- Apply door taps made on a phone, possibly offline. Each event:
--   {id: uuid made on the phone, kind: check_in | absent | admit | walk_in, booking_id?, code?,
--    slot_id? (admit: the roll call's slot), delta? (walk_in), at: when it was tapped}
-- An id already received is skipped, so syncing twice (or from two phones) changes nothing twice.
-- A check-in or admit tapped before the slot ended undoes a missed booking (decision 95).
create or replace function public.door_sync(p_sale_day_id uuid, p_events jsonb, p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  ev_id uuid;
  kind text;
  at timestamptz;
  b public.bookings;
  bslot public.slots;
  target public.slots;
  sale uuid;
  inserted boolean;
  applied int := 0;
  skipped int := 0;
  sale_title text;
begin
  p_now := public.trusted_now(p_now);
  if not public.can_run_door(p_sale_day_id) then
    raise exception 'Door mode is for the family running this sale.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500 then
    raise exception 'Too many taps in one sync.' using errcode = '22023';
  end if;
  select sd.sale_id, s.title into sale, sale_title
  from public.sale_days sd join public.sales s on s.id = sd.sale_id where sd.id = p_sale_day_id;

  for e in select * from jsonb_array_elements(p_events) order by (value ->> 'at') loop
    ev_id := (e ->> 'id')::uuid;
    kind := e ->> 'kind';
    -- A phone's clock can be wrong; never trust a time in the future.
    at := least(coalesce((e ->> 'at')::timestamptz, p_now), p_now);

    b := null;
    inserted := null;
    if kind in ('check_in', 'absent', 'admit') then
      select * into b from public.bookings
      where sale_id = sale
        and (id = nullif(e ->> 'booking_id', '')::uuid or code = upper(nullif(e ->> 'code', '')))
      for update;
    end if;

    insert into public.door_events (id, sale_day_id, booking_id, slot_id, kind, delta, happened_at, recorded_by)
    values (ev_id, p_sale_day_id, b.id, nullif(e ->> 'slot_id', '')::uuid, kind,
            case when kind = 'walk_in' then coalesce((e ->> 'delta')::int, 1) end, at, (select auth.uid()))
    on conflict (id) do nothing
    returning true into inserted;

    if inserted is null then
      skipped := skipped + 1;
      continue;
    end if;

    if kind = 'walk_in' then
      insert into public.walk_in_counts (sale_day_id, count, updated_at)
      values (p_sale_day_id, greatest(coalesce((e ->> 'delta')::int, 1), 0), p_now)
      on conflict (sale_day_id) do update
        set count = greatest(public.walk_in_counts.count + coalesce((e ->> 'delta')::int, 1), 0), updated_at = p_now;
      update public.door_events set applied = true where id = ev_id;
      applied := applied + 1;
      continue;
    end if;

    if b.id is null then continue; end if;
    select * into bslot from public.slots where id = coalesce(b.slot_id, b.previous_slot_id);

    if kind = 'check_in' then
      -- First one wins: a booking already in or checked in is left alone.
      if b.status in ('booked', 'absent') or (b.status = 'missed' and at < bslot.ends_at) then
        if b.status = 'missed' then
          delete from public.strikes where booking_id = b.id;
          perform public.refresh_booking_standing(b.user_id, p_now, true);
        end if;
        update public.bookings set status = 'checked_in', checked_in_at = at, absent_at = null, missed_at = null
        where id = b.id;
        update public.door_events set applied = true where id = ev_id;
        applied := applied + 1;
      end if;

    elsif kind = 'absent' then
      -- Roll call: "not there" (decision 91). Only undoes a check-in that's still current.
      if b.status = 'checked_in' and (b.checked_in_at is null or b.checked_in_at <= at) then
        update public.bookings set status = 'absent', absent_at = at, checked_in_at = null where id = b.id;
        perform public.queue_notification(b.user_id, 'marked_absent',
          jsonb_build_object('booking_id', b.id, 'sale_id', sale, 'sale_title', sale_title, 'starts_at', bslot.starts_at),
          array['push', 'in_app']);
        update public.door_events set applied = true where id = ev_id;
        applied := applied + 1;
      end if;

    elsif kind = 'admit' then
      -- Called at a roll call and let in. An early bird moves to the roll call's time, which frees
      -- their own later place (offered on, decision 92).
      select * into target from public.slots where id = nullif(e ->> 'slot_id', '')::uuid and sale_day_id = p_sale_day_id;
      if target.id is null then target := bslot; end if;
      if b.status in ('booked', 'checked_in', 'absent') or (b.status = 'missed' and at < bslot.ends_at) then
        if b.status = 'missed' then
          delete from public.strikes where booking_id = b.id;
          perform public.refresh_booking_standing(b.user_id, p_now, true);
        end if;
        update public.bookings set
          status = 'admitted', admitted_at = at, missed_at = null, absent_at = null,
          checked_in_at = coalesce(checked_in_at, at),
          previous_slot_id = case when target.id <> b.slot_id then b.slot_id else previous_slot_id end,
          slot_id = target.id
        where id = b.id;
        if target.id <> b.slot_id then
          perform public.offer_freed_places(b.slot_id, p_now);
        end if;
        update public.door_events set applied = true where id = ev_id;
        applied := applied + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', applied, 'skipped', skipped, 'synced_at', p_now);
end;
$$;

revoke all on function public.door_sync(uuid, jsonb, timestamptz) from public;
grant execute on function public.door_sync(uuid, jsonb, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Slot generation and rescheduling (decision 93)
-- ---------------------------------------------------------------------------
-- Brings a day's slots in line with its settings. Slots at the same time keep their bookings
-- (capacity can't drop below the people booked, spec edge case). Slots whose time no longer exists
-- are removed; their bookings are returned to the caller to place on the new schedule.
create or replace function public.generate_slots(p_sale_day_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  day public.sale_days;
  sale public.sales;
  first_open timestamptz;
  limit_at timestamptz;
  t timestamptz;
  booked int;
  orphan record;
begin
  select * into day from public.sale_days where id = p_sale_day_id;
  if day.id is null then return; end if;
  select * into sale from public.sales where id = day.sale_id;
  first_open := public.sale_first_opens_at(day.sale_id);

  create temp table if not exists _wanted_slots (starts_at timestamptz, ends_at timestamptz, offset_minutes int, members_only boolean)
    on commit drop;
  delete from _wanted_slots;

  if day.slots_enabled then
    limit_at := coalesce(day.booked_entry_until, day.closes_at);
    t := day.opens_at;
    while t < limit_at loop
      insert into _wanted_slots values (
        t, least(t + make_interval(mins => day.slot_minutes), day.closes_at),
        (extract(epoch from t - day.opens_at) / 60)::int,
        day.opens_at = first_open and t < first_open + make_interval(mins => sale.first_hour_minutes));
      t := t + make_interval(mins => day.slot_minutes);
    end loop;
  end if;

  -- Capacity can't drop below what's booked in any slot that stays.
  select max(public.slot_people(sl.id)) into booked
  from public.slots sl join _wanted_slots w on w.starts_at = sl.starts_at
  where sl.sale_day_id = day.id;
  if coalesce(booked, 0) > day.slot_capacity then
    raise exception 'Some times already have % people booked, so places per time can''t go below that.', booked
      using errcode = 'P0001', hint = 'capacity_below_bookings';
  end if;

  update public.slots sl set capacity = day.slot_capacity, members_only = w.members_only, offset_minutes = w.offset_minutes
  from _wanted_slots w
  where sl.sale_day_id = day.id and w.starts_at = sl.starts_at and w.ends_at = sl.ends_at;

  insert into public.slots (sale_day_id, sale_id, starts_at, ends_at, offset_minutes, capacity, members_only)
  select day.id, day.sale_id, w.starts_at, w.ends_at, w.offset_minutes, day.slot_capacity, w.members_only
  from _wanted_slots w
  where not exists (select 1 from public.slots sl where sl.sale_day_id = day.id and sl.starts_at = w.starts_at and sl.ends_at = w.ends_at)
  on conflict (sale_day_id, starts_at) do update
    set ends_at = excluded.ends_at, offset_minutes = excluded.offset_minutes, capacity = excluded.capacity,
        members_only = excluded.members_only;

  -- Live bookings in slots that are going: park them for place_rescheduled_bookings().
  create temp table if not exists _orphans (booking_id uuid, sale_day_id uuid, offset_minutes int) on commit drop;
  insert into _orphans
  select b.id, day.id, sl.offset_minutes
  from public.bookings b join public.slots sl on sl.id = b.slot_id
  where sl.sale_day_id = day.id
    and b.status in ('booked', 'checked_in', 'absent', 'tentative')
    and not exists (select 1 from _wanted_slots w where w.starts_at = sl.starts_at and w.ends_at = sl.ends_at);

  delete from public.waitlist wl using public.slots sl
  where wl.slot_id = sl.id and sl.sale_day_id = day.id and wl.status in ('waiting', 'offered')
    and not exists (select 1 from _wanted_slots w where w.starts_at = sl.starts_at and w.ends_at = sl.ends_at);

  for orphan in select booking_id from _orphans where sale_day_id = day.id loop
    -- Detach so the old slot can go; the booking keeps its place in line by created_at.
    update public.bookings set previous_slot_id = slot_id, slot_id = null, status = 'cancelled',
      cancel_reason = 'sale_changed', cancelled_at = now()
    where id = orphan.booking_id;
  end loop;

  delete from public.slots sl
  where sl.sale_day_id = day.id
    and not exists (select 1 from _wanted_slots w where w.starts_at = sl.starts_at and w.ends_at = sl.ends_at);
end;
$$;

revoke all on function public.generate_slots(uuid) from public;

-- Offer people whose time went away a tentative place on the new schedule: members first, then free
-- accounts, each in booking order; same time after opening, or the nearest with room. Anyone who
-- can't be placed is told their booking was cancelled. All of them are told; none of it counts
-- against anyone (decision 93).
create or replace function public.place_rescheduled_bookings(p_sale_id uuid, p_day_map jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  target public.slots;
  target_day uuid;
  hold_until timestamptz;
  sale_title text;
begin
  if to_regclass('pg_temp._orphans') is null then return; end if;
  select title into sale_title from public.sales where id = p_sale_id;

  for o in
    select ob.booking_id, ob.sale_day_id, ob.offset_minutes, b.user_id, b.party_size, b.member_at_booking
    from pg_temp._orphans ob join public.bookings b on b.id = ob.booking_id
    where b.sale_id = p_sale_id
    order by b.member_at_booking desc, b.created_at
  loop
    target_day := coalesce(nullif(p_day_map ->> o.sale_day_id::text, '')::uuid, o.sale_day_id);
    select sl.* into target from public.slots sl
    where sl.sale_day_id = target_day
      and public.slot_people(sl.id) + o.party_size <= sl.capacity
      and (not sl.members_only or o.member_at_booking)
    order by abs(sl.offset_minutes - o.offset_minutes), sl.starts_at
    limit 1;

    if target.id is not null then
      hold_until := least(
        greatest(target.starts_at - make_interval(hours => public.setting_int('reschedule_accept_hours', 48)), now() + interval '1 hour'),
        target.starts_at);
      update public.bookings set slot_id = target.id, status = 'tentative', cancel_reason = null, cancelled_at = null,
        tentative_until = hold_until, checked_in_at = null, changed_at = now()
      where id = o.booking_id;
      perform public.queue_notification(o.user_id, 'booking_tentative',
        jsonb_build_object('booking_id', o.booking_id, 'sale_id', p_sale_id, 'sale_title', sale_title,
          'starts_at', target.starts_at, 'reply_by', hold_until),
        array['push', 'sms', 'email', 'in_app']);
    else
      perform public.queue_notification(o.user_id, 'booking_cancelled_by_sale',
        jsonb_build_object('booking_id', o.booking_id, 'sale_id', p_sale_id, 'sale_title', sale_title),
        array['push', 'sms', 'email', 'in_app']);
    end if;
    target := null;
  end loop;
  delete from pg_temp._orphans;
end;
$$;

revoke all on function public.place_rescheduled_bookings(uuid, jsonb) from public;

create or replace function public.sale_live_booking_count(p_sale_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.bookings b
  where b.sale_id = p_sale_id and b.status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative')
    and (public.is_sale_family(p_sale_id) or public.is_admin());
$$;

revoke all on function public.sale_live_booking_count(uuid) from public;
grant execute on function public.sale_live_booking_count(uuid) to authenticated;

-- Dates and hours. Same contract as before, plus: days that go away hand their bookings to the
-- new days in date order (removed day 1 → added day 1, ...), so a moved weekend keeps its people.
create or replace function public.save_sale_days(p_sale_id uuid, p_days jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz text;
  first_date date;
  d jsonb;
  v_date date;
  v_open timestamptz;
  v_close timestamptz;
  removed uuid[];
  added date[];
  day_map jsonb := '{}'::jsonb;
  i int;
  new_id uuid;
  sd record;
begin
  if not public.owns_editable_sale(p_sale_id) then
    raise exception 'You can''t change this sale right now.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) not between 1 and 4 then
    raise exception 'A sale has one to four days.' using errcode = '22023';
  end if;

  select timezone into tz from public.sales where id = p_sale_id;
  select min((x ->> 'date')::date) into first_date from jsonb_array_elements(p_days) x;

  select array_agg(id order by day_date) into removed from public.sale_days
  where sale_id = p_sale_id and day_date not in (select (x ->> 'date')::date from jsonb_array_elements(p_days) x);
  select array_agg(x order by x) into added from (
    select (x ->> 'date')::date as x from jsonb_array_elements(p_days) x
    where (x ->> 'date')::date not in (select day_date from public.sale_days where sale_id = p_sale_id)) a;

  -- Park live bookings on days that are going.
  create temp table if not exists _orphans (booking_id uuid, sale_day_id uuid, offset_minutes int) on commit drop;
  insert into _orphans
  select b.id, sl.sale_day_id, sl.offset_minutes
  from public.bookings b join public.slots sl on sl.id = b.slot_id
  where sl.sale_day_id = any (coalesce(removed, '{}'))
    and b.status in ('booked', 'checked_in', 'absent', 'tentative');
  update public.bookings b set previous_slot_id = null, slot_id = null, status = 'cancelled',
    cancel_reason = 'sale_changed', cancelled_at = now()
  where b.id in (select booking_id from _orphans);
  -- Finished bookings on removed days keep their history without a slot.
  update public.bookings b set slot_id = null
  where b.slot_id in (select id from public.slots where sale_day_id = any (coalesce(removed, '{}')));

  delete from public.sale_days where id = any (coalesce(removed, '{}'));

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

  -- Map each removed day to an added day (in order), else to the first day.
  for i in 1 .. coalesce(array_length(removed, 1), 0) loop
    select id into new_id from public.sale_days
    where sale_id = p_sale_id and day_date = coalesce(added[i], (select min(day_date) from public.sale_days where sale_id = p_sale_id));
    day_map := day_map || jsonb_build_object(removed[i]::text, new_id);
  end loop;

  for sd in select id from public.sale_days where sale_id = p_sale_id order by day_date loop
    perform public.generate_slots(sd.id);
  end loop;
  perform public.place_rescheduled_bookings(p_sale_id, day_map);
end;
$$;

revoke all on function public.save_sale_days(uuid, jsonb) from public;
grant execute on function public.save_sale_days(uuid, jsonb) to authenticated;

-- Entry settings, as before, then the slots follow.
create or replace function public.save_sale_entry(p_sale_id uuid, p_first_hour_minutes int, p_days jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d jsonb;
  sd record;
begin
  if not public.owns_editable_sale(p_sale_id) then
    raise exception 'You can''t change this sale right now.' using errcode = '42501';
  end if;

  update public.sales set first_hour_minutes = p_first_hour_minutes where id = p_sale_id;

  for d in select * from jsonb_array_elements(p_days) loop
    update public.sale_days x set
      slots_enabled = (d ->> 'slots_enabled')::boolean,
      slot_minutes = (d ->> 'slot_minutes')::int,
      slot_capacity = (d ->> 'slot_capacity')::int,
      max_party = (d ->> 'max_party')::int,
      walk_ins = (d ->> 'walk_ins')::boolean,
      booked_entry_until = case
        when d ->> 'booked_minutes' is null then null
        else least(x.opens_at + make_interval(mins => (d ->> 'booked_minutes')::int), x.closes_at)
      end
    where x.sale_id = p_sale_id and x.day_date = (d ->> 'date')::date;
  end loop;

  for sd in select id from public.sale_days where sale_id = p_sale_id order by day_date loop
    perform public.generate_slots(sd.id);
  end loop;
  perform public.place_rescheduled_bookings(p_sale_id);
end;
$$;

revoke all on function public.save_sale_entry(uuid, int, jsonb) from public;
grant execute on function public.save_sale_entry(uuid, int, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Sales: address locked once booked; a cancelled sale tells everyone booked
-- ---------------------------------------------------------------------------
create or replace function public.sales_entry_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b record;
begin
  if (new.street is distinct from old.street or new.suburb is distinct from old.suburb
      or new.postcode is distinct from old.postcode or new.location::text is distinct from old.location::text)
     and exists (select 1 from public.bookings x where x.sale_id = new.id
                 and x.status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative'))
  then
    raise exception 'The address can''t change once people have booked. Talk to us if it needs to.'
      using errcode = 'P0001', hint = 'address_locked';
  end if;

  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    for b in
      update public.bookings set status = 'cancelled', cancel_reason = 'sale_cancelled', cancelled_at = now(), tentative_until = null
      where sale_id = new.id and status in ('booked', 'checked_in', 'absent', 'tentative')
      returning id, user_id
    loop
      perform public.queue_notification(b.user_id, 'sale_cancelled',
        jsonb_build_object('booking_id', b.id, 'sale_id', new.id, 'sale_title', new.title),
        array['push', 'sms', 'email', 'in_app']);
    end loop;
    update public.waitlist set status = 'closed' where sale_id = new.id and status in ('waiting', 'offered');
  end if;
  return new;
end;
$$;

create trigger sales_entry_guard before update on public.sales
  for each row execute function public.sales_entry_guard();

-- Existing sales get their slots now.
do $$
declare
  sd record;
begin
  for sd in select id from public.sale_days loop
    perform public.generate_slots(sd.id);
  end loop;
end $$;
