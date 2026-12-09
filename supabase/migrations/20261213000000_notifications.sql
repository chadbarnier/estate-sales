-- Milestone 7: notifications, saved searches, sale-day updates, Getting paid, share counts,
-- seller stats and the post-sale survey. Decisions 137-147 and the plan in docs/plans/milestone-7.md.
--
-- One pipeline: every message is a queued row in public.notifications, written only by
-- queue_notification(). Scheduled events are SQL functions that take p_now (through trusted_now) and
-- write rows with a dedupe key, so a job that runs twice, or late, still sends each message once.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('sms_enabled', 'false'::jsonb),
  ('quiet_hours_start', '21'::jsonb),
  ('quiet_hours_end', '7'::jsonb),
  ('sale_updates_per_day', '4'::jsonb),
  ('update_max_chars', '140'::jsonb),
  ('booking_digest_hour', '18'::jsonb),
  ('alert_digest_hour', '7'::jsonb),
  ('seller_reminder_hours', '[24, 2]'::jsonb),
  ('slot_reminder_hours', '2'::jsonb),
  ('survey_hour', '9'::jsonb),
  ('saved_searches_free', '1'::jsonb),
  ('saved_searches_paid', '20'::jsonb)
on conflict (key) do nothing;

-- The phone and email contact setting went with decision 132.
delete from public.app_settings where key = 'support_contact';

create or replace function public.setting_bool(p_key text, p_default boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = p_key and jsonb_typeof(value) = 'boolean'), p_default);
$$;

revoke all on function public.setting_bool(text, boolean) from public;
grant execute on function public.setting_bool(text, boolean) to anon, authenticated, service_role;

create or replace function public.setting_text(p_key text, p_default text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value #>> '{}' from public.app_settings where key = p_key and jsonb_typeof(value) = 'string'), p_default);
$$;

revoke all on function public.setting_text(text, text) from public;
grant execute on function public.setting_text(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Notifications: dedupe key and attempts
-- ---------------------------------------------------------------------------
alter table public.notifications add column dedupe_key text;
alter table public.notifications add column attempts int not null default 0;
create unique index notifications_dedupe_idx on public.notifications (dedupe_key, channel) where dedupe_key is not null;

-- No SMS for launch (decision 137): old queued text messages are recorded as not sent.
update public.notifications set status = 'logged', payload = payload || '{"note": "SMS off (decision 137)"}'::jsonb
where channel = 'sms' and status = 'queued';

-- ---------------------------------------------------------------------------
-- Preferences
-- ---------------------------------------------------------------------------
-- `off` lists "group:channel" pairs the person turned off, for example 'saved:push'.
-- Groups that can be turned off: bookings, saved, alerts, marketing. Everything else (changes to a
-- booked sale, waitlist offers, account and seller messages) always goes. Marketing is opt-in.
create table public.notification_prefs (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  off text[] not null default '{}' check (off <@ array[
    'bookings:push', 'bookings:email', 'saved:push', 'saved:email', 'alerts:push', 'alerts:email',
    'marketing:push', 'marketing:email']),
  marketing boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.notification_prefs enable row level security;

create policy "notification_prefs: owner reads" on public.notification_prefs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notification_prefs: owner inserts" on public.notification_prefs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "notification_prefs: owner updates" on public.notification_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update on public.notification_prefs to authenticated;

-- Which preference group a message type belongs to; null = always sent.
create or replace function public.notification_group(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_type in ('booking_confirmed', 'slot_reminder') then 'bookings'
    when p_type in ('address_revealed', 'sale_update', 'saved_sale_changed', 'saved_sale_cancelled') then 'saved'
    when p_type in ('search_alert', 'alert_digest') then 'alerts'
    when p_type like 'marketing_%' then 'marketing'
    else null
  end;
$$;

-- ---------------------------------------------------------------------------
-- Push subscriptions (has_push() looks for this table and starts working now)
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  keys jsonb not null check (keys ? 'p256dh' and keys ? 'auth'),
  user_agent text check (length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: owner reads" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push_subscriptions: owner deletes" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.push_subscriptions to authenticated;

-- A browser's endpoint belongs to whoever is signed in on it now (a shared phone moves it across).
create or replace function public.save_push_subscription(p_endpoint text, p_keys jsonb, p_user_agent text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  result uuid;
begin
  if uid is null then raise exception 'Please sign in.' using errcode = '42501'; end if;
  insert into public.push_subscriptions (user_id, endpoint, keys, user_agent)
  values (uid, p_endpoint, p_keys, left(p_user_agent, 300))
  on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys,
    user_agent = excluded.user_agent
  returning id into result;
  return result;
end;
$$;

revoke all on function public.save_push_subscription(text, jsonb, text) from public, anon;
grant execute on function public.save_push_subscription(text, jsonb, text) to authenticated;

-- Email for anyone we can't reach by push (decisions 103, 138).
create or replace function public.push_or_email(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.has_push(p_user_id) then array['push', 'in_app'] else array['email', 'in_app'] end;
$$;

revoke all on function public.push_or_email(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- queue_notification: the one way in. Drops SMS while it's off, channels the person turned off,
-- and marketing for anyone who hasn't opted in or is a family in bereavement mode. A dedupe key
-- makes a repeat do nothing.
-- ---------------------------------------------------------------------------
create or replace function public.queue_notification(
  p_user_id uuid, p_type text, p_payload jsonb, p_channels text[], p_dedupe_key text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  grp text := public.notification_group(p_type);
  prefs public.notification_prefs;
  chans text[];
  n int;
begin
  if p_user_id is null then return 0; end if;
  select * into prefs from public.notification_prefs where user_id = p_user_id;

  if grp = 'marketing' and (not coalesce(prefs.marketing, false) or exists (
      select 1 from public.seller_profiles sp where sp.user_id = p_user_id and (sp.seller_mode = 'bereavement' or sp.marketing_opt_out))) then
    return 0;
  end if;

  select coalesce(array_agg(distinct c), '{}') into chans
  from unnest(p_channels) c
  where c in ('email', 'sms', 'push', 'in_app')
    and (c <> 'sms' or public.setting_bool('sms_enabled', false))
    and (c = 'in_app' or grp is null or not ((grp || ':' || c) = any (coalesce(prefs.off, '{}'))));

  insert into public.notifications (user_id, type, payload, channel, status, dedupe_key)
  select p_user_id, p_type, coalesce(p_payload, '{}'::jsonb), c, 'queued', p_dedupe_key
  from unnest(chans) c
  on conflict (dedupe_key, channel) where dedupe_key is not null do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.queue_notification(uuid, text, jsonb, text[], text) from public, anon, authenticated;

-- The M6 signature, kept for its callers.
create or replace function public.queue_notification(p_user_id uuid, p_type text, p_payload jsonb, p_channels text[])
returns void
language sql
security definer
set search_path = ''
as $$
  select null::void from (select public.queue_notification(p_user_id, p_type, p_payload, p_channels, null)) x;
$$;

revoke all on function public.queue_notification(uuid, text, jsonb, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Delivery: the app claims rows one channel at a time. Push and SMS wait through quiet hours
-- (9pm-7am in the sale's timezone, else the launch timezone), except waitlist offers.
-- ---------------------------------------------------------------------------
create or replace function public.in_quiet_hours(p_at timestamptz, p_tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when public.setting_int('quiet_hours_start', 21) > public.setting_int('quiet_hours_end', 7)
      then extract(hour from p_at at time zone p_tz)::int >= public.setting_int('quiet_hours_start', 21)
        or extract(hour from p_at at time zone p_tz)::int < public.setting_int('quiet_hours_end', 7)
    else extract(hour from p_at at time zone p_tz)::int >= public.setting_int('quiet_hours_start', 21)
      and extract(hour from p_at at time zone p_tz)::int < public.setting_int('quiet_hours_end', 7)
  end;
$$;

create or replace function public.notification_tz(p_payload jsonb)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.timezone from public.sales s
     where (p_payload ->> 'sale_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and s.id = (p_payload ->> 'sale_id')::uuid),
    public.setting_text('launch_timezone', 'Australia/Sydney'));
$$;

revoke all on function public.notification_tz(jsonb) from public, anon, authenticated;

create or replace function public.notification_held(p_type text, p_channel text, p_payload jsonb, p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_channel in ('push', 'sms')
    and p_type <> 'waitlist_offer'
    and public.in_quiet_hours(p_now, public.notification_tz(p_payload));
$$;

revoke all on function public.notification_held(text, text, jsonb, timestamptz) from public, anon, authenticated;

create or replace function public.claim_notifications(p_channel text, p_limit int default 50, p_now timestamptz default null)
returns table (id uuid, user_id uuid, type text, payload jsonb, attempts int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
begin
  return query
  with picked as (
    select n.id from public.notifications n
    where n.status = 'queued' and n.channel = p_channel
      and not public.notification_held(n.type, n.channel, n.payload, t)
    order by n.created_at
    limit least(greatest(coalesce(p_limit, 50), 1), 500)
    for update skip locked
  )
  update public.notifications n set status = 'sending', attempts = n.attempts + 1
  from picked where n.id = picked.id
  returning n.id, n.user_id, n.type, n.payload, n.attempts;
end;
$$;

revoke all on function public.claim_notifications(text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_notifications(text, int, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Listing approved / needs changes (seller, email and push): from the review record.
-- ---------------------------------------------------------------------------
create or replace function public.queue_review_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sales;
begin
  select * into s from public.sales where id = new.sale_id;
  perform public.queue_notification(s.owner_id, 'listing_reviewed',
    jsonb_build_object('sale_id', s.id, 'sale_title', s.title, 'action', new.action, 'message', new.message,
      'slug', s.slug),
    array['email', 'push', 'in_app'], 'listing_reviewed:' || new.id);
  return new;
end;
$$;

revoke all on function public.queue_review_notification() from public, anon, authenticated;

create trigger sale_reviews_notify after insert on public.sale_reviews
  for each row execute function public.queue_review_notification();

-- ---------------------------------------------------------------------------
-- Sale changed or cancelled: buyers who only saved the sale hear too (decision 139). Booked buyers
-- are already told by the functions that move or cancel their booking.
-- ---------------------------------------------------------------------------
create or replace function public.saved_only_users(p_sale_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ss.user_id from public.saved_sales ss
  where ss.sale_id = p_sale_id
    and not exists (select 1 from public.bookings b where b.sale_id = p_sale_id and b.user_id = ss.user_id
                    and b.status in ('booked', 'checked_in', 'absent', 'tentative', 'cancelled')
                    and (b.status <> 'cancelled' or b.cancel_reason = 'sale_changed'));
$$;

revoke all on function public.saved_only_users(uuid) from public, anon, authenticated;

create or replace function public.notify_saved_sale_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.published_at is not null then
    for u in select public.saved_only_users(new.id) loop
      perform public.queue_notification(u, 'saved_sale_cancelled',
        jsonb_build_object('sale_id', new.id, 'sale_title', new.title),
        array['push', 'email', 'in_app'], 'saved_sale_cancelled:' || new.id || ':' || u);
    end loop;
  end if;
  return new;
end;
$$;

revoke all on function public.notify_saved_sale_cancelled() from public, anon, authenticated;

create trigger sales_notify_saved_cancelled after update of status on public.sales
  for each row execute function public.notify_saved_sale_cancelled();

create or replace function public.notify_saved_sale_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := coalesce(new.sale_id, old.sale_id);
  s public.sales;
  u uuid;
begin
  if tg_op = 'UPDATE' and old.opens_at is not distinct from new.opens_at
     and old.closes_at is not distinct from new.closes_at and old.day_date is not distinct from new.day_date then
    return null;
  end if;
  select * into s from public.sales where id = sid;
  if not found or s.published_at is null or s.status not in ('scheduled', 'live') then return null; end if;
  for u in select public.saved_only_users(sid) loop
    -- One message per change (transaction), however many days it touched.
    perform public.queue_notification(u, 'saved_sale_changed',
      jsonb_build_object('sale_id', sid, 'sale_title', s.title),
      array['push', 'email', 'in_app'], 'saved_sale_changed:' || sid || ':' || u || ':' || txid_current());
  end loop;
  return null;
end;
$$;

revoke all on function public.notify_saved_sale_changed() from public, anon, authenticated;

create trigger sale_days_notify_saved_changed after insert or update or delete on public.sale_days
  for each row execute function public.notify_saved_sale_changed();

-- ---------------------------------------------------------------------------
-- Scheduled: sale status moves to live and ended (decision 37)
-- ---------------------------------------------------------------------------
create or replace function public.update_sale_status(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  n int;
  m int;
begin
  update public.sales s set status = 'ended'
  where s.status in ('scheduled', 'live')
    and (select max(sd.closes_at) from public.sale_days sd where sd.sale_id = s.id) <= t;
  get diagnostics n = row_count;
  update public.sales s set status = 'live'
  where s.status = 'scheduled'
    and (select min(sd.opens_at) from public.sale_days sd where sd.sale_id = s.id) <= t;
  get diagnostics m = row_count;
  return n + m;
end;
$$;

revoke all on function public.update_sale_status(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled: address revealed (buyers who saved or booked, at their own tier's reveal time, 81)
-- Only for people who were waiting for it: saved or booked before their reveal time.
-- ---------------------------------------------------------------------------
create or replace function public.queue_reveals(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  r record;
  total int := 0;
begin
  for r in
    with sales_due as (
      select s.id, s.title, s.address_reveal_hours, min(sd.opens_at) as first_opens_at, max(sd.closes_at) as last_closes_at
      from public.sales s join public.sale_days sd on sd.sale_id = s.id
      where s.status in ('scheduled', 'live') and s.published_at is not null
      group by s.id
      having min(sd.opens_at) - make_interval(hours => greatest(s.address_reveal_hours,
               public.setting_int('free_address_reveal_hours', 2))) <= t
         and max(sd.closes_at) > t
    ), waiting as (
      select ss.sale_id, ss.user_id, ss.created_at as since from public.saved_sales ss
      union all
      select b.sale_id, b.user_id, b.created_at from public.bookings b
      where b.status in ('booked', 'checked_in', 'absent', 'tentative')
    ), people as (
      select w.sale_id, w.user_id, min(w.since) as since from waiting w
      where w.sale_id in (select id from sales_due) group by w.sale_id, w.user_id
    )
    select d.id as sale_id, d.title, p.user_id,
      case when public.member_tier_of(p.user_id) = 'paid'
        then d.first_opens_at - make_interval(hours => d.address_reveal_hours)
        else d.first_opens_at - make_interval(hours => public.setting_int('free_address_reveal_hours', 2))
      end as reveal_at
    from sales_due d join people p on p.sale_id = d.id
  loop
    continue when t < r.reveal_at;
    continue when (select min(x.since) from (
      select ss.created_at as since from public.saved_sales ss where ss.sale_id = r.sale_id and ss.user_id = r.user_id
      union all
      select b.created_at from public.bookings b where b.sale_id = r.sale_id and b.user_id = r.user_id
        and b.status in ('booked', 'checked_in', 'absent', 'tentative')) x) >= r.reveal_at;
    total := total + public.queue_notification(r.user_id, 'address_revealed',
      jsonb_build_object('sale_id', r.sale_id, 'sale_title', r.title),
      array['push', 'email', 'in_app'], 'address_revealed:' || r.sale_id || ':' || r.user_id);
  end loop;
  return total;
end;
$$;

revoke all on function public.queue_reveals(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled: seller reminders (24 h and 2 h before Day 1 opens, with the door mode link) and buyer
-- slot reminders (2 h before their time). SMS is off for launch, so sellers get email and in-app.
-- ---------------------------------------------------------------------------
create or replace function public.queue_reminders(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  hrs int[];
  r record;
  total int := 0;
  slot_hours int := public.setting_int('slot_reminder_hours', 2);
begin
  select coalesce(array_agg(x::int order by x::int desc), array[24, 2]) into hrs
  from public.app_settings a, jsonb_array_elements_text(a.value) x
  where a.key = 'seller_reminder_hours' and jsonb_typeof(a.value) = 'array';

  -- Sellers and active helpers. Each reminder only until the next one is due, so a sale approved
  -- late doesn't get both at once.
  for r in
    select s.id as sale_id, s.title, d.first_day_id, d.first_opens_at, h.h, h.next_h, m.user_id
    from public.sales s
    cross join lateral (
      select min(sd.opens_at) as first_opens_at, (array_agg(sd.id order by sd.day_date))[1] as first_day_id
      from public.sale_days sd where sd.sale_id = s.id) d
    cross join lateral (
      select x.h, lead(x.h) over (order by x.h desc) as next_h from unnest(hrs) x(h)) h
    cross join lateral (
      select s.owner_id as user_id
      union
      select sh.user_id from public.sale_helpers sh where sh.sale_id = s.id and sh.status = 'active') m
    where s.status in ('scheduled', 'live') and s.published_at is not null
      and t >= d.first_opens_at - make_interval(hours => h.h)
      and t < d.first_opens_at - make_interval(hours => coalesce(h.next_h, 0))
  loop
    total := total + public.queue_notification(r.user_id, 'sale_reminder',
      jsonb_build_object('sale_id', r.sale_id, 'sale_title', r.title, 'hours', r.h, 'opens_at', r.first_opens_at,
        'sale_day_id', r.first_day_id),
      array['email', 'sms', 'in_app'], 'sale_reminder:' || r.h || ':' || r.sale_id || ':' || r.user_id);
  end loop;

  -- Buyers: booked (not yet here), booked before the reminder time, the slot not started yet.
  for r in
    select b.id as booking_id, b.user_id, b.sale_id, b.code, sl.id as slot_id, sl.starts_at, s.title
    from public.bookings b
    join public.slots sl on sl.id = b.slot_id
    join public.sales s on s.id = b.sale_id
    where b.status = 'booked' and s.status in ('scheduled', 'live')
      and t >= sl.starts_at - make_interval(hours => slot_hours)
      and t < sl.starts_at
      and b.created_at < sl.starts_at - make_interval(hours => slot_hours)
  loop
    total := total + public.queue_notification(r.user_id, 'slot_reminder',
      jsonb_build_object('booking_id', r.booking_id, 'sale_id', r.sale_id, 'sale_title', r.title,
        'starts_at', r.starts_at, 'code', r.code),
      public.push_or_email(r.user_id) || array['sms'], 'slot_reminder:' || r.booking_id || ':' || r.slot_id);
  end loop;
  return total;
end;
$$;

revoke all on function public.queue_reminders(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled: the 6pm booking summary to the family, only when there are new bookings (142), daily
-- until the sale opens. It counts bookings made in the 24 hours to 6pm sale-local.
-- ---------------------------------------------------------------------------
create or replace function public.queue_booking_digests(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  hr int := public.setting_int('booking_digest_hour', 18);
  r record;
  total int := 0;
begin
  for r in
    select s.id as sale_id, s.title, s.owner_id, x.local_date, x.cutoff,
      (select count(*) from public.bookings b where b.sale_id = s.id and b.status <> 'cancelled'
         and b.created_at >= x.cutoff - interval '1 day' and b.created_at < x.cutoff)::int as new_bookings,
      (select coalesce(sum(b.party_size), 0) from public.bookings b where b.sale_id = s.id
         and b.status in ('booked', 'checked_in', 'absent', 'tentative'))::int as people
    from public.sales s
    cross join lateral (
      select (t at time zone s.timezone)::date as local_date,
             (((t at time zone s.timezone)::date + make_interval(hours => hr)) at time zone s.timezone) as cutoff) x
    where s.status = 'scheduled' and s.published_at is not null
      and t >= x.cutoff and t < x.cutoff + interval '1 hour'
      and (select min(sd.opens_at) from public.sale_days sd where sd.sale_id = s.id) > t
  loop
    continue when r.new_bookings = 0;
    total := total + public.queue_notification(r.owner_id, 'booking_digest',
      jsonb_build_object('sale_id', r.sale_id, 'sale_title', r.title, 'new_bookings', r.new_bookings,
        'people', r.people, 'date', r.local_date),
      array['email'], 'booking_digest:' || r.sale_id || ':' || r.local_date);
  end loop;
  return total;
end;
$$;

revoke all on function public.queue_booking_digests(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled: the post-sale survey, emailed at survey_hour sale-local the day after the last sale day.
-- ---------------------------------------------------------------------------
create or replace function public.queue_surveys(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  r record;
  total int := 0;
begin
  for r in
    select s.id as sale_id, s.title, s.owner_id, x.due
    from public.sales s
    cross join lateral (
      select (((select max(sd.day_date) from public.sale_days sd where sd.sale_id = s.id) + 1
               + make_interval(hours => public.setting_int('survey_hour', 9))) at time zone s.timezone) as due) x
    where s.status in ('scheduled', 'live', 'ended') and s.published_at is not null
      and t >= x.due and t < x.due + interval '2 days'
      and not exists (select 1 from public.sale_surveys sv where sv.sale_id = s.id)
  loop
    total := total + public.queue_notification(r.owner_id, 'sale_survey',
      jsonb_build_object('sale_id', r.sale_id, 'sale_title', r.title),
      array['email', 'in_app'], 'sale_survey:' || r.sale_id);
  end loop;
  return total;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduled: trial ending (3 days before) and annual renewal reminders, from our own job (147).
-- Payment failed is queued by the billing handler when the provider says so.
-- ---------------------------------------------------------------------------
create or replace function public.queue_membership_reminders(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  r record;
  total int := 0;
begin
  for r in
    select sub.id, sub.user_id, sub.trial_end from public.subscriptions sub
    where sub.status = 'trialing' and not sub.cancel_at_period_end and sub.trial_end is not null
      and t >= sub.trial_end - make_interval(days => public.setting_int('trial_reminder_days', 3))
      and t < sub.trial_end
  loop
    total := total + public.queue_notification(r.user_id, 'trial_ending',
      jsonb_build_object('subscription_id', r.id, 'trial_end', r.trial_end),
      array['email'], 'trial_ending:' || r.id || ':' || r.trial_end);
  end loop;

  for r in
    select sub.id, sub.user_id, sub.current_period_end from public.subscriptions sub
    where sub.status = 'active' and sub.plan = 'annual' and not sub.cancel_at_period_end
      and sub.current_period_end is not null
      and t >= sub.current_period_end - make_interval(days => public.setting_int('renewal_reminder_days', 14))
      and t < sub.current_period_end
  loop
    total := total + public.queue_notification(r.user_id, 'renewal_reminder',
      jsonb_build_object('subscription_id', r.id, 'renews_at', r.current_period_end),
      array['email'], 'renewal_reminder:' || r.id || ':' || r.current_period_end);
  end loop;
  return total;
end;
$$;

revoke all on function public.queue_membership_reminders(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Saved searches and keyword alerts
-- ---------------------------------------------------------------------------
create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  query text check (length(query) <= 100),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object'),
  center extensions.geography(point),
  radius_km int check (radius_km in (5, 10, 25, 50)),
  keyword_alert boolean not null default false,
  channel text not null default 'digest' check (channel in ('push', 'email', 'digest')),
  created_at timestamptz not null default now(),
  last_run_at timestamptz,
  check ((center is null) = (radius_km is null)),
  check (not keyword_alert or length(trim(coalesce(query, ''))) > 0)
);

create index saved_searches_user_idx on public.saved_searches (user_id);

alter table public.saved_searches enable row level security;

create policy "saved_searches: owner reads" on public.saved_searches for select to authenticated
  using (user_id = (select auth.uid()));
create policy "saved_searches: owner deletes" on public.saved_searches for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.saved_searches to authenticated;

-- Create or change a saved search. Free: 1, daily digest, no item alerts. Paid: up to 20, instant.
create or replace function public.save_search(
  p_id uuid, p_name text, p_query text, p_filters jsonb, p_lat double precision, p_lng double precision,
  p_radius_km int, p_keyword_alert boolean, p_channel text)
returns public.saved_searches
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tier text;
  lim int;
  result public.saved_searches;
  pt extensions.geography;
  q text := nullif(trim(left(coalesce(p_query, ''), 100)), '');
begin
  if uid is null then raise exception 'Please sign in.' using errcode = '42501'; end if;
  tier := public.member_tier_of(uid);
  lim := case when tier = 'paid' then public.setting_int('saved_searches_paid', 20)
              else public.setting_int('saved_searches_free', 1) end;
  if coalesce(p_keyword_alert, false) and tier <> 'paid' then
    raise exception 'Item alerts are for members.' using errcode = '42501';
  end if;
  if p_channel not in ('push', 'email', 'digest') then
    raise exception 'Choose how we tell you.' using errcode = '22023';
  end if;
  if tier <> 'paid' and p_channel <> 'digest' then
    raise exception 'Free accounts get one email each morning.' using errcode = '42501';
  end if;
  if (p_lat is null) <> (p_radius_km is null) or (p_lng is null) <> (p_radius_km is null) then
    raise exception 'Choose a place and a distance together.' using errcode = '22023';
  end if;
  if p_lat is not null then
    pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;

  if p_id is null then
    if (select count(*) from public.saved_searches where user_id = uid) >= lim then
      raise exception 'You can save % search%.', lim, case when lim = 1 then '' else 'es' end using errcode = 'P0001';
    end if;
    insert into public.saved_searches (user_id, name, query, filters, center, radius_km, keyword_alert, channel)
    values (uid, trim(p_name), q, coalesce(p_filters, '{}'::jsonb), pt, p_radius_km, coalesce(p_keyword_alert, false), p_channel)
    returning * into result;
  else
    update public.saved_searches set name = trim(p_name), query = q, filters = coalesce(p_filters, '{}'::jsonb),
      center = pt, radius_km = p_radius_km, keyword_alert = coalesce(p_keyword_alert, false), channel = p_channel
    where id = p_id and user_id = uid
    returning * into result;
    if not found then raise exception 'Saved search not found.' using errcode = 'P0002'; end if;
  end if;
  return result;
end;
$$;

revoke all on function public.save_search(uuid, text, text, jsonb, double precision, double precision, int, boolean, text)
  from public, anon;
grant execute on function public.save_search(uuid, text, text, jsonb, double precision, double precision, int, boolean, text)
  to authenticated;

-- Does a sale match a saved search? Text, place, sale type, categories, payment, access, walk-ins.
-- Dates aren't matched: a saved search is about what's coming, whenever it is.
create or replace function public.search_matches_sale(p_search public.saved_searches, p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sales s
    where s.id = p_sale_id
      and (p_search.query is null
           or s.search_tsv @@ websearch_to_tsquery('english'::regconfig, p_search.query)
           or extensions.word_similarity(p_search.query,
                coalesce(s.title, '') || ' ' || public.text_array_to_string(s.highlights)) >= 0.5)
      and (p_search.center is null or extensions.st_dwithin(s.fuzzed_center, p_search.center, p_search.radius_km * 1000.0))
      and (jsonb_array_length(coalesce(p_search.filters -> 'types', '[]')) = 0
           or s.sale_type in (select jsonb_array_elements_text(p_search.filters -> 'types')))
      and (jsonb_array_length(coalesce(p_search.filters -> 'categories', '[]')) = 0
           or s.categories && array(select jsonb_array_elements_text(p_search.filters -> 'categories')))
      and (jsonb_array_length(coalesce(p_search.filters -> 'payment', '[]')) = 0
           or s.payment_methods @> array(select jsonb_array_elements_text(p_search.filters -> 'payment')))
      and (jsonb_array_length(coalesce(p_search.filters -> 'access', '[]')) = 0
           or s.access_flags @> array(select jsonb_array_elements_text(p_search.filters -> 'access')))
      and (not coalesce((p_search.filters ->> 'walk_ins')::boolean, false)
           or exists (select 1 from public.sale_days sd where sd.sale_id = s.id and sd.walk_ins))
  );
$$;

revoke all on function public.search_matches_sale(public.saved_searches, uuid) from public, anon, authenticated;

-- Item alerts (paid): the words against standout items, within the place.
create or replace function public.search_matches_item(p_search public.saved_searches, p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items i join public.sales s on s.id = i.sale_id
    where i.id = p_item_id and p_search.query is not null
      and (i.search_tsv @@ websearch_to_tsquery('english'::regconfig, p_search.query)
           or extensions.word_similarity(p_search.query, coalesce(i.title, '')) >= 0.5)
      and (p_search.center is null or extensions.st_dwithin(s.fuzzed_center, p_search.center, p_search.radius_km * 1000.0))
  );
$$;

revoke all on function public.search_matches_item(public.saved_searches, uuid) from public, anon, authenticated;

-- When each published sale and standout item becomes visible, per tier (same rules as public_sales
-- and public_items). Alerts never fire before the person may see it.
create or replace function public.alert_candidates(p_since timestamptz, p_until timestamptz)
returns table (kind text, sale_id uuid, item_id uuid, title text, sale_title text, paid_from timestamptz, free_from timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with live as (
    select s.id, s.title, s.published_at, min(sd.opens_at) as first_opens_at, max(sd.closes_at) as last_closes_at
    from public.sales s join public.sale_days sd on sd.sale_id = s.id
    where s.status in ('scheduled', 'live') and s.published_at is not null and s.slug is not null
    group by s.id
  )
  select 'sale', l.id, null::uuid, l.title, l.title, l.published_at, l.published_at
  from live l where l.published_at <= p_until and l.last_closes_at > p_until
  union all
  select 'item', l.id, i.id, i.title, l.title,
    greatest(i.published_at, l.published_at, l.first_opens_at - make_interval(days => public.setting_int('paid_catalogue_max_days', 7))),
    greatest(i.published_at, l.published_at, l.first_opens_at - make_interval(hours => public.setting_int('catalogue_public_hours', 48)))
  from live l join public.items i on i.sale_id = l.id
  where i.status in ('for_sale', 'sold') and l.last_closes_at > p_until
    and exists (select 1 from public.item_photos ip where ip.item_id = i.id)
    and greatest(i.published_at, l.published_at) > p_since - interval '30 days';
$$;

revoke all on function public.alert_candidates(timestamptz, timestamptz) from public, anon, authenticated;

-- Instant alerts for members (push or email), every few minutes. Only what became visible to them
-- after they saved the search.
create or replace function public.match_saved_searches(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  ss public.saved_searches;
  c record;
  total int := 0;
  chans text[];
begin
  for ss in select * from public.saved_searches where channel in ('push', 'email') loop
    continue when public.member_tier_of(ss.user_id) <> 'paid';
    chans := case when ss.channel = 'push' then public.push_or_email(ss.user_id) else array['email', 'in_app'] end;
    for c in select * from public.alert_candidates(ss.created_at, t) a
             where a.paid_from <= t and a.paid_from >= ss.created_at
               and (a.kind = 'sale' or ss.keyword_alert)
    loop
      continue when c.kind = 'sale' and not public.search_matches_sale(ss, c.sale_id);
      continue when c.kind = 'item' and not public.search_matches_item(ss, c.item_id);
      total := total + public.queue_notification(ss.user_id, 'search_alert',
        jsonb_build_object('search_id', ss.id, 'search_name', ss.name, 'kind', c.kind, 'sale_id', c.sale_id,
          'item_id', c.item_id, 'title', c.title, 'sale_title', c.sale_title),
        chans, 'search_alert:' || ss.id || ':' || coalesce(c.item_id, c.sale_id));
    end loop;
    update public.saved_searches set last_run_at = t where id = ss.id;
  end loop;
  return total;
end;
$$;

revoke all on function public.match_saved_searches(timestamptz) from public, anon, authenticated;

-- The morning email: once a day at alert_digest_hour in the launch timezone (143), for searches set to
-- "one email each morning" (every free member's), only when something new is visible to them.
create or replace function public.queue_alert_digests(p_now timestamptz default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  tz text := public.setting_text('launch_timezone', 'Australia/Sydney');
  local_date date := (t at time zone tz)::date;
  start_at timestamptz := ((local_date + make_interval(hours => public.setting_int('alert_digest_hour', 7))) at time zone tz);
  ss public.saved_searches;
  tier text;
  since timestamptz;
  found jsonb;
  total int := 0;
begin
  if t < start_at or t >= start_at + interval '1 hour' then return 0; end if;
  for ss in select * from public.saved_searches loop
    tier := public.member_tier_of(ss.user_id);
    continue when ss.channel <> 'digest' and tier = 'paid';
    since := greatest(ss.created_at, coalesce(ss.last_run_at, ss.created_at), start_at - interval '1 day');
    select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'sale_id', x.sale_id, 'item_id', x.item_id,
             'title', x.title, 'sale_title', x.sale_title) order by x.vis), '[]'::jsonb)
    into found
    from (
      select a.*, case when tier = 'paid' then a.paid_from else a.free_from end as vis
      from public.alert_candidates(since, t) a
      where (a.kind = 'sale' or (ss.keyword_alert and tier = 'paid'))
    ) x
    where x.vis <= t and x.vis > since
      and ((x.kind = 'sale' and public.search_matches_sale(ss, x.sale_id))
           or (x.kind = 'item' and public.search_matches_item(ss, x.item_id)));
    if jsonb_array_length(found) > 0 then
      total := total + public.queue_notification(ss.user_id, 'alert_digest',
        jsonb_build_object('search_id', ss.id, 'search_name', ss.name, 'matches', found),
        array['email'], 'alert_digest:' || ss.id || ':' || local_date);
    end if;
    update public.saved_searches set last_run_at = t where id = ss.id;
  end loop;
  return total;
end;
$$;

revoke all on function public.queue_alert_digests(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sale-day updates (seller and helpers; 4 a day; pushed to booked and saved buyers)
-- ---------------------------------------------------------------------------
create table public.sale_updates (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  sale_day_id uuid references public.sale_days (id) on delete set null,
  author_id uuid references public.profiles (id) on delete set null,
  preset text check (preset in ('discount_day2', 'half_price_later', 'large_furniture', 'closing_early')),
  body text not null check (length(trim(body)) between 1 and 140),
  created_at timestamptz not null default now()
);

create index sale_updates_sale_idx on public.sale_updates (sale_id, created_at desc);

alter table public.sale_updates enable row level security;

create policy "sale_updates: family reads" on public.sale_updates for select to authenticated
  using (public.is_sale_family(sale_id));
create policy "sale_updates: family deletes" on public.sale_updates for delete to authenticated
  using (public.is_sale_family(sale_id));

grant select, delete on public.sale_updates to authenticated;

create or replace function public.post_sale_update(p_sale_id uuid, p_preset text, p_body text, p_now timestamptz default null)
returns public.sale_updates
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
  s public.sales;
  day public.sale_days;
  result public.sale_updates;
  body text := trim(coalesce(p_body, ''));
  u uuid;
begin
  if not public.is_sale_family(p_sale_id) then
    raise exception 'Only the family and helpers can post updates.' using errcode = '42501';
  end if;
  select * into s from public.sales where id = p_sale_id for update;
  if s.status not in ('scheduled', 'live') or s.published_at is null then
    raise exception 'Updates are for sales that are on.' using errcode = '22023';
  end if;
  select * into day from public.sale_days where sale_id = p_sale_id and day_date = (t at time zone s.timezone)::date;
  if not found then
    raise exception 'You can post updates on the days of your sale.' using errcode = '22023';
  end if;
  if length(body) = 0 or length(body) > public.setting_int('update_max_chars', 140) then
    raise exception 'An update is 1 to % characters.', public.setting_int('update_max_chars', 140) using errcode = '22023';
  end if;
  if (select count(*) from public.sale_updates where sale_day_id = day.id) >= public.setting_int('sale_updates_per_day', 4) then
    raise exception 'You''ve posted % updates today, which is the most for one day.',
      public.setting_int('sale_updates_per_day', 4) using errcode = 'P0001';
  end if;

  insert into public.sale_updates (sale_id, sale_day_id, author_id, preset, body, created_at)
  values (p_sale_id, day.id, auth.uid(), p_preset, body, t)
  returning * into result;

  for u in
    select ss.user_id from public.saved_sales ss where ss.sale_id = p_sale_id
    union
    select b.user_id from public.bookings b where b.sale_id = p_sale_id
      and b.status in ('booked', 'checked_in', 'absent', 'tentative')
  loop
    perform public.queue_notification(u, 'sale_update',
      jsonb_build_object('sale_id', p_sale_id, 'sale_title', s.title, 'update_id', result.id, 'body', body),
      array['push', 'in_app'], 'sale_update:' || result.id || ':' || u);
  end loop;
  return result;
end;
$$;

revoke all on function public.post_sale_update(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.post_sale_update(uuid, text, text, timestamptz) to authenticated;

-- Updates on the sale page: anyone who can see the sale, while it's on or just ended.
create or replace function public.public_sale_updates(p_sale_id uuid)
returns table (id uuid, body text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.body, u.created_at from public.sale_updates u
  where u.sale_id = p_sale_id and public.is_public_sale(p_sale_id)
  order by u.created_at desc
  limit 8;
$$;

revoke all on function public.public_sale_updates(uuid) from public;
grant execute on function public.public_sale_updates(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Getting paid: PayID and bank details, the family and helpers only. Never in public_sales, any buyer
-- response or door mode's offline list (127). Admins don't see it either.
-- ---------------------------------------------------------------------------
create table public.sale_payment_details (
  sale_id uuid primary key references public.sales (id) on delete cascade,
  payid_name text check (length(payid_name) <= 80),
  payid text check (length(payid) <= 120),
  bank_account_name text check (length(bank_account_name) <= 80),
  bsb text check (bsb ~ '^\d{3}-?\d{3}$'),
  account_number text check (account_number ~ '^\d{4,10}$'),
  updated_at timestamptz not null default now()
);

alter table public.sale_payment_details enable row level security;

create policy "sale_payment_details: family reads" on public.sale_payment_details for select to authenticated
  using (public.is_sale_family(sale_id));
create policy "sale_payment_details: family inserts" on public.sale_payment_details for insert to authenticated
  with check (public.is_sale_family(sale_id));
create policy "sale_payment_details: family updates" on public.sale_payment_details for update to authenticated
  using (public.is_sale_family(sale_id)) with check (public.is_sale_family(sale_id));
create policy "sale_payment_details: family deletes" on public.sale_payment_details for delete to authenticated
  using (public.is_sale_family(sale_id));

revoke all on public.sale_payment_details from anon;
grant select, insert, update, delete on public.sale_payment_details to authenticated;

-- ---------------------------------------------------------------------------
-- Share clicks and page views (no personal data), and seller stats
-- ---------------------------------------------------------------------------
create table public.share_events (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  channel text not null check (channel in ('facebook', 'whatsapp', 'messenger', 'sms', 'email', 'copy', 'native', 'visit', 'download')),
  ref text check (ref in ('facebook', 'whatsapp', 'messenger', 'sms', 'email', 'copy', 'native', 'qr', 'post', 'story', 'event', 'sign', 'flyer')),
  created_at timestamptz not null default now()
);

create index share_events_sale_idx on public.share_events (sale_id, created_at);

alter table public.share_events enable row level security;

create policy "share_events: family reads" on public.share_events for select to authenticated
  using (public.is_sale_family(sale_id));
create policy "share_events: admins read" on public.share_events for select to authenticated
  using (public.is_admin());

grant select on public.share_events to authenticated;

create table public.page_views (
  sale_id uuid not null references public.sales (id) on delete cascade,
  day date not null,
  views int not null default 0,
  primary key (sale_id, day)
);

alter table public.page_views enable row level security;

create policy "page_views: family reads" on public.page_views for select to authenticated
  using (public.is_sale_family(sale_id));
create policy "page_views: admins read" on public.page_views for select to authenticated
  using (public.is_admin());

grant select on public.page_views to authenticated;

-- A share button was tapped (sale page or the family's Share your sale screen).
create or replace function public.record_share(p_sale_id uuid, p_channel text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_public_sale(p_sale_id) then return; end if;
  insert into public.share_events (sale_id, channel) values (p_sale_id, p_channel);
end;
$$;

revoke all on function public.record_share(uuid, text) from public;
grant execute on function public.record_share(uuid, text) to anon, authenticated, service_role;

-- A view of the sale page; with a ?ref= it also counts as a visit from a share. The family's own
-- views don't count.
create or replace function public.record_page_view(p_sale_id uuid, p_ref text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz text;
begin
  if not public.is_public_sale(p_sale_id) or public.is_sale_family(p_sale_id) then return; end if;
  select timezone into tz from public.sales where id = p_sale_id;
  insert into public.page_views (sale_id, day, views) values (p_sale_id, (now() at time zone tz)::date, 1)
  on conflict (sale_id, day) do update set views = public.page_views.views + 1;
  if p_ref in ('facebook', 'whatsapp', 'messenger', 'sms', 'email', 'copy', 'native', 'qr', 'post', 'story', 'event', 'sign', 'flyer') then
    insert into public.share_events (sale_id, channel, ref) values (p_sale_id, 'visit', p_ref);
  end if;
end;
$$;

revoke all on function public.record_page_view(uuid, text) from public;
grant execute on function public.record_page_view(uuid, text) to anon, authenticated, service_role;

-- Seller stats: counts only, never who.
create or replace function public.sale_stats(p_sale_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_sale_family(p_sale_id) or public.is_admin()) then
    raise exception 'Not your sale.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'views', (select coalesce(sum(views), 0) from public.page_views where sale_id = p_sale_id),
    'views_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'views', views) order by day), '[]')
                     from public.page_views where sale_id = p_sale_id),
    'saves', (select count(*) from public.saved_sales where sale_id = p_sale_id),
    'shares_by_channel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (
        select channel, count(*) as n from public.share_events
        where sale_id = p_sale_id and channel not in ('visit', 'download') group by channel) x),
    'visits_by_ref', (select coalesce(jsonb_object_agg(ref, n), '{}') from (
        select ref, count(*) as n from public.share_events
        where sale_id = p_sale_id and channel = 'visit' group by ref) x),
    'share_visits', (select count(*) from public.share_events where sale_id = p_sale_id and channel = 'visit'),
    'places', (select coalesce(sum(capacity), 0) from public.slots where sale_id = p_sale_id),
    'booked_people', (select coalesce(sum(b.party_size), 0) from public.bookings b
                      where b.sale_id = p_sale_id and b.status in ('booked', 'checked_in', 'absent', 'tentative')),
    'checked_in', (select count(*) from public.bookings b where b.sale_id = p_sale_id and b.checked_in_at is not null),
    'bookings_by_slot', (select coalesce(jsonb_agg(jsonb_build_object('starts_at', sl.starts_at, 'capacity', sl.capacity,
        'people', (select coalesce(sum(b.party_size), 0) from public.bookings b
                   where b.slot_id = sl.id and b.status in ('booked', 'checked_in', 'absent', 'tentative'))) order by sl.starts_at), '[]')
      from public.slots sl where sl.sale_id = p_sale_id)
  );
end;
$$;

revoke all on function public.sale_stats(uuid) from public, anon;
grant execute on function public.sale_stats(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The post-sale survey
-- ---------------------------------------------------------------------------
create table public.sale_surveys (
  sale_id uuid primary key references public.sales (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text check (length(comment) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.sale_surveys enable row level security;

create policy "sale_surveys: owner reads" on public.sale_surveys for select to authenticated
  using (public.is_sale_owner(sale_id));
create policy "sale_surveys: admins read" on public.sale_surveys for select to authenticated
  using (public.is_admin());

grant select on public.sale_surveys to authenticated;

create or replace function public.submit_sale_survey(p_sale_id uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_sale_owner(p_sale_id) then
    raise exception 'Not your sale.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sales s where s.id = p_sale_id and s.published_at is not null
                 and (select min(sd.opens_at) from public.sale_days sd where sd.sale_id = s.id) <= now()) then
    raise exception 'The survey opens once your sale has started.' using errcode = '22023';
  end if;
  insert into public.sale_surveys (sale_id, user_id, rating, comment)
  values (p_sale_id, auth.uid(), p_rating, nullif(trim(left(coalesce(p_comment, ''), 2000)), ''))
  on conflict (sale_id) do nothing;
end;
$$;

revoke all on function public.submit_sale_survey(uuid, int, text) from public, anon;
grant execute on function public.submit_sale_survey(uuid, int, text) to authenticated;

-- queue_surveys reads sale_surveys, so it's created after the table.
revoke all on function public.queue_surveys(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Share kit template (decision 140)
-- ---------------------------------------------------------------------------
alter table public.sales add column share_template int not null default 1 check (share_template between 1 and 3);

-- ---------------------------------------------------------------------------
-- One job for all the scheduled notifications, called every 5 minutes by pg_cron.
-- ---------------------------------------------------------------------------
create or replace function public.run_notification_jobs(p_now timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := public.trusted_now(p_now);
begin
  return jsonb_build_object(
    'status', public.update_sale_status(t),
    'reveals', public.queue_reveals(t),
    'reminders', public.queue_reminders(t),
    'booking_digests', public.queue_booking_digests(t),
    'surveys', public.queue_surveys(t),
    'membership', public.queue_membership_reminders(t),
    'alerts', public.match_saved_searches(t),
    'alert_digests', public.queue_alert_digests(t));
end;
$$;

revoke all on function public.run_notification_jobs(timestamptz) from public, anon, authenticated;
