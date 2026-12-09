-- Internal entry-queue functions are for the database itself (other functions and pg_cron), never
-- for people. Supabase grants EXECUTE on new functions to anon and authenticated by default, and
-- `revoke ... from public` doesn't remove those grants. Without this, anyone could call, say,
-- mark_missed_bookings with a future time or queue_notification to any user.
-- service_role keeps access for trusted server code and tests.
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.mark_missed_bookings(timestamptz)',
    'public.expire_holds(timestamptz)',
    'public.offer_freed_places(uuid, timestamptz)',
    'public.generate_slots(uuid)',
    'public.queue_notification(uuid, text, jsonb, text[])',
    'public.refresh_booking_standing(uuid, timestamptz, boolean)',
    'public.call_app_job(text)',
    'public.member_tier_of(uuid)',
    'public.booking_refusal(uuid, text, uuid, timestamptz)',
    'public.day_has_room(uuid, uuid, int, timestamptz)',
    'public.later_time_for(uuid, int, timestamptz)',
    'public.has_push(uuid)',
    'public.urgent_channels(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  -- place_rescheduled_bookings' signature varies by environment history; revoke every overload.
  for f in
    select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'place_rescheduled_bookings'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
