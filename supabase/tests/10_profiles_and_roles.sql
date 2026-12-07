-- Profiles, roles, settings and audit log policies.
-- Each scenario runs inside a transaction that is rolled back.
\set ON_ERROR_STOP 1

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@test.local', '{"full_name":"Alice A"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@test.local', '{}');

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';

do $$ begin
  assert (select count(*) from public.profiles where id in (
    '00000000-0000-0000-0000-00000000000a',
    '00000000-0000-0000-0000-00000000000b',
    '00000000-0000-0000-0000-0000000000ad')) = 3, 'trigger creates a profile per auth user';
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Alice A',
    'display name copied from OAuth metadata';
  raise notice 'ok - profile trigger';
end $$;

-- ---- Alice (ordinary user) ----
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

do $$ begin
  assert (select count(*) from public.profiles) = 1, 'user sees only their own profile';
  assert not public.is_admin(), 'alice is not admin';
  raise notice 'ok - users read only their own profile';
end $$;

do $$ begin
  update public.profiles set display_name = 'Alice', home_suburb = 'Marrickville', mobile = '+61400000000'
    where id = '00000000-0000-0000-0000-00000000000a';
  assert (select display_name from public.profiles) = 'Alice', 'user can edit own display name';
  raise notice 'ok - users can edit their own profile';
end $$;

do $$ begin
  update public.profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-00000000000b';
  assert not found, 'update of another profile matches no rows';
  raise notice 'ok - users cannot edit other profiles';
end $$;

do $$
declare col text;
begin
  foreach col in array array['role = ''admin''', 'strikes = 0 + 5', 'booking_blocked_until = now()', 'mobile_verified = true'] loop
    begin
      execute format('update public.profiles set %s where id = %L', col, '00000000-0000-0000-0000-00000000000a');
      raise exception 'expected failure for %', col;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
  raise notice 'ok - users cannot change role, strikes, block or mobile verification';
end $$;

do $$ begin
  begin
    insert into public.app_settings (key, value) values ('evil', '1');
    raise exception 'expected RLS failure';
  exception when insufficient_privilege then null;
  end;
  update public.app_settings set value = '1' where key = 'founding_until';
  assert not found, 'non-admin settings update affects no rows';
  assert (select count(*) from public.app_settings) > 0, 'settings are readable';
  assert (select count(*) from public.admin_audit) = 0, 'audit log hidden from users';
  begin
    insert into public.admin_audit (admin_id, action) values ('00000000-0000-0000-0000-00000000000a', 'x');
    raise exception 'expected RLS failure';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - users cannot write settings or touch the audit log';
end $$;

reset role;

-- ---- Guest (anon) ----
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert (select count(*) from public.profiles) = 0, 'guests see no profiles';
  assert (select count(*) from public.app_settings) > 0, 'guests can read settings';
  raise notice 'ok - guests';
end $$;
reset role;

-- ---- Admin ----
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated"}';
do $$ begin
  assert public.is_admin(), 'admin detected';
  assert (select count(*) from public.profiles) >= 3, 'admin reads all profiles';
  update public.profiles set strikes = 2 where id = '00000000-0000-0000-0000-00000000000b';
  assert found, 'admin can update strikes';
  update public.app_settings set value = '"2027-06-30"' where key = 'founding_until';
  assert found, 'admin can update settings';
  assert (select count(*) from public.admin_audit where action = 'settings.update' and target = 'founding_until'
          and admin_id = '00000000-0000-0000-0000-0000000000ad') = 1, 'settings change audited';
  assert (select count(*) from public.admin_audit where action = 'profile.update'
          and target = 'profile:00000000-0000-0000-0000-00000000000b') = 1, 'profile change audited';
  update public.admin_audit set action = 'tampered';
  assert not found, 'audit log cannot be edited';
  delete from public.admin_audit;
  assert not found, 'audit log cannot be deleted';
  raise notice 'ok - admin permissions and audit log';
end $$;
reset role;

rollback;
