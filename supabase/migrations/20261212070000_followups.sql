-- Milestone 6 follow-ups (decisions 131–136): tidy times, adults book and children come free, leaving,
-- "Ask for help" instead of phone numbers, a search log without people, and Insights for admins and families.

-- ---------------------------------------------------------------------------
-- Tidy times (131) and adults (133)
-- ---------------------------------------------------------------------------
update public.sale_days set slot_minutes = case when slot_minutes < 15 then 15 else 30 end
where slot_minutes not in (15, 30);
alter table public.sale_days drop constraint sale_days_slot_minutes_check;
alter table public.sale_days add constraint sale_days_slot_minutes_check check (slot_minutes in (15, 30));

update public.sale_days set max_party = 2 where max_party > 2;
alter table public.sale_days drop constraint sale_days_max_party_check;
alter table public.sale_days add constraint sale_days_max_party_check check (max_party between 1 and 2);

-- ---------------------------------------------------------------------------
-- Who came, and leaving (133, 134)
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column arrived_adults int check (arrived_adults between 0 and 10),
  add column arrived_kids int check (arrived_kids between 0 and 20),
  add column left_at timestamptz,
  add constraint bookings_left_after_admitted check (left_at is null or (admitted_at is not null and left_at >= admitted_at));

alter table public.door_events drop constraint door_events_kind_check;
alter table public.door_events add constraint door_events_kind_check
  check (kind in ('check_in', 'absent', 'admit', 'leave', 'walk_in'));

-- Door taps: 'leave', and who came on 'admit'.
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
    if kind in ('check_in', 'absent', 'admit', 'leave') then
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
          arrived_adults = least(greatest(coalesce((e ->> 'adults')::int, b.party_size), 0), 10),
          arrived_kids = least(greatest(coalesce((e ->> 'kids')::int, 0), 0), 20),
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

    elsif kind = 'leave' then
      -- "They've left" (134). The buyer's "I've left" may have come first; the first one is kept.
      if b.status = 'admitted' and b.left_at is null then
        update public.bookings set left_at = greatest(at, coalesce(b.admitted_at, at)) where id = b.id;
        update public.door_events set applied = true where id = ev_id;
        applied := applied + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', applied, 'skipped', skipped, 'synced_at', p_now);
end;
$$;


revoke all on function public.door_sync(uuid, jsonb, timestamptz) from public, anon;
grant execute on function public.door_sync(uuid, jsonb, timestamptz) to authenticated;

-- "I've left" on the buyer's ticket (134). The door's "They've left" may have come first.
create or replace function public.i_have_left(p_booking_id uuid, p_now timestamptz default now())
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
  if b.id is null then
    raise exception 'We couldn''t find that booking.' using errcode = 'P0002';
  end if;
  if b.status <> 'admitted' then
    raise exception 'This is for after the family has let you in.' using errcode = 'P0001';
  end if;
  if b.left_at is null then
    update public.bookings set left_at = greatest(p_now, b.admitted_at) where id = b.id;
  end if;
end;
$$;

revoke all on function public.i_have_left(uuid, timestamptz) from public, anon;
grant execute on function public.i_have_left(uuid, timestamptz) to authenticated;

-- Door list: who came and who has left.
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
        'left_at', b.left_at, 'arrived_adults', b.arrived_adults, 'arrived_kids', b.arrived_kids,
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

-- Opening and closing times on the hour or half hour (131).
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

  -- Tidy times (131): opening and closing on the hour or half hour.
  if exists (select 1 from jsonb_array_elements(p_days) x, unnest(array[x ->> 'open', x ->> 'close']) t
             where t is null or extract(minute from t::time) not in (0, 30) or extract(second from t::time) <> 0) then
    raise exception 'Opening and closing times are on the hour or half hour.' using errcode = '22023';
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


revoke all on function public.save_sale_days(uuid, jsonb) from public, anon;
grant execute on function public.save_sale_days(uuid, jsonb) to authenticated;

-- The buyer's bookings: when they were let in and left.
drop function public.my_bookings(timestamptz);
create or replace function public.my_bookings(p_now timestamptz default now())
returns table (
  id uuid, sale_id uuid, sale_title text, sale_slug text, display_name text, suburb text, timezone text,
  status text, code text, party_size int, cancel_reason text, tentative_until timestamptz,
  slot_id uuid, starts_at timestamptz, ends_at timestamptz, members_only boolean,
  previous_starts_at timestamptz, sale_day_id uuid, day_date date, opens_at timestamptz, closes_at timestamptz,
  doors_open_at timestamptz, delay_minutes int, delay_mode text, walk_ins_from timestamptz,
  checkin_opens_at timestamptz, checked_in_at timestamptz, delay_notice_id uuid, created_at timestamptz,
  admitted_at timestamptz, left_at timestamptz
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
    b.created_at, b.admitted_at, b.left_at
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

-- ---------------------------------------------------------------------------
-- Ask for help (132)
-- ---------------------------------------------------------------------------
create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  sale_id uuid references public.sales (id) on delete set null,
  topic text not null default 'general'
    check (topic in ('general', 'door', 'opening', 'booking', 'setup', 'listing')),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  -- Started by us (e.g. a set-up offer from onboarding), not by the person.
  started_by_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz
);

create index help_requests_user_idx on public.help_requests (user_id, last_message_at desc);
create index help_requests_open_idx on public.help_requests (status, last_message_at);

create table public.help_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  from_admin boolean not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index help_messages_request_idx on public.help_messages (request_id, created_at);

alter table public.help_requests enable row level security;
alter table public.help_messages enable row level security;

create policy "help_requests: own" on public.help_requests for select to authenticated
  using (user_id = (select auth.uid()));
create policy "help_requests: admins read" on public.help_requests for select to authenticated
  using ((select public.is_admin()));
create policy "help_messages: own" on public.help_messages for select to authenticated
  using (exists (select 1 from public.help_requests r where r.id = request_id and r.user_id = (select auth.uid())));
create policy "help_messages: admins read" on public.help_messages for select to authenticated
  using ((select public.is_admin()));
-- Written only through the functions below.

-- Sale day for this sale: from 3 hours before a day opens until it closes. Help then is urgent (push).
create or replace function public.is_sale_day(p_sale_id uuid, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.sale_days sd where sd.sale_id = p_sale_id
                 and p_now >= sd.opens_at - interval '3 hours' and p_now < sd.closes_at);
$$;
revoke all on function public.is_sale_day(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.notify_admins_of_help(p_request_id uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.help_requests;
  urgent boolean;
  who text;
  sale_title text;
  body text;
begin
  select * into r from public.help_requests where id = p_request_id;
  urgent := r.sale_id is not null and public.is_sale_day(r.sale_id, p_now);
  select coalesce(display_name, 'Someone') into who from public.profiles where id = r.user_id;
  select title into sale_title from public.sales where id = r.sale_id;
  select m.body into body from public.help_messages m where m.request_id = r.id order by m.created_at desc limit 1;
  perform public.queue_notification(p.id, 'help_request',
    jsonb_build_object('request_id', r.id, 'sale_id', r.sale_id, 'sale_title', sale_title, 'from', who,
                       'topic', r.topic, 'sale_day', urgent, 'excerpt', left(body, 200)),
    case when urgent then array['in_app', 'email', 'push'] else array['in_app', 'email'] end)
  from public.profiles p where p.role = 'admin';
end;
$$;
revoke all on function public.notify_admins_of_help(uuid, timestamptz) from public, anon, authenticated;

-- "What's happening?" A sale is attached only if the person runs it, helps at it or has booked it.
create or replace function public.ask_for_help(
  p_body text, p_topic text default 'general', p_sale_id uuid default null, p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  msg text := btrim(coalesce(p_body, ''));
  sale uuid;
  req uuid;
begin
  p_now := public.trusted_now(p_now);
  if uid is null then
    raise exception 'Please sign in to send us a message.' using errcode = '42501';
  end if;
  if char_length(msg) = 0 then
    raise exception 'Please tell us what''s happening.' using errcode = 'P0001';
  end if;
  if char_length(msg) > 1000 then
    raise exception 'Please keep it under 1,000 characters.' using errcode = 'P0001';
  end if;
  if coalesce(p_topic, 'general') not in ('general', 'door', 'opening', 'booking', 'setup', 'listing') then
    p_topic := 'general';
  end if;
  if (select count(*) from public.help_requests where user_id = uid and created_at > p_now - interval '1 hour') >= 5 then
    raise exception 'We''ve got your messages and will reply soon.' using errcode = 'P0001';
  end if;

  if p_sale_id is not null and (
    public.is_sale_family(p_sale_id)
    or exists (select 1 from public.bookings b where b.sale_id = p_sale_id and b.user_id = uid)
  ) then
    sale := p_sale_id;
  end if;

  insert into public.help_requests (user_id, sale_id, topic, created_at, last_message_at)
  values (uid, sale, coalesce(p_topic, 'general'), p_now, p_now)
  returning id into req;
  insert into public.help_messages (request_id, author_id, from_admin, body, created_at)
  values (req, uid, false, msg, p_now);
  perform public.notify_admins_of_help(req, p_now);
  return req;
end;
$$;
revoke all on function public.ask_for_help(text, text, uuid, timestamptz) from public, anon;
grant execute on function public.ask_for_help(text, text, uuid, timestamptz) to authenticated;

-- A reply in the conversation: by an admin (the person gets an app notification) or by the person.
create or replace function public.reply_to_help(p_request_id uuid, p_body text, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  r public.help_requests;
  admin boolean := public.is_admin();
  msg text := btrim(coalesce(p_body, ''));
  sale_title text;
begin
  p_now := public.trusted_now(p_now);
  select * into r from public.help_requests where id = p_request_id for update;
  if r.id is null or not (admin or r.user_id = uid) then
    raise exception 'We couldn''t find that message.' using errcode = 'P0002';
  end if;
  if char_length(msg) not between 1 and 1000 then
    raise exception 'Please write a message under 1,000 characters.' using errcode = 'P0001';
  end if;

  insert into public.help_messages (request_id, author_id, from_admin, body, created_at)
  values (r.id, uid, admin and r.user_id <> uid, msg, p_now);

  if admin and r.user_id <> uid then
    update public.help_requests set status = 'answered', last_message_at = p_now, closed_at = null where id = r.id;
    select title into sale_title from public.sales where id = r.sale_id;
    perform public.queue_notification(r.user_id, 'help_reply',
      jsonb_build_object('request_id', r.id, 'sale_id', r.sale_id, 'sale_title', sale_title, 'excerpt', left(msg, 200)),
      array['in_app', 'push']);
  else
    update public.help_requests set status = 'open', last_message_at = p_now, closed_at = null where id = r.id;
    perform public.notify_admins_of_help(r.id, p_now);
  end if;
end;
$$;
revoke all on function public.reply_to_help(uuid, text, timestamptz) from public, anon;
grant execute on function public.reply_to_help(uuid, text, timestamptz) to authenticated;

-- An admin starts a conversation (e.g. someone asked for a hand setting up their sale).
create or replace function public.start_help_conversation(
  p_user_id uuid, p_body text, p_sale_id uuid default null, p_topic text default 'setup', p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  req uuid;
  msg text := btrim(coalesce(p_body, ''));
  sale_title text;
begin
  p_now := public.trusted_now(p_now);
  if not public.is_admin() then
    raise exception 'Only our team can start a conversation.' using errcode = '42501';
  end if;
  if char_length(msg) not between 1 and 1000 then
    raise exception 'Please write a message under 1,000 characters.' using errcode = 'P0001';
  end if;
  insert into public.help_requests (user_id, sale_id, topic, status, started_by_admin, created_at, last_message_at)
  values (p_user_id, p_sale_id, coalesce(p_topic, 'setup'), 'answered', true, p_now, p_now)
  returning id into req;
  insert into public.help_messages (request_id, author_id, from_admin, body, created_at)
  values (req, (select auth.uid()), true, msg, p_now);
  select title into sale_title from public.sales where id = p_sale_id;
  perform public.queue_notification(p_user_id, 'help_reply',
    jsonb_build_object('request_id', req, 'sale_id', p_sale_id, 'sale_title', sale_title, 'excerpt', left(msg, 200)),
    array['in_app', 'push']);
  return req;
end;
$$;
revoke all on function public.start_help_conversation(uuid, text, uuid, text, timestamptz) from public, anon;
grant execute on function public.start_help_conversation(uuid, text, uuid, text, timestamptz) to authenticated;

create or replace function public.close_help_request(p_request_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  p_now := public.trusted_now(p_now);
  update public.help_requests set status = 'closed', closed_at = p_now
  where id = p_request_id and (user_id = (select auth.uid()) or public.is_admin());
  if not found then
    raise exception 'We couldn''t find that message.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.close_help_request(uuid, timestamptz) from public, anon;
grant execute on function public.close_help_request(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Search log (135): no user, IP or session. Written by the server with the service role.
-- ---------------------------------------------------------------------------
create table public.search_log (
  id bigint generated always as identity primary key,
  query text check (char_length(query) <= 80),
  place text check (char_length(place) <= 80),
  results int not null default 0 check (results >= 0),
  created_at timestamptz not null default now(),
  check (query is not null or place is not null)
);

create index search_log_created_idx on public.search_log (created_at);

alter table public.search_log enable row level security;

create policy "search_log: admins read" on public.search_log for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Insights (136)
-- ---------------------------------------------------------------------------
-- Minutes between two times; null if either is missing.
create or replace function public.minutes_between(a timestamptz, b timestamptz)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select round((extract(epoch from b - a) / 60)::numeric, 1);
$$;

create or replace function public.admin_insights(
  p_from date, p_to date, p_state text default null, p_suburb text default null, p_now timestamptz default now()
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Insights are for our team.' using errcode = '42501';
  end if;
  p_now := public.trusted_now(p_now);

  with _ins_days as (
    select sd.id, sd.sale_id, sd.day_date, s.timezone as tz, sd.closes_at
    from public.sale_days sd join public.sales s on s.id = sd.sale_id
    where s.published_at is not null and s.status in ('scheduled', 'live', 'ended')
      and sd.day_date between p_from and p_to
      and (p_state is null or s.state = p_state)
      and (nullif(btrim(p_suburb), '') is null or s.suburb ilike btrim(p_suburb))
  ), _ins_bookings as (
    select b.status, b.cancel_reason, b.party_size, b.arrived_adults, b.arrived_kids, sl.starts_at,
      d.tz, b.checked_in_at, b.admitted_at, b.left_at, d.closes_at
    from public.bookings b
    join public.slots sl on sl.id = coalesce(b.slot_id, b.previous_slot_id)
    join _ins_days d on d.id = sl.sale_day_id
    where coalesce(b.cancel_reason, '') not in ('sale_changed', 'sale_cancelled')
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'sales', (select count(distinct sale_id) from _ins_days),
    'sale_days', (select count(*) from _ins_days),
    'by_area', coalesce((select jsonb_agg(x order by x.sales desc, x.suburb) from (
        select s.suburb, s.state, count(distinct s.id) as sales
        from public.sales s where s.id in (select sale_id from _ins_days)
        group by s.suburb, s.state order by 3 desc, 1 limit 15) x), '[]'::jsonb),
    'by_month', coalesce((select jsonb_agg(x order by x.month) from (
        select to_char(day_date, 'YYYY-MM') as month, count(*) as days from _ins_days group by 1) x), '[]'::jsonb),
    'by_weekday', coalesce((select jsonb_agg(x order by x.weekday) from (
        select extract(isodow from day_date)::int as weekday, count(*) as days from _ins_days group by 1) x), '[]'::jsonb),
    'photos_per_sale', (select round(avg(n), 1) from (
        select (select count(*) from public.sale_photos p where p.sale_id = s.id)
             + (select count(*) from public.item_photos ip join public.items i on i.id = ip.item_id where i.sale_id = s.id) as n
        from (select distinct sale_id as id from _ins_days) s) x),
    'items_per_sale', (select round(avg(n), 1) from (
        select (select count(*) from public.items i where i.sale_id = s.id) as n
        from (select distinct sale_id as id from _ins_days) s) x),
    'bookings', jsonb_build_object(
      'booked', (select count(*) from _ins_bookings where status <> 'cancelled' or cancel_reason in ('buyer', 'delay')),
      'adults_booked', (select coalesce(sum(party_size), 0) from _ins_bookings where status <> 'cancelled'),
      'came', (select count(*) from _ins_bookings where status = 'admitted'),
      'did_not_come', (select count(*) from _ins_bookings
                       where status in ('missed', 'absent')
                          or (status in ('booked', 'checked_in') and closes_at <= p_now)),
      'cancelled', (select count(*) from _ins_bookings where status = 'cancelled' and cancel_reason in ('buyer', 'delay')),
      'walk_ins', (select coalesce(sum(w.count), 0) from public.walk_in_counts w join _ins_days d on d.id = w.sale_day_id)
    ),
    'popular_times', coalesce((select jsonb_agg(x order by x.time) from (
        select to_char(starts_at at time zone tz, 'HH24:MI') as time, count(*) as bookings
        from _ins_bookings where status <> 'cancelled' group by 1) x), '[]'::jsonb),
    'arrival', (select jsonb_build_object(
        'tapped_here', count(*),
        'median_minutes', percentile_cont(0.5) within group (order by m),
        'early_15_plus', count(*) filter (where m < -15),
        'early_0_15', count(*) filter (where m >= -15 and m < 0),
        'late_0_15', count(*) filter (where m >= 0 and m < 15),
        'late_15_plus', count(*) filter (where m >= 15))
      from (select public.minutes_between(starts_at, checked_in_at) as m from _ins_bookings
            -- A door "let in" without an "I'm here" tap stamps both times the same; that isn't a tap.
            where checked_in_at is not null and checked_in_at is distinct from admitted_at) x),
    'let_in', (select jsonb_build_object(
        'count', count(*),
        'median_minutes', percentile_cont(0.5) within group (order by m),
        'average_minutes', round(avg(m), 1))
      from (select public.minutes_between(starts_at, admitted_at) as m from _ins_bookings
            where status = 'admitted' and admitted_at is not null) x),
    'stay', (select jsonb_build_object(
        'count', count(*),
        'median_minutes', percentile_cont(0.5) within group (order by m),
        'average_minutes', round(avg(m), 1))
      from (select public.minutes_between(admitted_at, left_at) as m from _ins_bookings where left_at is not null) x),
    'party', (select jsonb_build_object(
        'recorded', count(*),
        'adults_booked', coalesce(sum(party_size), 0),
        'adults_came', coalesce(sum(arrived_adults), 0),
        'children_came', coalesce(sum(arrived_kids), 0),
        'with_children', count(*) filter (where arrived_kids > 0),
        'booked_2_came_1', count(*) filter (where party_size = 2 and arrived_adults = 1),
        'booked_1_came_2', count(*) filter (where party_size = 1 and arrived_adults >= 2))
      from _ins_bookings where status = 'admitted' and arrived_adults is not null),
    'searches', coalesce((select jsonb_agg(x order by x.count desc, x.query) from (
        select lower(query) as query, count(*) as count from public.search_log
        where query is not null and created_at >= p_from and created_at < p_to + 1
        group by 1 order by 2 desc, 1 limit 20) x), '[]'::jsonb),
    'places_searched', coalesce((select jsonb_agg(x order by x.count desc, x.place) from (
        select lower(place) as place, count(*) as count from public.search_log
        where place is not null and created_at >= p_from and created_at < p_to + 1
        group by 1 order by 2 desc, 1 limit 10) x), '[]'::jsonb),
    'searches_with_no_results', (select count(*) from public.search_log
        where results = 0 and created_at >= p_from and created_at < p_to + 1)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_insights(date, date, text, text, timestamptz) from public, anon;
grant execute on function public.admin_insights(date, date, text, text, timestamptz) to authenticated;

-- "After your sale" for the family: one entry per day that has ended.
create or replace function public.sale_summary(p_sale_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_sale_family(p_sale_id) or public.is_admin()) then
    raise exception 'This summary is for the family running the sale.' using errcode = '42501';
  end if;
  p_now := public.trusted_now(p_now);
  return coalesce((
    select jsonb_agg(day_row order by (day_row ->> 'day_date'))
    from (
      select jsonb_build_object(
        'sale_day_id', sd.id,
        'day_date', sd.day_date,
        'slots_enabled', sd.slots_enabled,
        'booked', count(b.id) filter (where b.status <> 'cancelled' or b.cancel_reason in ('buyer', 'delay')),
        'came', count(b.id) filter (where b.status = 'admitted'),
        'did_not_come', count(b.id) filter (where b.status in ('missed', 'absent', 'booked', 'checked_in')),
        'cancelled', count(b.id) filter (where b.status = 'cancelled' and b.cancel_reason in ('buyer', 'delay')),
        'adults_came', coalesce(sum(coalesce(b.arrived_adults, b.party_size)) filter (where b.status = 'admitted'), 0),
        'children_came', coalesce(sum(b.arrived_kids) filter (where b.status = 'admitted'), 0),
        'walk_ins', coalesce((select w.count from public.walk_in_counts w where w.sale_day_id = sd.id), 0),
        'average_stay_minutes', round(avg(public.minutes_between(b.admitted_at, b.left_at)) filter (where b.left_at is not null)),
        'stays_recorded', count(b.id) filter (where b.left_at is not null),
        'busiest', coalesce((
          select jsonb_agg(t order by t.adults desc, t.starts_at) from (
            select sl.starts_at, sum(coalesce(bb.arrived_adults, bb.party_size)) as adults
            from public.bookings bb join public.slots sl on sl.id = bb.slot_id
            where sl.sale_day_id = sd.id and bb.status = 'admitted'
            group by sl.starts_at order by 2 desc, 1 limit 3) t), '[]'::jsonb)
      ) as day_row
      from public.sale_days sd
      left join public.slots sl on sl.sale_day_id = sd.id
      left join public.bookings b on b.slot_id = sl.id
        and coalesce(b.cancel_reason, '') not in ('sale_changed', 'sale_cancelled')
      where sd.sale_id = p_sale_id and sd.closes_at <= p_now
      group by sd.id
    ) days
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.sale_summary(uuid, timestamptz) from public, anon;
grant execute on function public.sale_summary(uuid, timestamptz) to authenticated;

revoke all on function public.minutes_between(timestamptz, timestamptz) from public, anon, authenticated;
