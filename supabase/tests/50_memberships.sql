-- Memberships: member_tier() from subscriptions, grace period boundary, cancel at period end,
-- founding override, RLS on every billing table, promo code use counts.
-- now() is fixed for the whole transaction, so times set relative to it are exact.
\set ON_ERROR_STOP 1
begin;

-- Fixtures: member M (…0a01), other member O (…0a02), admin A (…0ad1). No founding period.
insert into auth.users (id, email) values
  ('50000000-0000-0000-0000-000000000a01', 'member-m@test.local'),
  ('50000000-0000-0000-0000-000000000a02', 'member-o@test.local'),
  ('50000000-0000-0000-0000-000000000ad1', 'admin-a@test.local');
update public.profiles set role = 'admin' where id = '50000000-0000-0000-0000-000000000ad1';
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

-- Settings added by the migration.
do $$ begin
  assert (select value from public.app_settings where key = 'payment_grace_days') = '7'::jsonb, 'grace days setting';
  assert (select value from public.app_settings where key = 'gst_registered') = 'false'::jsonb, 'gst setting';
  assert (select value from public.app_settings where key = 'annual_refund_window_days') = '14'::jsonb, 'refund window';
  raise notice 'ok - membership settings exist';
end $$;

-- No subscription: free.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'no subscription: free';
  raise notice 'ok - no subscription is free';
end $$;

-- Members can't write their own subscription (only the webhook can).
do $$ begin
  begin
    insert into public.subscriptions (user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan, last_event_at)
    values ('50000000-0000-0000-0000-000000000a01', 'fake', 'cus_x', 'sub_x', 'active', 'annual', now());
    raise exception 'insert should have failed';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - members cannot insert subscriptions';
end $$;
reset role;

-- Trialing: paid.
insert into public.subscriptions (id, user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan,
  current_period_start, current_period_end, trial_end, last_event_at)
values ('50000000-0000-0000-0000-00000000501a', '50000000-0000-0000-0000-000000000a01', 'fake', 'cus_m', 'sub_m',
  'trialing', 'annual', now(), now() + interval '14 days', now() + interval '14 days', now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'trialing: paid';
  assert (select count(*) from public.subscriptions) = 1, 'M reads own subscription';
  assert (select status from public.my_subscription) = 'trialing', 'my_subscription shows the current row';
  update public.subscriptions set status = 'active' where true;
  assert not found, 'members cannot update subscriptions';
  raise notice 'ok - trialing is paid; own row readable, not writable';
end $$;
reset role;

-- O can't see M's subscription, payments or customer record; O is free.
insert into public.billing_customers (user_id, provider, customer_id) values ('50000000-0000-0000-0000-000000000a01', 'fake', 'cus_m');
insert into public.billing_payments (user_id, subscription_id, provider, invoice_id, plan, reason, amount_cents, status, paid_at)
values ('50000000-0000-0000-0000-000000000a01', '50000000-0000-0000-0000-00000000501a', 'fake', 'in_m1', 'annual', 'first', 7900, 'paid', now());
insert into public.billing_events (id, provider, type, event_created_at, user_id)
values ('evt_m1', 'fake', 'invoice.paid', now(), '50000000-0000-0000-0000-000000000a01');
insert into public.fake_billing_objects (id, type, data) values ('sub_m', 'subscription', '{}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'O has no subscription';
  assert (select count(*) from public.subscriptions) = 0, 'O cannot read M''s subscription';
  assert (select count(*) from public.my_subscription) = 0, 'O''s my_subscription is empty';
  assert (select count(*) from public.billing_customers) = 0, 'O cannot read M''s customer';
  assert (select count(*) from public.billing_payments) = 0, 'O cannot read M''s payments';
  assert (select count(*) from public.billing_events) = 0, 'members cannot read billing events';
  assert (select count(*) from public.fake_billing_objects) = 0, 'nobody but the service role reads fake objects';
  assert (select count(*) from public.promo_codes) = 0, 'members cannot list promo codes';
  raise notice 'ok - billing tables are private to their owner';
end $$;
reset role;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert public.member_tier() = 'guest', 'guest';
  assert (select count(*) from public.subscriptions) = 0, 'guests read nothing';
  raise notice 'ok - guests see no billing data';
end $$;
reset role;

-- Admin reads everything (for the billing page) but still can't write subscriptions.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000ad1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.subscriptions where user_id = '50000000-0000-0000-0000-000000000a01') = 1, 'admin reads subscriptions';
  assert (select count(*) from public.billing_payments where user_id = '50000000-0000-0000-0000-000000000a01') = 1, 'admin reads payments';
  assert (select count(*) from public.billing_events where user_id = '50000000-0000-0000-0000-000000000a01') = 1, 'admin reads events';
  assert (select count(*) from public.fake_billing_objects) = 0, 'not even admins read fake objects directly';
  update public.subscriptions set status = 'canceled' where user_id = '50000000-0000-0000-0000-000000000a01';
  assert not found, 'admins cannot edit subscriptions';
  raise notice 'ok - admins read billing, cannot write subscriptions';
end $$;
reset role;

-- Past due: paid until grace_until, free from that instant.
update public.subscriptions set status = 'past_due', grace_until = now() + interval '1 second' where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'past_due inside grace: paid';
end $$;
reset role;
update public.subscriptions set grace_until = now() where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'past_due at grace_until: free';
end $$;
reset role;
update public.subscriptions set grace_until = null where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'past_due without grace: free';
  raise notice 'ok - grace period boundary';
end $$;
reset role;

-- Cancelled at period end: paid until the period ends, even if the "deleted" event is late.
update public.subscriptions set status = 'active', cancel_at_period_end = true, current_period_end = now() + interval '1 second'
where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'cancelled, period not over: paid';
end $$;
reset role;
update public.subscriptions set current_period_end = now() where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'cancelled, period over: free';
end $$;
reset role;
update public.subscriptions set status = 'canceled', ended_at = now() where id = '50000000-0000-0000-0000-00000000501a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'canceled: free';
  raise notice 'ok - cancel at period end';
end $$;
reset role;

-- An older ended subscription doesn't hide a newer active one.
insert into public.subscriptions (user_id, provider, stripe_customer_id, stripe_subscription_id, status, plan,
  current_period_end, last_event_at, created_at)
values ('50000000-0000-0000-0000-000000000a01', 'fake', 'cus_m', 'sub_m2', 'active', 'monthly',
  now() + interval '20 days', now(), now() + interval '1 second');
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a01","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'rejoined: paid';
  assert (select plan from public.my_subscription) = 'monthly', 'my_subscription is the newest';
  raise notice 'ok - rejoining after cancelling';
end $$;
reset role;

-- Founding period overrides having no subscription.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'free', 'O free before founding';
end $$;
reset role;
update public.app_settings set value = to_jsonb(public.local_today()::text) where key = 'founding_until';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  assert public.member_tier() = 'paid', 'founding period makes O paid';
  raise notice 'ok - founding period still makes everyone paid';
end $$;
reset role;
update public.app_settings set value = 'null'::jsonb where key = 'founding_until';

-- Founding offer: users may mark it seen themselves.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  update public.profiles set founding_offer_seen_at = now() where id = '50000000-0000-0000-0000-000000000a02';
  assert found, 'user marks founding offer seen';
  raise notice 'ok - founding offer seen flag';
end $$;
reset role;

-- Promo codes: admins create and pause; nobody but the system changes the use count.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000ad1","role":"authenticated"}';
do $$ begin
  insert into public.promo_codes (code, kind, free_months, expires_on, max_uses, created_by)
  values ('TESTCODE3', 'goodwill', 3, current_date + 30, 100, '50000000-0000-0000-0000-000000000ad1');
  update public.promo_codes set active = false where code = 'TESTCODE3';
  assert found, 'admin pauses a code';
  begin
    update public.promo_codes set uses = 5 where code = 'TESTCODE3';
    raise exception 'use count change should have failed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.promo_codes (code, free_months, expires_on, created_by)
    values ('lower case', 1, current_date + 1, '50000000-0000-0000-0000-000000000ad1');
    raise exception 'bad code should have failed';
  exception when check_violation then null;
  end;
  raise notice 'ok - promo codes: admin manages, uses are system-kept';
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  begin
    insert into public.promo_codes (code, free_months, expires_on, created_by)
    values ('SNEAKY', 12, current_date + 300, '50000000-0000-0000-0000-000000000a02');
    raise exception 'member insert should have failed';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - members cannot create promo codes';
end $$;
reset role;

-- The service role (webhook) counts uses.
update public.promo_codes set uses = uses + 1 where code = 'TESTCODE3';
do $$ begin
  assert (select uses from public.promo_codes where code = 'TESTCODE3') = 1, 'service role counts uses';
  raise notice 'ok - webhook counts promo uses';
end $$;

-- One redemption and one trial per account.
do $$ begin
  insert into public.trial_claims (user_id, card_fingerprint_hash) values ('50000000-0000-0000-0000-000000000a01', repeat('a', 64));
  begin
    insert into public.trial_claims (user_id) values ('50000000-0000-0000-0000-000000000a01');
    raise exception 'second trial should have failed';
  exception when unique_violation then null;
  end;
  raise notice 'ok - one trial per account';
end $$;

-- Finding a user by email is for admins only.
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000ad1","role":"authenticated"}';
do $$ begin
  assert public.admin_find_user_by_email(' Member-M@test.local ') = '50000000-0000-0000-0000-000000000a01', 'admin finds by email';
end $$;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000a02","role":"authenticated"}';
do $$ begin
  begin
    perform public.admin_find_user_by_email('member-m@test.local');
    raise exception 'member lookup should have failed';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok - only admins look users up by email';
end $$;
reset role;

rollback;
