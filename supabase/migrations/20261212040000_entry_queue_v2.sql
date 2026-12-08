-- Entry queue, second pass: the owner's wireframe decisions 102–122.
--
--   * One waitlist per sale day, not per time (102). "Not this time" keeps the place; a lapsed
--     hold takes the person off. Offers go by push and in-app, and by email while there's no push
--     subscription (103).
--   * Moving a booking later: "I'm here", "I'm on my way" (how long?) and "Running late?" all find
--     the first time with room after the person arrives (108, 112, 115). A missed booking moved
--     this way no longer counts.
--   * Safety nets (117): "Nobody's here yet?" reports, and no missed bookings for a time the
--     family wasn't using door mode.
--   * "Not ready to open?" (118, 122): catch up when it fits, otherwise move every time back.
--
-- RLS: the one new table (no_show_reports) is read by its owner and admins; writes go through
-- functions.

insert into public.app_settings (key, value) values
  ('no_show_reports_alert', '3'::jsonb),
  ('delay_open_max_minutes', '30'::jsonb),
  ('delay_open_until_minutes', '30'::jsonb),
  ('catch_up_times', '2'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.sale_days
  add column door_opened_at timestamptz,
  add column delay_minutes int check (delay_minutes between 1 and 120),
  add column delay_mode text check (delay_mode in ('catch_up', 'move_back')),
  add column delayed_at timestamptz,
  -- When the doors actually open after a delay. Null when the day runs as planned.
  add column doors_open_at timestamptz;

-- A catch-up delay lets people booked for the first times in late; their time counts until here.
alter table public.slots add column grace_until timestamptz;

alter table public.bookings drop constraint bookings_cancel_reason_check;
alter table public.bookings add constraint bookings_cancel_reason_check
  check (cancel_reason in ('buyer', 'walk_ins', 'declined', 'hold_expired', 'sale_changed', 'sale_cancelled', 'waitlist', 'delay'));

-- The waitlist belongs to a day. slot_id is now the time on offer (null while waiting).
alter table public.waitlist add column sale_day_id uuid references public.sale_days (id) on delete cascade;
update public.waitlist w set sale_day_id = sl.sale_day_id from public.slots sl where sl.id = w.slot_id;
delete from public.waitlist where sale_day_id is null;
alter table public.waitlist alter column sale_day_id set not null;
alter table public.waitlist alter column slot_id drop not null;
alter table public.waitlist add column declined_slot_ids uuid[] not null default '{}';
alter table public.waitlist add constraint waitlist_offer_has_slot check (status <> 'offered' or slot_id is not null);
drop index public.waitlist_one_per_slot;
drop index public.waitlist_queue_idx;
create unique index waitlist_one_per_day on public.waitlist (sale_day_id, user_id) where status in ('waiting', 'offered');
create index waitlist_queue_idx on public.waitlist (sale_day_id, created_at) where status in ('waiting', 'offered');

-- ---------------------------------------------------------------------------
-- "Nobody's here yet?" (117)
-- ---------------------------------------------------------------------------
create table public.no_show_reports (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  sale_day_id uuid not null references public.sale_days (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index no_show_reports_day_idx on public.no_show_reports (sale_day_id);

alter table public.no_show_reports enable row level security;

create policy "no_show_reports: own" on public.no_show_reports for select to authenticated
  using (user_id = (select auth.uid()));
create policy "no_show_reports: admins read" on public.no_show_reports for select to authenticated
  using ((select public.is_admin()));
-- Written only by report_nobody_here().

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- When a time really ends for check-in and missed bookings: later after a catch-up delay.
create or replace function public.slot_ends(p_slot public.slots)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select greatest(p_slot.ends_at, coalesce(p_slot.grace_until, p_slot.ends_at));
$$;

-- Whether a user can get push. There's no push subscription store until M7, so: no.
create or replace function public.has_push(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found boolean := false;
begin
  if to_regclass('public.push_subscriptions') is null then return false; end if;
  execute 'select exists (select 1 from public.push_subscriptions where user_id = $1)' into found using p_user_id;
  return found;
end;
$$;

revoke all on function public.has_push(uuid) from public;

-- Push and in-app always; email too for people we can't reach by push (decision 103).
create or replace function public.urgent_channels(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.has_push(p_user_id) then array['push', 'in_app'] else array['push', 'in_app', 'email'] end;
$$;

revoke all on function public.urgent_channels(uuid) from public;

-- ---------------------------------------------------------------------------
-- The day's waitlist (102)
-- ---------------------------------------------------------------------------
-- Freed places in a time go to the first people in the day's line whose party fits and who may
-- book that time. Once "I'm here" opens for the time, they're left for early birds instead (92).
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
  hold_until timestamptz;
begin
  select * into sl from public.slots where id = p_slot_id for update;
  if sl.id is null then return; end if;
  if p_now >= sl.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30)) then return; end if;

  free_places := sl.capacity - public.slot_people(sl.id, p_now);
  if free_places <= 0 then return; end if;
  select title into sale_title from public.sales where id = sl.sale_id;
  hold_until := p_now + make_interval(mins => public.setting_int('waitlist_hold_minutes', 15));

  for w in
    select * from public.waitlist
    where sale_day_id = sl.sale_day_id and status = 'waiting' and not (sl.id = any (declined_slot_ids))
    order by created_at
    for update
  loop
    exit when free_places <= 0;
    continue when w.party_size > free_places;
    continue when public.booking_refusal(sl.id, public.member_tier_of(w.user_id), w.user_id, p_now) is not null;
    update public.waitlist set status = 'offered', slot_id = sl.id, offered_at = p_now, offer_expires_at = hold_until
    where id = w.id;
    free_places := free_places - w.party_size;
    perform public.queue_notification(w.user_id, 'waitlist_offer',
      jsonb_build_object('waitlist_id', w.id, 'sale_id', sl.sale_id, 'sale_title', sale_title,
        'starts_at', sl.starts_at, 'party_size', w.party_size, 'expires_at', hold_until),
      public.urgent_channels(w.user_id));
  end loop;
end;
$$;

revoke all on function public.offer_freed_places(uuid, timestamptz) from public;

-- Times on this day the caller could book now with a party this size.
create or replace function public.day_has_room(p_sale_day_id uuid, p_user_id uuid, p_party_size int, p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.slots sl
    where sl.sale_day_id = p_sale_day_id
      and public.booking_refusal(sl.id, public.member_tier_of(p_user_id), p_user_id, p_now) is null
      and public.slot_people(sl.id, p_now) + p_party_size <= sl.capacity
  );
$$;

revoke all on function public.day_has_room(uuid, uuid, int, timestamptz) from public;

drop function public.join_waitlist(uuid, int, timestamptz);

-- Join the day's line. Only when no time the caller could book has room (102).
create or replace function public.join_waitlist(p_sale_day_id uuid, p_party_size int, p_now timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  day public.sale_days;
  last_slot uuid;
  reason text;
  wid uuid;
begin
  p_now := public.trusted_now(p_now);
  select * into day from public.sale_days where id = p_sale_day_id;
  if day.id is null or not day.slots_enabled then
    raise exception 'This day has no booked times.' using errcode = 'P0001', hint = 'not_found';
  end if;
  -- The usual rules (signed in, not paused, booking open), checked against the day's last time.
  select id into last_slot from public.slots where sale_day_id = day.id and ends_at > p_now order by starts_at desc limit 1;
  if last_slot is null then
    raise exception '%', public.refusal_message('ended') using errcode = 'P0001', hint = 'ended';
  end if;
  reason := public.booking_refusal(last_slot, public.member_tier(), uid, p_now);
  if reason is not null and reason <> 'members_only' then
    raise exception '%', public.refusal_message(reason) using errcode = 'P0001', hint = reason;
  end if;
  if p_party_size is null or p_party_size not between 1 and day.max_party then
    raise exception '%', public.refusal_message('party') using errcode = 'P0001', hint = 'party';
  end if;
  if exists (select 1 from public.bookings b where b.sale_id = day.sale_id and b.user_id = uid
             and b.status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative')) then
    raise exception 'You already have a booking for this sale.' using errcode = 'P0001', hint = 'booked';
  end if;
  if public.day_has_room(day.id, uid, p_party_size, p_now) then
    raise exception 'There''s a time with room, so you can book it now.' using errcode = 'P0001', hint = 'has_room';
  end if;
  insert into public.waitlist (sale_day_id, sale_id, user_id, party_size, created_at)
  values (day.id, day.sale_id, uid, p_party_size, p_now)
  on conflict (sale_day_id, user_id) where status in ('waiting', 'offered') do update set party_size = excluded.party_size
  returning id into wid;
  return wid;
end;
$$;

revoke all on function public.join_waitlist(uuid, int, timestamptz) from public;
grant execute on function public.join_waitlist(uuid, int, timestamptz) to authenticated;

-- Leaving: an offered place goes on to the next person.
create or replace function public.leave_waitlist(p_waitlist_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.waitlist;
  offered uuid;
begin
  p_now := public.trusted_now(p_now);
  select slot_id into offered from public.waitlist
  where id = p_waitlist_id and user_id = (select auth.uid()) and status = 'offered';
  update public.waitlist set status = 'left'
  where id = p_waitlist_id and user_id = (select auth.uid()) and status in ('waiting', 'offered')
  returning * into w;
  if w.id is not null and offered is not null then
    perform public.offer_freed_places(offered, p_now);
  end if;
end;
$$;

revoke all on function public.leave_waitlist(uuid, timestamptz) from public;
grant execute on function public.leave_waitlist(uuid, timestamptz) to authenticated;

-- "Not this time": keep the place in line, pass this time on, and don't offer it again.
create or replace function public.decline_waitlist_offer(p_waitlist_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.waitlist;
begin
  p_now := public.trusted_now(p_now);
  select * into w from public.waitlist
  where id = p_waitlist_id and user_id = (select auth.uid()) and status = 'offered' for update;
  if w.id is null then return; end if;
  update public.waitlist set status = 'waiting', slot_id = null, offered_at = null, offer_expires_at = null,
    declined_slot_ids = array_append(declined_slot_ids, w.slot_id)
  where id = w.id;
  perform public.offer_freed_places(w.slot_id, p_now);
end;
$$;

revoke all on function public.decline_waitlist_offer(uuid, timestamptz) from public;
grant execute on function public.decline_waitlist_offer(uuid, timestamptz) to authenticated;

-- Where the caller is in the day's line: 1 = next.
create or replace function public.waitlist_position(p_waitlist_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select (count(*) + 1)::int from public.waitlist other
  join public.waitlist mine on mine.id = p_waitlist_id and mine.user_id = (select auth.uid())
  where other.sale_day_id = mine.sale_day_id and other.status in ('waiting', 'offered')
    and other.created_at < mine.created_at;
$$;

revoke all on function public.waitlist_position(uuid) from public;
grant execute on function public.waitlist_position(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Booking: as before, but the waitlist is the day's
-- ---------------------------------------------------------------------------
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

  -- Booked, so out of this sale's lines.
  update public.waitlist set status = 'accepted'
  where sale_id = sl.sale_id and user_id = uid and status in ('waiting', 'offered');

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

-- What anyone may see of a sale's times; on_waitlist is now the day's line.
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
    exists (select 1 from public.waitlist w where w.sale_day_id = sl.sale_day_id and w.user_id = (select auth.uid())
            and w.status in ('waiting', 'offered')),
    exists (select 1 from public.bookings b where b.slot_id = sl.id and b.user_id = (select auth.uid())
            and b.status in ('booked', 'checked_in', 'absent', 'tentative'))
  from public.slots sl
  join public.sale_days sd on sd.id = sl.sale_day_id
  cross join lateral (select public.booking_refusal(sl.id, public.member_tier(), (select auth.uid())) as reason) r
  where sl.sale_id = p_sale_id and public.is_public_sale(p_sale_id)
  order by sl.starts_at;
$$;

-- ---------------------------------------------------------------------------
-- Moving a booking later (108, 112, 115)
-- ---------------------------------------------------------------------------
-- The first time on the booking's day that ends after the person arrives, has room for their party,
-- and that they may book. Null if none.
create or replace function public.later_time_for(p_booking_id uuid, p_minutes int, p_now timestamptz)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sl.id
  from public.bookings b
  join public.slots cur on cur.id = coalesce(b.slot_id, b.previous_slot_id)
  join public.slots sl on sl.sale_day_id = cur.sale_day_id
  where b.id = p_booking_id
    and sl.id <> cur.id
    and public.slot_ends(sl) > p_now + make_interval(mins => greatest(p_minutes, 0))
    and sl.starts_at >= cur.starts_at
    and (not sl.members_only or public.member_tier_of(b.user_id) = 'paid'
         or p_now >= public.sale_first_opens_at(b.sale_id) - make_interval(hours => public.setting_int('first_hour_release_hours', 24)))
    and public.slot_people(sl.id, p_now) + b.party_size <= sl.capacity
  order by sl.starts_at
  limit 1;
$$;

revoke all on function public.later_time_for(uuid, int, timestamptz) from public;

-- For the "How long will you be?" choices: the time each answer would give.
create or replace function public.later_time_choices(p_booking_id uuid, p_now timestamptz default now())
returns table (minutes int, slot_id uuid, starts_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  p_now := public.trusted_now(p_now);
  if not exists (select 1 from public.bookings where id = p_booking_id and user_id = (select auth.uid())) then
    return;
  end if;
  return query
    select m, t, (select s.starts_at from public.slots s where s.id = t)
    from unnest(array[0, 15, 30, 60]) m
    cross join lateral (select public.later_time_for(p_booking_id, m, p_now) as t) x;
end;
$$;

revoke all on function public.later_time_choices(uuid, timestamptz) from public;
grant execute on function public.later_time_choices(uuid, timestamptz) to authenticated;

-- Move the caller's booking to the first time with room after they arrive (p_minutes from now).
-- p_here: they're at the door now, so they show as Here if "I'm here" is open for the new time.
-- A missed booking moved this way no longer counts. If no time has room, they join the end of the
-- day's waitlist; once walk-ins have started, they're told to walk in.
-- Returns {outcome: moved | waitlist | walk_in, starts_at?, waitlist_id?}.
create or replace function public.move_booking_later(p_booking_id uuid, p_minutes int, p_here boolean default false,
  p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b public.bookings;
  cur public.slots;
  day public.sale_days;
  target public.slots;
  target_id uuid;
  was_missed boolean;
  wid uuid;
  sale_title text;
  here_now boolean;
begin
  p_now := public.trusted_now(p_now);
  select * into b from public.bookings where id = p_booking_id and user_id = uid for update;
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status not in ('booked', 'checked_in', 'absent', 'missed') then
    raise exception 'This booking can''t be changed now.' using errcode = 'P0001';
  end if;
  select * into cur from public.slots where id = coalesce(b.slot_id, b.previous_slot_id);
  select * into day from public.sale_days where id = cur.sale_day_id;
  if p_now >= day.closes_at then
    raise exception 'This sale has finished for the day.' using errcode = 'P0001', hint = 'ended';
  end if;
  was_missed := b.status = 'missed';
  select title into sale_title from public.sales where id = b.sale_id;

  -- Lock the candidate times in order, then pick.
  perform 1 from public.slots where sale_day_id = day.id and starts_at >= cur.starts_at order by starts_at for update;
  target_id := public.later_time_for(b.id, coalesce(p_minutes, 0), p_now);

  if was_missed then
    delete from public.strikes where booking_id = b.id;
    perform public.refresh_booking_standing(uid, p_now, true);
  end if;

  if target_id is not null then
    select * into target from public.slots where id = target_id;
    here_now := p_here and p_now >= target.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30));
    update public.bookings set
      slot_id = target.id,
      previous_slot_id = cur.id,
      status = case when here_now then 'checked_in' else 'booked' end,
      checked_in_at = case when here_now then p_now end,
      absent_at = null, missed_at = null, changed_at = p_now
    where id = b.id;
    perform public.queue_notification(uid, 'booking_changed',
      jsonb_build_object('booking_id', b.id, 'sale_id', b.sale_id, 'sale_title', sale_title,
        'starts_at', target.starts_at, 'code', b.code, 'party_size', b.party_size),
      array['in_app']);
    if not was_missed then
      perform public.offer_freed_places(cur.id, p_now);
    end if;
    return jsonb_build_object('outcome', 'moved', 'starts_at', target.starts_at, 'here', here_now);
  end if;

  -- No time with room. Walk-ins open (or no booked times left today): walk in. Otherwise the line.
  if day.walk_ins and p_now + make_interval(mins => greatest(coalesce(p_minutes, 0), 0))
       >= coalesce(day.booked_entry_until, day.closes_at) then
    update public.bookings set status = 'cancelled', cancel_reason = 'walk_ins', cancelled_at = p_now, missed_at = null
    where id = b.id;
    if not was_missed then perform public.offer_freed_places(cur.id, p_now); end if;
    return jsonb_build_object('outcome', 'walk_in', 'walk_ins_from', coalesce(day.booked_entry_until, day.opens_at));
  end if;

  update public.bookings set status = 'cancelled', cancel_reason = 'waitlist', cancelled_at = p_now, missed_at = null
  where id = b.id;
  if not was_missed then perform public.offer_freed_places(cur.id, p_now); end if;
  insert into public.waitlist (sale_day_id, sale_id, user_id, party_size, created_at)
  values (day.id, day.sale_id, uid, b.party_size, p_now)
  on conflict (sale_day_id, user_id) where status in ('waiting', 'offered') do update set party_size = excluded.party_size
  returning id into wid;
  return jsonb_build_object('outcome', 'waitlist', 'waitlist_id', wid);
end;
$$;

revoke all on function public.move_booking_later(uuid, int, boolean, timestamptz) from public;
grant execute on function public.move_booking_later(uuid, int, boolean, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Check-in and missed bookings follow the catch-up grace and the safety nets
-- ---------------------------------------------------------------------------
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
  if p_now >= public.slot_ends(sl) then
    raise exception 'Your time has finished.' using errcode = 'P0001', hint = 'ended';
  end if;
  update public.bookings set status = 'checked_in', checked_in_at = p_now, absent_at = null where id = b.id;
end;
$$;

-- A booking only counts as missed if the family had door mode open during that time and the buyer
-- didn't report that nobody was there (117). Otherwise it's closed as missed without counting.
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
    select bk.id, bk.user_id,
      ((sd.door_opened_at < public.slot_ends(sl)
        or exists (select 1 from public.door_events e where e.sale_day_id = sd.id and e.happened_at < public.slot_ends(sl)))
       and not exists (select 1 from public.no_show_reports r where r.booking_id = bk.id)) as counts
    from public.bookings bk
    join public.slots sl on sl.id = bk.slot_id
    join public.sale_days sd on sd.id = sl.sale_day_id
    where bk.status in ('booked', 'absent') and public.slot_ends(sl) <= p_now
    for update of bk skip locked
  loop
    update public.bookings set status = 'missed', missed_at = p_now where id = b.id;
    if b.counts then
      insert into public.strikes (user_id, booking_id, created_at) values (b.user_id, b.id, p_now)
      on conflict (booking_id) do nothing;
      perform public.refresh_booking_standing(b.user_id, p_now);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Waitlist offers and tentative holds that ran out; lines for days whose last time has opened for
-- check-in close (freed places go to early birds from then on). Safe to run twice.
create or replace function public.expire_holds(p_now timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
  sale_title text;
begin
  for r in
    update public.waitlist w set status = 'expired'
    where w.status = 'offered' and w.offer_expires_at <= p_now
    returning w.slot_id, w.user_id, w.sale_id
  loop
    select title into sale_title from public.sales where id = r.sale_id;
    perform public.queue_notification(r.user_id, 'waitlist_offer_lapsed',
      jsonb_build_object('sale_id', r.sale_id, 'sale_title', sale_title), array['in_app']);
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
  update public.waitlist w set status = 'closed'
  where w.status = 'waiting'
    and not exists (
      select 1 from public.slots sl where sl.sale_day_id = w.sale_day_id
        and p_now < sl.starts_at - make_interval(mins => public.setting_int('checkin_open_minutes', 30)));
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Door mode: opening it is what makes missed bookings count (117)
-- ---------------------------------------------------------------------------
create or replace function public.open_door(p_sale_day_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  p_now := public.trusted_now(p_now);
  if not public.can_run_door(p_sale_day_id) then
    raise exception 'Door mode is for the family running this sale.' using errcode = '42501';
  end if;
  update public.sale_days set door_opened_at = p_now
  where id = p_sale_day_id and door_opened_at is null
    and p_now >= opens_at - interval '3 hours' and p_now < closes_at;
end;
$$;

revoke all on function public.open_door(uuid, timestamptz) from public;
grant execute on function public.open_door(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- "Nobody's here yet?" (117)
-- ---------------------------------------------------------------------------
create or replace function public.report_nobody_here(p_booking_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b public.bookings;
  sl public.slots;
  s public.sales;
  n int;
  inserted boolean;
  a record;
begin
  p_now := public.trusted_now(p_now);
  select * into b from public.bookings where id = p_booking_id and user_id = uid;
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status not in ('booked', 'checked_in', 'absent') then
    raise exception 'This booking can''t be changed now.' using errcode = 'P0001';
  end if;
  select * into sl from public.slots where id = b.slot_id;
  if p_now < sl.starts_at or p_now >= public.slot_ends(sl) then
    raise exception 'You can tell us once your time has started.' using errcode = 'P0001', hint = 'not_now';
  end if;
  select * into s from public.sales where id = b.sale_id;

  insert into public.no_show_reports (booking_id, sale_day_id, user_id, created_at)
  values (b.id, sl.sale_day_id, uid, p_now)
  on conflict (booking_id) do nothing
  returning true into inserted;
  if inserted is null then return; end if;

  select count(*) into n from public.no_show_reports where sale_day_id = sl.sale_day_id;
  if n = 1 then
    perform public.queue_notification(s.owner_id, 'nobody_here',
      jsonb_build_object('sale_id', s.id, 'sale_title', s.title, 'sale_day_id', sl.sale_day_id),
      array['push', 'in_app', 'email']);
  end if;
  if n = public.setting_int('no_show_reports_alert', 3) then
    for a in select id from public.profiles where role = 'admin' loop
      perform public.queue_notification(a.id, 'nobody_here_admin',
        jsonb_build_object('sale_id', s.id, 'sale_title', s.title, 'sale_day_id', sl.sale_day_id, 'reports', n),
        array['in_app', 'email']);
    end loop;
  end if;
end;
$$;

revoke all on function public.report_nobody_here(uuid, timestamptz) from public;
grant execute on function public.report_nobody_here(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- "Not ready to open?" (118, 122)
-- ---------------------------------------------------------------------------
-- What a delay would do, without doing it, for the seller's screen.
create or replace function public.delay_preview(p_sale_day_id uuid, p_minutes int, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day public.sale_days;
  tz text;
  new_open timestamptz;
  waiting int;
  lim int;
  reason text;
begin
  p_now := public.trusted_now(p_now);
  if not public.can_run_door(p_sale_day_id) then
    raise exception 'Door mode is for the family running this sale.' using errcode = '42501';
  end if;
  select sd.* into day from public.sale_days sd where sd.id = p_sale_day_id;
  select timezone into tz from public.sales where id = day.sale_id;
  reason := case
    when not day.slots_enabled then 'no_times'
    when day.delay_minutes is not null then 'already'
    when p_now < (day.day_date::timestamp at time zone tz) then 'too_early'
    when p_now > day.opens_at + make_interval(mins => public.setting_int('delay_open_until_minutes', 30)) then 'too_late'
    when p_minutes is null or p_minutes <= 0 or p_minutes % 15 <> 0
      or p_minutes > public.setting_int('delay_open_max_minutes', 30) then 'minutes'
  end;
  new_open := day.opens_at + make_interval(mins => coalesce(p_minutes, 0));
  select coalesce(sum(b.party_size), 0)::int into waiting
  from public.bookings b join public.slots sl on sl.id = b.slot_id
  where sl.sale_day_id = day.id and sl.starts_at < new_open
    and b.status in ('booked', 'checked_in', 'absent', 'tentative');
  lim := public.setting_int('catch_up_times', 2) * day.slot_capacity;
  return jsonb_build_object(
    'allowed', reason is null, 'reason', reason,
    'mode', case when waiting <= lim then 'catch_up' else 'move_back' end,
    'people_waiting', waiting, 'catch_up_limit', lim,
    'opens_at', day.opens_at, 'new_opens_at', new_open,
    'max_minutes', public.setting_int('delay_open_max_minutes', 30),
    'available_until', day.opens_at + make_interval(mins => public.setting_int('delay_open_until_minutes', 30)));
end;
$$;

revoke all on function public.delay_preview(uuid, int, timestamptz) from public;
grant execute on function public.delay_preview(uuid, int, timestamptz) to authenticated;

-- Do it. Once per day. Everyone affected is told; giving up a place never counts (122).
create or replace function public.delay_opening(p_sale_day_id uuid, p_minutes int, p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  day public.sale_days;
  preview jsonb;
  new_open timestamptz;
  shift interval;
  sale_title text;
  b record;
begin
  p_now := public.trusted_now(p_now);
  preview := public.delay_preview(p_sale_day_id, p_minutes, p_now);
  if not (preview ->> 'allowed')::boolean then
    raise exception '%', case preview ->> 'reason'
      when 'already' then 'You''ve already moved the opening time today. Call us if you need more help.'
      when 'too_early' then 'You can do this on the morning of the sale.'
      when 'too_late' then 'It''s too late to move the opening time now. Call us and we''ll help.'
      when 'no_times' then 'This day has no booked times.'
      else 'Choose 15 or 30 minutes.' end
      using errcode = 'P0001', hint = preview ->> 'reason';
  end if;
  select * into day from public.sale_days where id = p_sale_day_id for update;
  select title into sale_title from public.sales where id = day.sale_id;
  shift := make_interval(mins => p_minutes);
  new_open := day.opens_at + shift;

  if preview ->> 'mode' = 'catch_up' then
    -- Times before the new opening keep their bookings; those people go in together at opening.
    update public.slots set grace_until = new_open + (ends_at - starts_at)
    where sale_day_id = day.id and starts_at < new_open;
  else
    -- Every time moves back, keeping the order (members' hour still first). Two steps so the
    -- (sale_day_id, starts_at) key never collides mid-update.
    update public.slots set starts_at = starts_at + interval '100 years', ends_at = ends_at + interval '100 years'
    where sale_day_id = day.id;
    update public.slots set starts_at = starts_at - interval '100 years' + shift, ends_at = ends_at - interval '100 years' + shift
    where sale_day_id = day.id;
    update public.sale_days set booked_entry_until = least(booked_entry_until + shift, closes_at)
    where id = day.id and booked_entry_until is not null;
  end if;

  update public.sale_days set delay_minutes = p_minutes, delay_mode = preview ->> 'mode', delayed_at = p_now,
    doors_open_at = new_open
  where id = day.id;

  for b in
    select bk.id, bk.user_id, sl.starts_at, sl.grace_until
    from public.bookings bk join public.slots sl on sl.id = bk.slot_id
    where sl.sale_day_id = day.id and bk.status in ('booked', 'checked_in', 'absent', 'tentative')
      and (preview ->> 'mode' = 'move_back' or sl.grace_until is not null)
  loop
    perform public.queue_notification(b.user_id, 'sale_delayed',
      jsonb_build_object('booking_id', b.id, 'sale_id', day.sale_id, 'sale_title', sale_title,
        'minutes', p_minutes, 'mode', preview ->> 'mode',
        'new_time', case when preview ->> 'mode' = 'catch_up' then new_open else b.starts_at end),
      public.urgent_channels(b.user_id));
  end loop;

  return preview || jsonb_build_object('done', true);
end;
$$;

revoke all on function public.delay_opening(uuid, int, timestamptz) from public;
grant execute on function public.delay_opening(uuid, int, timestamptz) to authenticated;

-- "Give up my place" after a delay: a cancellation that never counts.
create or replace function public.give_up_after_delay(p_booking_id uuid, p_now timestamptz default now())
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
  if b.id is null or b.status not in ('booked', 'checked_in', 'absent', 'tentative') then
    raise exception 'This booking can''t be changed now.' using errcode = 'P0001';
  end if;
  update public.bookings set status = 'cancelled', cancel_reason = 'delay', cancelled_at = p_now, tentative_until = null
  where id = b.id;
  perform public.offer_freed_places(b.slot_id, p_now);
end;
$$;

revoke all on function public.give_up_after_delay(uuid, timestamptz) from public;
grant execute on function public.give_up_after_delay(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Seller's Bookings page: counts only (106, 111)
-- ---------------------------------------------------------------------------
create or replace function public.entry_overview(p_sale_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  p_now := public.trusted_now(p_now);
  if not (public.is_sale_family(p_sale_id) or public.is_admin()) then
    raise exception 'This page is for the family running this sale.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', sd.id, 'day_date', sd.day_date, 'opens_at', sd.opens_at, 'closes_at', sd.closes_at,
      'slots_enabled', sd.slots_enabled, 'slot_minutes', sd.slot_minutes, 'slot_capacity', sd.slot_capacity,
      'max_party', sd.max_party, 'walk_ins', sd.walk_ins, 'booked_entry_until', sd.booked_entry_until,
      'door_opened_at', sd.door_opened_at, 'delay_minutes', sd.delay_minutes, 'delay_mode', sd.delay_mode,
      'doors_open_at', sd.doors_open_at,
      'waitlist', (select count(*) from public.waitlist w where w.sale_day_id = sd.id and w.status in ('waiting', 'offered')),
      'booked_people', (select coalesce(sum(b.party_size), 0) from public.bookings b join public.slots sl on sl.id = b.slot_id
                        where sl.sale_day_id = sd.id and b.status in ('booked', 'checked_in', 'absent', 'admitted', 'tentative')),
      'slots', coalesce((select jsonb_agg(jsonb_build_object(
          'id', sl.id, 'starts_at', sl.starts_at, 'ends_at', sl.ends_at, 'capacity', sl.capacity,
          'members_only', sl.members_only, 'people', public.slot_people(sl.id, p_now)) order by sl.starts_at)
        from public.slots sl where sl.sale_day_id = sd.id), '[]'::jsonb)
    ) order by sd.day_date), '[]'::jsonb)
    from public.sale_days sd where sd.sale_id = p_sale_id
  );
end;
$$;

revoke all on function public.entry_overview(uuid, timestamptz) from public;
grant execute on function public.entry_overview(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Door manifest: also the opening delay
-- ---------------------------------------------------------------------------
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
    'doors_open_at', sd.doors_open_at,
    'booked_entry_until', sd.booked_entry_until,
    'walk_ins', sd.walk_ins,
    'walk_in_count', coalesce((select w.count from public.walk_in_counts w where w.sale_day_id = sd.id), 0),
    'checkin_open_minutes', public.setting_int('checkin_open_minutes', 30),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('id', sl.id, 'starts_at', sl.starts_at, 'ends_at', public.slot_ends(sl),
        'capacity', sl.capacity, 'members_only', sl.members_only) order by sl.starts_at)
      from public.slots sl where sl.sale_day_id = sd.id), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'slot_id', b.slot_id, 'code', b.code, 'name', public.door_name(p.display_name),
        'party_size', b.party_size, 'status', b.status, 'member', b.member_at_booking,
        'checked_in_at', b.checked_in_at, 'previous_slot_id', b.previous_slot_id,
        'cancel_reason', b.cancel_reason, 'changed_at', b.changed_at) order by sl.starts_at, b.created_at)
      from public.bookings b
      join public.slots sl on sl.id = b.slot_id
      left join public.profiles p on p.id = b.user_id
      where sl.sale_day_id = sd.id and b.status in ('booked', 'checked_in', 'absent', 'admitted', 'missed')), '[]'::jsonb)
  ) into result
  from public.sale_days sd join public.sales s on s.id = sd.sale_id
  where sd.id = p_sale_day_id;
  return result;
end;
$$;

-- Live status on the listing: also the delayed opening.
drop function public.sale_live_status(uuid, timestamptz);
create function public.sale_live_status(p_sale_id uuid, p_now timestamptz default now())
returns table (open_now boolean, admitting_starts_at timestamptz, walk_ins_from timestamptz, walk_ins_now boolean,
  doors_open_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_now >= coalesce(sd.doors_open_at, sd.opens_at),
    (select sl.starts_at from public.slots sl where sl.sale_day_id = sd.id
       and sl.starts_at <= p_now and sl.ends_at > p_now order by sl.starts_at desc limit 1),
    case when sd.walk_ins then coalesce(case when sd.slots_enabled then sd.booked_entry_until end, sd.opens_at) end,
    sd.walk_ins and (not sd.slots_enabled or p_now >= coalesce(sd.booked_entry_until, sd.closes_at)),
    sd.doors_open_at
  from public.sale_days sd
  where sd.sale_id = p_sale_id and public.is_public_sale(p_sale_id)
    and p_now >= sd.day_date::timestamp at time zone (select s.timezone from public.sales s where s.id = p_sale_id)
    and p_now < sd.closes_at;
$$;

revoke all on function public.sale_live_status(uuid, timestamptz) from public;
grant execute on function public.sale_live_status(uuid, timestamptz) to anon, authenticated, service_role;
