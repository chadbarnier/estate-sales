-- Milestone 2: seller onboarding, care programme, listings, photos, admin review.
-- Every table has RLS enabled and its policies defined in this file.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Today's date in the launch city (Sydney). Used for due dates and "is this date in the future".
create or replace function public.local_today(tz text default 'Australia/Sydney')
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone tz)::date;
$$;

-- Adds n business days (Mon–Fri). Public holidays are not considered.
create or replace function public.add_business_days(start_date date, n int)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  d date := start_date;
  added int := 0;
begin
  while added < n loop
    d := d + 1;
    if extract(isodow from d) < 6 then
      added := added + 1;
    end if;
  end loop;
  return d;
end;
$$;

-- True when every element is non-empty and at most max_len characters.
create or replace function public.all_short(arr text[], max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(char_length(trim(x)) between 1 and max_len), true) from unnest(arr) as x;
$$;

-- ---------------------------------------------------------------------------
-- Seller profiles (private: owner and admins only)
-- ---------------------------------------------------------------------------
create table public.seller_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seller_mode text not null default 'standard' check (seller_mode in ('bereavement', 'care_move', 'standard')),
  sale_reason text check (sale_reason in ('loss', 'care', 'downsizing', 'moving', 'other')),
  reason_other text check (char_length(reason_other) <= 200),
  care_card_opt_in boolean,
  card_recipient_name text check (char_length(card_recipient_name) <= 120),
  card_postal_address jsonb,
  loved_one_first_name text check (char_length(loved_one_first_name) <= 60),
  move_in_date date,
  sale_suburb text check (char_length(sale_suburb) <= 80),
  sale_postcode text check (sale_postcode ~ '^[0-9]{4}$'),
  sale_timing text check (sale_timing in ('this_month', 'next_month', 'not_sure')),
  helpers_expected boolean,
  concierge_requested boolean not null default false,
  concierge_preferred_time text check (char_length(concierge_preferred_time) <= 120),
  marketing_opt_out boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.seller_profiles is 'Private onboarding answers. Never shown on listings. Bereavement details are deleted 90 days after the last sale ends (Milestone 7 job).';

alter table public.seller_profiles enable row level security;

create policy "seller_profiles: owner reads" on public.seller_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "seller_profiles: admins read" on public.seller_profiles for select to authenticated
  using ((select public.is_admin()));
create policy "seller_profiles: owner creates" on public.seller_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "seller_profiles: owner updates" on public.seller_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- seller_mode is derived from the answer, never chosen by the client.
-- Bereavement also switches marketing off. Card details are dropped if the reason changes away from a loss.
create or replace function public.derive_seller_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.seller_mode := case new.sale_reason
    when 'loss' then 'bereavement'
    when 'care' then 'care_move'
    else 'standard'
  end;

  if new.seller_mode = 'bereavement' then
    new.marketing_opt_out := true;
  else
    new.care_card_opt_in := null;
    new.card_recipient_name := null;
    new.card_postal_address := null;
    new.loved_one_first_name := null;
  end if;

  if new.seller_mode <> 'care_move' then
    new.move_in_date := null;
  end if;

  if new.sale_reason <> 'other' or new.sale_reason is null then
    new.reason_other := null;
  end if;

  if new.care_card_opt_in is not true then
    new.card_recipient_name := null;
    new.card_postal_address := null;
    new.loved_one_first_name := null;
  end if;

  if tg_op = 'UPDATE' and current_user in ('anon', 'authenticated') then
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

create trigger derive_seller_mode
  before insert or update on public.seller_profiles
  for each row execute function public.derive_seller_mode();

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  slug text unique,
  title text check (char_length(title) <= 80),
  sale_type text check (sale_type in ('estate', 'downsizing', 'moving')),
  description text check (char_length(description) <= 2000),
  highlights text[] not null default '{}' check (cardinality(highlights) <= 5 and public.all_short(highlights, 40)),
  categories text[] not null default '{}' check (categories <@ array[
    'furniture', 'mid_century', 'antiques', 'art', 'china_glass', 'kitchenware', 'tools_workshop', 'garden',
    'books', 'vinyl_music', 'collectables', 'jewellery', 'clothing_textiles', 'electronics', 'appliances',
    'outdoor_camping', 'toys', 'sewing_craft', 'vehicles_trailers', 'other'
  ]::text[]),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'scheduled', 'live', 'ended', 'cancelled', 'rejected')),
  display_name text check (char_length(display_name) <= 60),
  street text check (char_length(street) <= 120),
  suburb text check (char_length(suburb) <= 80),
  state text check (state in ('NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'ACT', 'NT')),
  postcode text check (postcode ~ '^[0-9]{4}$'),
  location extensions.geography(point, 4326),
  fuzzed_center extensions.geography(point, 4326),
  timezone text not null default 'Australia/Sydney',
  address_reveal_hours int not null default 48 check (address_reveal_hours in (24, 48, 72)),
  parking_notes text check (char_length(parking_notes) <= 300),
  access_flags text[] not null default '{}'
    check (access_flags <@ array['stairs', 'single_level', 'wheelchair', 'steep_driveway']::text[]),
  access_notes text check (char_length(access_notes) <= 300),
  payment_methods text[] not null default '{}'
    check (payment_methods <@ array['cash', 'payid', 'bank_transfer', 'card']::text[]),
  pricing_style text check (pricing_style in ('priced', 'offers_welcome', 'make_offer')),
  large_item_pickup text check (char_length(large_item_pickup) <= 300),
  trailer_needed boolean not null default false,
  house_rules text check (char_length(house_rules) <= 300),
  wet_weather text check (char_length(wet_weather) <= 300),
  contact_preference text not null default 'in_app' check (contact_preference in ('in_app', 'phone_after_booking')),
  cover_photo_id uuid,
  first_hour_minutes int not null default 60 check (first_hour_minutes between 60 and 90),
  review_message text,
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sales_owner_idx on public.sales (owner_id);
create index sales_status_idx on public.sales (status);
create index sales_location_idx on public.sales using gist (location);

alter table public.sales enable row level security;

-- A sale the seller may still change. In review it's locked so the admin reviews what they see.
create or replace function public.sale_is_editable(sale_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select sale_status in ('draft', 'scheduled', 'live');
$$;

create policy "sales: owner reads" on public.sales for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "sales: admins read" on public.sales for select to authenticated
  using ((select public.is_admin()));
create policy "sales: owner creates drafts" on public.sales for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'draft');
create policy "sales: owner edits editable sales" on public.sales for update to authenticated
  using (owner_id = (select auth.uid()) and public.sale_is_editable(status))
  with check (owner_id = (select auth.uid()));
create policy "sales: owner deletes drafts" on public.sales for delete to authenticated
  using (owner_id = (select auth.uid()) and status in ('draft', 'rejected') and published_at is null);

-- System-managed columns. Status only moves through the functions below (security definer,
-- so current_user is the function owner, not 'authenticated').
-- The public pin is a random point within 400 m of the address, chosen once per address.
create or replace function public.protect_sale_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  dist double precision;
begin
  new.updated_at := now();

  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.status := 'draft';
      new.slug := null;
      new.published_at := null;
      new.submitted_at := null;
      new.review_message := null;
    else
      if new.owner_id is distinct from old.owner_id
        or new.status is distinct from old.status
        or new.slug is distinct from old.slug
        or new.published_at is distinct from old.published_at
        or new.submitted_at is distinct from old.submitted_at
        or new.review_message is distinct from old.review_message
        or new.created_at is distinct from old.created_at
      then
        raise exception 'This can''t be changed directly.' using errcode = '42501';
      end if;
    end if;
  end if;

  if new.location is null then
    new.fuzzed_center := null;
  elsif tg_op = 'INSERT' or new.location is distinct from old.location or old.fuzzed_center is null then
    -- Uniform random point in a 400 m disc.
    dist := 400 * sqrt(random());
    new.fuzzed_center := extensions.st_project(new.location, dist, random() * 2 * pi())::extensions.geography;
  else
    new.fuzzed_center := old.fuzzed_center;
  end if;

  return new;
end;
$$;

create trigger protect_sale_columns
  before insert or update on public.sales
  for each row execute function public.protect_sale_columns();

-- ---------------------------------------------------------------------------
-- Sale days (1–4 per sale) with per-day entry settings
-- ---------------------------------------------------------------------------
create table public.sale_days (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  day_date date not null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  discount_pct int not null default 0 check (discount_pct between 0 and 90),
  slots_enabled boolean not null default false,
  slot_minutes int not null default 15 check (slot_minutes in (10, 15, 20, 30)),
  slot_capacity int not null default 10 check (slot_capacity between 2 and 40),
  max_party int not null default 2 check (max_party between 1 and 4),
  booked_entry_until timestamptz, -- null = booked entry all day
  walk_ins boolean not null default true,
  unique (sale_id, day_date),
  check (closes_at > opens_at),
  check (booked_entry_until is null or (booked_entry_until > opens_at and booked_entry_until <= closes_at))
);

create index sale_days_sale_idx on public.sale_days (sale_id, day_date);
create index sale_days_opens_idx on public.sale_days (opens_at);

alter table public.sale_days enable row level security;

create or replace function public.owns_editable_sale(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sales s
    where s.id = p_sale_id and s.owner_id = (select auth.uid()) and public.sale_is_editable(s.status)
  );
$$;

create or replace function public.can_read_sale(p_sale_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.sales s where s.id = p_sale_id and s.owner_id = (select auth.uid())
  );
$$;

revoke all on function public.owns_editable_sale(uuid) from public;
revoke all on function public.can_read_sale(uuid) from public;
grant execute on function public.owns_editable_sale(uuid) to authenticated;
grant execute on function public.can_read_sale(uuid) to authenticated;

create policy "sale_days: owner and admins read" on public.sale_days for select to authenticated
  using ((select public.can_read_sale(sale_id)));
create policy "sale_days: owner inserts" on public.sale_days for insert to authenticated
  with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_days: owner updates" on public.sale_days for update to authenticated
  using ((select public.owns_editable_sale(sale_id))) with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_days: owner deletes" on public.sale_days for delete to authenticated
  using ((select public.owns_editable_sale(sale_id)));

-- Replace a sale's days from local dates and times. Converting with the sale's IANA timezone
-- in Postgres gets daylight saving right. Entry settings are kept for days that stay.
-- Runs as the caller, so RLS applies.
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
      discount_pct = excluded.discount_pct,
      -- keep the seller's entry settings, but keep "booked entry ends" inside the new hours
      booked_entry_until = case
        when public.sale_days.booked_entry_until is null then null
        else least(greatest(public.sale_days.booked_entry_until - public.sale_days.opens_at, interval '30 minutes') + excluded.opens_at, excluded.closes_at)
      end;
  end loop;
end;
$$;

-- Per-day entry settings plus the first-hour (members) window. p_days: [{date, slots_enabled, slot_minutes,
-- slot_capacity, max_party, booked_minutes (null = all day), walk_ins}]
create or replace function public.save_sale_entry(p_sale_id uuid, p_first_hour_minutes int, p_days jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  d jsonb;
begin
  if not public.owns_editable_sale(p_sale_id) then
    raise exception 'You can''t change this sale right now.' using errcode = '42501';
  end if;

  update public.sales set first_hour_minutes = p_first_hour_minutes where id = p_sale_id;

  for d in select * from jsonb_array_elements(p_days) loop
    update public.sale_days sd set
      slots_enabled = (d ->> 'slots_enabled')::boolean,
      slot_minutes = (d ->> 'slot_minutes')::int,
      slot_capacity = (d ->> 'slot_capacity')::int,
      max_party = (d ->> 'max_party')::int,
      walk_ins = (d ->> 'walk_ins')::boolean,
      booked_entry_until = case
        when d ->> 'booked_minutes' is null then null
        else least(sd.opens_at + make_interval(mins => (d ->> 'booked_minutes')::int), sd.closes_at)
      end
    where sd.sale_id = p_sale_id and sd.day_date = (d ->> 'date')::date;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sale photos (files live in the private `sale-photos` bucket; only the server writes there)
-- ---------------------------------------------------------------------------
create table public.sale_photos (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  storage_path text not null unique,
  width int not null check (width > 0),
  height int not null check (height > 0),
  sort int not null default 0,
  alt_text text check (char_length(alt_text) <= 200),
  created_at timestamptz not null default now()
);

create index sale_photos_sale_idx on public.sale_photos (sale_id, sort);

alter table public.sales
  add constraint sales_cover_photo_fk foreign key (cover_photo_id) references public.sale_photos (id) on delete set null;

alter table public.sale_photos enable row level security;

create policy "sale_photos: owner and admins read" on public.sale_photos for select to authenticated
  using ((select public.can_read_sale(sale_id)));
create policy "sale_photos: owner inserts" on public.sale_photos for insert to authenticated
  with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_photos: owner updates" on public.sale_photos for update to authenticated
  using ((select public.owns_editable_sale(sale_id))) with check ((select public.owns_editable_sale(sale_id)));
create policy "sale_photos: owner deletes" on public.sale_photos for delete to authenticated
  using ((select public.owns_editable_sale(sale_id)));

create or replace function public.limit_sale_photos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.sale_photos where sale_id = new.sale_id) >= 40 then
    raise exception 'A sale can have up to 40 photos.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger limit_sale_photos
  before insert on public.sale_photos
  for each row execute function public.limit_sale_photos();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sale-photos', 'sale-photos', false, 10485760, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
-- No storage.objects policies: guests and users can't read or write this bucket directly.
-- The server uploads after checking ownership and serves photos through signed URLs.

-- ---------------------------------------------------------------------------
-- Care tasks (admin only)
-- ---------------------------------------------------------------------------
create table public.care_tasks (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  sale_id uuid references public.sales (id) on delete set null,
  type text not null check (type in ('condolence_card', 'thank_you_gift', 'concierge_call')),
  status text not null default 'todo' check (status in ('todo', 'done', 'cancelled')),
  due_date date,
  cost_cents int check (cost_cents >= 0),
  notes text check (char_length(notes) <= 2000),
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index care_tasks_open_idx on public.care_tasks (status, due_date);
create unique index care_tasks_one_open_per_type on public.care_tasks (seller_id, type)
  where status = 'todo' and type <> 'thank_you_gift';

alter table public.care_tasks enable row level security;

create policy "care_tasks: admins read" on public.care_tasks for select to authenticated
  using ((select public.is_admin()));
create policy "care_tasks: admins insert" on public.care_tasks for insert to authenticated
  with check ((select public.is_admin()));
create policy "care_tasks: admins update" on public.care_tasks for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.stamp_care_task()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.done_at := now();
    new.done_by := (select auth.uid());
  elsif new.status <> 'done' then
    new.done_at := null;
    new.done_by := null;
  end if;
  return new;
end;
$$;

create trigger stamp_care_task
  before insert or update on public.care_tasks
  for each row execute function public.stamp_care_task();

create or replace function public.audit_care_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and new.status is distinct from old.status then
    insert into public.admin_audit (admin_id, action, target, data)
    values ((select auth.uid()), 'care_task.' || new.status, 'care_task:' || new.id,
            jsonb_build_object('type', new.type, 'cost_cents', new.cost_cents));
  end if;
  return new;
end;
$$;

create trigger audit_care_task
  after update on public.care_tasks
  for each row execute function public.audit_care_task();

-- Onboarding answers create (or cancel) care tasks.
create or replace function public.sync_care_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.local_today();
begin
  -- Condolence card: handwritten, sent within 3 business days of sign-up.
  if new.seller_mode = 'bereavement' and new.care_card_opt_in is true and new.card_postal_address is not null then
    insert into public.care_tasks (seller_id, type, due_date)
    select new.user_id, 'condolence_card', public.add_business_days(today, 3)
    where not exists (
      select 1 from public.care_tasks
      where seller_id = new.user_id and type = 'condolence_card' and status in ('todo', 'done')
    );
  elsif tg_op = 'UPDATE' and old.care_card_opt_in is true then
    update public.care_tasks set status = 'cancelled', notes = coalesce(notes || E'\n', '') || 'Seller no longer wants a card.'
    where seller_id = new.user_id and type = 'condolence_card' and status = 'todo';
  end if;

  -- Concierge set-up call.
  if new.concierge_requested then
    insert into public.care_tasks (seller_id, type, due_date)
    select new.user_id, 'concierge_call', public.add_business_days(today, 1)
    where not exists (
      select 1 from public.care_tasks where seller_id = new.user_id and type = 'concierge_call' and status = 'todo'
    );
  elsif tg_op = 'UPDATE' and old.concierge_requested then
    update public.care_tasks set status = 'cancelled', notes = coalesce(notes || E'\n', '') || 'Seller no longer wants a call.'
    where seller_id = new.user_id and type = 'concierge_call' and status = 'todo';
  end if;

  return new;
end;
$$;

create trigger sync_care_tasks
  after insert or update on public.seller_profiles
  for each row execute function public.sync_care_tasks();

-- ---------------------------------------------------------------------------
-- Admin review history
-- ---------------------------------------------------------------------------
create table public.sale_reviews (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('approve', 'request_changes', 'reject')),
  message text check (char_length(message) <= 2000),
  checklist jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index sale_reviews_sale_idx on public.sale_reviews (sale_id, created_at desc);

alter table public.sale_reviews enable row level security;

create policy "sale_reviews: owner and admins read" on public.sale_reviews for select to authenticated
  using ((select public.can_read_sale(sale_id)));
-- Written only by review_sale().

-- ---------------------------------------------------------------------------
-- Notifications log (every email/SMS/push sent; users see their own)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  channel text not null check (channel in ('email', 'sms', 'push', 'in_app')),
  status text not null default 'sent' check (status in ('sent', 'failed', 'logged')),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "notifications: owner reads" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications: admins read" on public.notifications for select to authenticated
  using ((select public.is_admin()));
-- Written by the server (service role) only.

-- ---------------------------------------------------------------------------
-- Status transitions
-- ---------------------------------------------------------------------------

-- Everything a sale needs before it can go to review. The app shows the same list; this is the authority.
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

  select count(*) into n_photos from public.sale_photos where sale_id = p_sale_id;
  if n_photos < 5 then missing := array_append(missing, 'photos'); end if;

  if cardinality(s.payment_methods) = 0 then missing := array_append(missing, 'payment_methods'); end if;
  if s.pricing_style is null then missing := array_append(missing, 'pricing_style'); end if;

  return missing;
end;
$$;

revoke all on function public.sale_missing_fields(uuid) from public;
grant execute on function public.sale_missing_fields(uuid) to authenticated;

create or replace function public.submit_sale_for_review(p_sale_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sales;
  missing text[];
begin
  select * into s from public.sales where id = p_sale_id for update;
  if not found or s.owner_id <> (select auth.uid()) then
    raise exception 'Sale not found.' using errcode = '42501';
  end if;
  if s.status <> 'draft' then
    raise exception 'This sale has already been sent for review.' using errcode = '22023';
  end if;

  missing := public.sale_missing_fields(p_sale_id);
  if cardinality(missing) > 0 then
    return missing;
  end if;

  update public.sales set
    status = 'in_review',
    submitted_at = now(),
    review_message = null,
    cover_photo_id = coalesce(cover_photo_id,
      (select id from public.sale_photos where sale_id = p_sale_id order by sort, created_at limit 1))
  where id = p_sale_id;
  return '{}';
end;
$$;

create or replace function public.withdraw_sale_from_review(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.sales set status = 'draft', submitted_at = null
  where id = p_sale_id and owner_id = (select auth.uid()) and status = 'in_review';
  if not found then
    raise exception 'This sale isn''t waiting for review.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.sale_slug(p_title text, p_suburb text, p_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from left(
           regexp_replace(lower(coalesce(p_title, 'sale') || ' ' || coalesce(p_suburb, '')), '[^a-z0-9]+', '-', 'g'),
           60))
         || '-' || left(replace(p_id::text, '-', ''), 6);
$$;

-- Admin decision. Approve needs every checklist item ticked; the other actions need a message.
create or replace function public.review_sale(p_sale_id uuid, p_action text, p_message text, p_checklist jsonb)
returns public.sales
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sales;
  required_checks text[] := array['real_estate_sale', 'photos_appropriate', 'no_personal_info', 'address_valid', 'no_prohibited_items'];
  msg text := nullif(trim(coalesce(p_message, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;

  select * into s from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found.' using errcode = 'P0002';
  end if;
  if s.status <> 'in_review' then
    raise exception 'This sale isn''t waiting for review.' using errcode = '22023';
  end if;

  if p_action = 'approve' then
    if exists (select 1 from unnest(required_checks) c where coalesce((p_checklist ->> c)::boolean, false) is not true) then
      raise exception 'Tick every checklist item before approving.' using errcode = '22023';
    end if;
    update public.sales set
      status = 'scheduled',
      published_at = now(),
      review_message = msg,
      slug = coalesce(slug, public.sale_slug(title, suburb, id))
    where id = p_sale_id returning * into s;
  elsif p_action in ('request_changes', 'reject') then
    if msg is null then
      raise exception 'Please write a message to the seller.' using errcode = '22023';
    end if;
    update public.sales set
      status = case p_action when 'reject' then 'rejected' else 'draft' end,
      review_message = msg,
      submitted_at = null
    where id = p_sale_id returning * into s;
  else
    raise exception 'Unknown review action %', p_action using errcode = '22023';
  end if;

  insert into public.sale_reviews (sale_id, admin_id, action, message, checklist)
  values (p_sale_id, (select auth.uid()), p_action, msg, coalesce(p_checklist, '{}'::jsonb));

  insert into public.admin_audit (admin_id, action, target, data)
  values ((select auth.uid()), 'sale.' || p_action, 'sale:' || p_sale_id, jsonb_build_object('message', msg));

  return s;
end;
$$;

revoke all on function public.submit_sale_for_review(uuid) from public;
revoke all on function public.withdraw_sale_from_review(uuid) from public;
revoke all on function public.review_sale(uuid, text, text, jsonb) from public;
grant execute on function public.submit_sale_for_review(uuid) to authenticated;
grant execute on function public.withdraw_sale_from_review(uuid) to authenticated;
grant execute on function public.review_sale(uuid, text, text, jsonb) to authenticated;

-- Lat/lng for the app (geography isn't convenient over the REST API).
create or replace function public.sale_coordinates(p_sale_id uuid)
returns table (lat double precision, lng double precision, fuzzed_lat double precision, fuzzed_lng double precision)
language sql
stable
set search_path = ''
as $$
  select extensions.st_y(location::extensions.geometry), extensions.st_x(location::extensions.geometry),
         extensions.st_y(fuzzed_center::extensions.geometry), extensions.st_x(fuzzed_center::extensions.geometry)
  from public.sales where id = p_sale_id;
$$;
