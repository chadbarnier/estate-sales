-- Supabase's API connection loads the safeupdate extension, which refuses DELETE without a WHERE.
-- generate_slots and place_rescheduled_bookings cleared their temp tables that way, so saving a
-- sale's dates from the app failed (the SQL tests run as postgres, where it's allowed).
-- Same functions, with `where true`.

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
  delete from _wanted_slots where true;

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
  delete from pg_temp._orphans where true;
end;
$$;

revoke all on function public.place_rescheduled_bookings(uuid, jsonb) from public;
