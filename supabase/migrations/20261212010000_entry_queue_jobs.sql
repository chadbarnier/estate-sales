-- Scheduled jobs for the entry queue, on Supabase pg_cron (decision 80).
--
--   * missed bookings, every 5 minutes (a booking with no word by the end of its slot)
--   * expired waitlist offers and tentative holds, every minute
--   * notification delivery, every minute: calls the app's /api/cron/notifications through pg_net,
--     with the URL and secret read from Supabase Vault (`app_url`, `cron_secret`); never stored here.
--
-- Every job is safe to run twice. Where pg_cron or pg_net aren't installed (plain Postgres in
-- `npm run db:test:stub`) this migration does nothing.

create or replace function public.call_app_job(p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  secret text;
begin
  if to_regnamespace('net') is null or to_regnamespace('vault') is null then return; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''app_url''' into base;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''cron_secret''' into secret;
  if base is null or secret is null then return; end if;
  -- Nothing queued, nothing to call.
  if p_path = 'notifications' and not exists (select 1 from public.notifications where status = 'queued' and channel in ('email')) then
    return;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := ''{}''::jsonb, timeout_milliseconds := 10000)'
    using rtrim(base, '/') || '/api/cron/' || p_path,
          jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json');
end;
$$;

revoke all on function public.call_app_job(text) from public;

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron is not available here: scheduled jobs not created';
    return;
  end if;
  create extension if not exists pg_cron;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;

  perform cron.schedule('entry-missed-bookings', '*/5 * * * *', 'select public.mark_missed_bookings()');
  perform cron.schedule('entry-expire-holds', '* * * * *', 'select public.expire_holds()');
  perform cron.schedule('deliver-notifications', '* * * * *', 'select public.call_app_job(''notifications'')');
end $$;
