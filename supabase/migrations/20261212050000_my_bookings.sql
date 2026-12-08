-- What the buyer's screens read: their bookings with times and the sale, and their places in line.
-- Both only ever return the caller's own rows. No new tables, so no new RLS.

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
