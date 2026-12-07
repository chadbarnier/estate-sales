-- Milestone 1: foundations
-- Extensions, profiles + roles, app settings, admin audit log.
-- Every table has RLS enabled and its policies defined in this file.

-- ---------------------------------------------------------------------------
-- Extensions (Supabase convention: install into the `extensions` schema)
-- ---------------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  mobile text check (mobile is null or mobile ~ '^\+?[0-9 ]{8,16}$'),
  mobile_verified boolean not null default false,
  role text not null default 'user' check (role in ('user', 'admin')),
  home_suburb text check (char_length(home_suburb) <= 80),
  home_point extensions.geography(point, 4326),
  strikes int not null default 0 check (strikes >= 0),
  booking_blocked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. Seller/helper/tier are derived elsewhere; role is only user or admin.';

alter table public.profiles enable row level security;

-- is_admin(): security definer so policies on profiles can call it without recursing into RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- New auth user -> profile row. Display name comes from OAuth metadata when present.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', '')
    ), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- End users may edit their own profile but never these system-managed columns.
-- Admins (via the app) and the service role (server jobs, webhooks) may.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();

  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    if new.id is distinct from old.id
      or new.role is distinct from old.role
      or new.strikes is distinct from old.strikes
      or new.booking_blocked_until is distinct from old.booking_blocked_until
      or new.mobile_verified is distinct from old.mobile_verified
      or new.created_at is distinct from old.created_at
    then
      raise exception 'You can''t change that part of your profile.'
        using errcode = '42501';
    end if;

    -- A changed mobile number must be re-verified.
    if new.mobile is distinct from old.mobile then
      new.mobile_verified := false;
    end if;
  end if;

  return new;
end;
$$;

create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

create policy "profiles: read own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles: admins read all"
  on public.profiles for select
  to authenticated
  using ((select public.is_admin()));

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles: admins update all"
  on public.profiles for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No insert/delete policies: rows are created by the trigger and removed with the auth user.

-- ---------------------------------------------------------------------------
-- App settings (non-secret configuration only; secrets live in env vars)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

comment on table public.app_settings is 'Configurable values (founding_until, prices for display, windows, launch city, flags). Readable by everyone; never store secrets here.';

alter table public.app_settings enable row level security;

create policy "app_settings: anyone can read"
  on public.app_settings for select
  to anon, authenticated
  using (true);

create policy "app_settings: admins insert"
  on public.app_settings for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "app_settings: admins update"
  on public.app_settings for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "app_settings: admins delete"
  on public.app_settings for delete
  to authenticated
  using ((select public.is_admin()));

create or replace function public.get_setting(setting_key text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select value from public.app_settings where key = setting_key;
$$;

-- ---------------------------------------------------------------------------
-- Admin audit log (append-only)
-- ---------------------------------------------------------------------------
create table public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  target text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_created_at_idx on public.admin_audit (created_at desc);

alter table public.admin_audit enable row level security;

create policy "admin_audit: admins read"
  on public.admin_audit for select
  to authenticated
  using ((select public.is_admin()));

create policy "admin_audit: admins append as themselves"
  on public.admin_audit for insert
  to authenticated
  with check ((select public.is_admin()) and admin_id = (select auth.uid()));

-- No update/delete policies: the log is append-only for everyone except the database owner.

-- Every settings change by an admin is written to the audit log automatically.
create or replace function public.audit_app_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if tg_op = 'DELETE' then
    insert into public.admin_audit (admin_id, action, target, data)
    values (actor, 'settings.delete', old.key, jsonb_build_object('old', old.value));
    return old;
  end if;

  new.updated_at := now();
  new.updated_by := actor;
  insert into public.admin_audit (admin_id, action, target, data)
  values (
    actor,
    'settings.' || lower(tg_op),
    new.key,
    jsonb_build_object('old', case when tg_op = 'UPDATE' then old.value end, 'new', new.value)
  );
  return new;
end;
$$;

create trigger audit_app_settings
  before insert or update or delete on public.app_settings
  for each row execute function public.audit_app_settings();

-- Same for admin changes to someone else's role, strikes or block.
create or replace function public.audit_profile_admin_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and (select auth.uid()) <> new.id
    and (new.role is distinct from old.role
      or new.strikes is distinct from old.strikes
      or new.booking_blocked_until is distinct from old.booking_blocked_until)
  then
    insert into public.admin_audit (admin_id, action, target, data)
    values (
      (select auth.uid()),
      'profile.update',
      'profile:' || new.id,
      jsonb_build_object(
        'role', jsonb_build_array(old.role, new.role),
        'strikes', jsonb_build_array(old.strikes, new.strikes),
        'booking_blocked_until', jsonb_build_array(old.booking_blocked_until, new.booking_blocked_until)
      )
    );
  end if;
  return new;
end;
$$;

create trigger audit_profile_admin_changes
  after update on public.profiles
  for each row execute function public.audit_profile_admin_changes();
