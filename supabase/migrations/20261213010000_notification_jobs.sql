-- Scheduled jobs for Milestone 7 (decision 80: Supabase pg_cron).
--
--   * notification-jobs, every 5 minutes: sale status, reveals, reminders, digests, survey, membership
--     reminders and saved-search alerts (public.run_notification_jobs). Each is safe to run twice.
--   * deliver-notifications (from M6) now also runs when push is queued.
--
-- Where pg_cron isn't installed (plain Postgres in `npm run db:test:stub`) this does nothing.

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
  -- Nothing to send, nothing to call.
  if p_path = 'notifications' and not exists (
    select 1 from public.notifications where status = 'queued' and channel in ('email', 'push', 'sms')) then
    return;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := ''{}''::jsonb, timeout_milliseconds := 10000)'
    using rtrim(base, '/') || '/api/cron/' || p_path,
          jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json');
end;
$$;

revoke all on function public.call_app_job(text) from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not installed here: scheduled jobs not created';
    return;
  end if;
  perform cron.schedule('notification-jobs', '*/5 * * * *', 'select public.run_notification_jobs()');
end $$;
