-- Milestone 5: memberships.
-- Subscriptions are written only by the billing webhook (service role). Users read their own rows.
-- Tier is decided in one place, member_tier(), redefined at the end of this file.
-- Every table has RLS enabled and its policies defined in this file.
--
-- Provider-neutral: rows come from the Stripe provider, or from the built-in `fake` provider
-- (decision 60) that sends Stripe-shaped events through the same webhook code.

-- ---------------------------------------------------------------------------
-- Settings (also listed in seed.sql). Prices and the trial already exist.
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values
  ('payment_grace_days',        '7'::jsonb),     -- spec: paid access kept this long after a failed payment
  ('trial_reminder_days',       '3'::jsonb),     -- refund policy: email before the trial ends
  ('annual_refund_window_days', '14'::jsonb),    -- refund policy: full refund of an annual charge within this many days
  ('renewal_reminder_days',     '14'::jsonb),    -- refund policy: email before an annual renewal
  ('price_change_notice_days',  '30'::jsonb),    -- refund policy: notice before a new price applies
  ('gst_registered',            'false'::jsonb)  -- decision 61: no "incl. GST" wording or tax invoices until registered
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Profiles: the one-time founding offer
-- ---------------------------------------------------------------------------
alter table public.profiles add column founding_offer_seen_at timestamptz;
comment on column public.profiles.founding_offer_seen_at is
  'When the user saw the "founding period has ended" offer. It is shown once.';

-- ---------------------------------------------------------------------------
-- Referral partners (spec data model) and promo codes
-- ---------------------------------------------------------------------------
create table public.referral_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  type text check (char_length(type) <= 60),          -- funeral home, aged care, removalist, agent...
  contact text check (char_length(contact) <= 200),
  code text unique check (code ~ '^[A-Z0-9-]{3,30}$'),
  created_at timestamptz not null default now()
);

alter table public.referral_partners enable row level security;

create policy "referral_partners: admins manage"
  on public.referral_partners for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,30}$'),
  kind text not null default 'goodwill' check (kind in ('partner', 'sale', 'goodwill')),
  free_months int not null check (free_months between 1 and 12),
  expires_on date not null,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0 check (uses >= 0),
  partner_id uuid references public.referral_partners (id) on delete set null,
  sale_id uuid references public.sales (id) on delete set null,
  note text check (char_length(note) <= 200),
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.promo_codes is
  'Free months that replace the free trial. One code per account; no cash value. Checked on the server at checkout.';

alter table public.promo_codes enable row level security;

create policy "promo_codes: admins read"
  on public.promo_codes for select
  to authenticated
  using ((select public.is_admin()));

create policy "promo_codes: admins insert"
  on public.promo_codes for insert
  to authenticated
  with check ((select public.is_admin()) and created_by = (select auth.uid()) and uses = 0);

create policy "promo_codes: admins update"
  on public.promo_codes for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Admins may pause a code or change its end date, but never its use count (only the webhook counts uses).
create or replace function public.protect_promo_uses()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and new.uses is distinct from old.uses then
    raise exception 'The use count is kept by the system.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger protect_promo_uses
  before update on public.promo_codes
  for each row execute function public.protect_promo_uses();

-- ---------------------------------------------------------------------------
-- Billing customers and subscriptions
-- ---------------------------------------------------------------------------
create table public.billing_customers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('fake', 'stripe')),
  customer_id text not null,
  created_at timestamptz not null default now(),
  unique (provider, customer_id)
);

alter table public.billing_customers enable row level security;

create policy "billing_customers: read own"
  on public.billing_customers for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Spec columns plus the few the webhook needs. One row per provider subscription; a member who
-- cancels and later rejoins has two rows.
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('fake', 'stripe')),
  stripe_customer_id text not null,
  stripe_subscription_id text not null,
  status text not null check (status in (
    'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused')),
  plan text check (plan in ('monthly', 'annual')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  ended_at timestamptz,
  grace_until timestamptz,
  card_brand text check (char_length(card_brand) <= 20),
  card_last4 text check (card_last4 ~ '^[0-9]{4}$'),
  card_fingerprint_hash text check (char_length(card_fingerprint_hash) = 64),
  promo_code_id uuid references public.promo_codes (id) on delete set null,
  last_event_at timestamptz not null,   -- created time of the newest event applied; older events are ignored
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, stripe_subscription_id)
);

create index subscriptions_user_idx on public.subscriptions (user_id, created_at desc);

comment on table public.subscriptions is
  'Mirror of the payment provider''s subscriptions. Written only by the webhook; never trusted from the client.';

alter table public.subscriptions enable row level security;

create policy "subscriptions: read own"
  on public.subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "subscriptions: admins read"
  on public.subscriptions for select
  to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: only the service role (webhook) writes.

-- One free trial per person: by user id and by card (spec). A promo code counts as the trial.
create table public.trial_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  card_fingerprint_hash text check (char_length(card_fingerprint_hash) = 64),
  subscription_id uuid references public.subscriptions (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index trial_claims_user_idx on public.trial_claims (user_id);
create index trial_claims_card_idx on public.trial_claims (card_fingerprint_hash);

alter table public.trial_claims enable row level security;

create policy "trial_claims: read own"
  on public.trial_claims for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create table public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_codes (id) on delete cascade,
  user_id uuid not null unique references public.profiles (id) on delete cascade,  -- one code per account
  subscription_id uuid references public.subscriptions (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.promo_redemptions enable row level security;

create policy "promo_redemptions: read own"
  on public.promo_redemptions for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Payments (receipts) and refunds
-- ---------------------------------------------------------------------------
create table public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  provider text not null check (provider in ('fake', 'stripe')),
  invoice_id text not null,
  charge_id text,
  plan text check (plan in ('monthly', 'annual')),
  reason text not null check (reason in ('first', 'renewal', 'plan_change', 'other')),
  amount_cents int not null check (amount_cents >= 0),
  refunded_cents int not null default 0 check (refunded_cents >= 0),
  currency text not null default 'aud',
  status text not null check (status in ('paid', 'failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, invoice_id),
  check (refunded_cents <= amount_cents)
);

create index billing_payments_user_idx on public.billing_payments (user_id, created_at desc);

alter table public.billing_payments enable row level security;

create policy "billing_payments: read own"
  on public.billing_payments for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create table public.billing_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.billing_payments (id) on delete cascade,
  provider_refund_id text,
  amount_cents int not null check (amount_cents > 0),
  reason text not null check (reason in (
    'annual_change_of_mind', 'charged_by_mistake', 'our_problem', 'member_died', 'hardship')),
  ended_membership boolean not null default false,
  admin_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.billing_refunds enable row level security;

create policy "billing_refunds: admins read"
  on public.billing_refunds for select
  to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Webhook events: idempotency and an audit trail
-- ---------------------------------------------------------------------------
create table public.billing_events (
  id text primary key,                 -- the provider's event id
  provider text not null check (provider in ('fake', 'stripe')),
  type text not null,
  event_created_at timestamptz not null,
  user_id uuid references public.profiles (id) on delete set null,
  subscription_ref text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create index billing_events_user_idx on public.billing_events (user_id, event_created_at desc);

comment on table public.billing_events is
  'Every webhook event id, so repeats are ignored. Holds no card or personal data, only ids and the type.';

alter table public.billing_events enable row level security;

create policy "billing_events: admins read"
  on public.billing_events for select
  to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- The fake provider's own storage ("Stripe's database" in test mode)
-- ---------------------------------------------------------------------------
-- Holds Stripe-shaped objects (customers, checkout sessions, subscriptions, invoices) for the
-- built-in test provider. No policies: only the service role touches it. Empty when using Stripe.
create table public.fake_billing_objects (
  id text primary key,
  type text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.fake_billing_objects enable row level security;

-- ---------------------------------------------------------------------------
-- Tier: the one place that decides who is paid
-- ---------------------------------------------------------------------------
-- 'guest' (signed out), 'free' or 'paid'. Paid when:
--   * the founding-member period is running (founding_until is today or later in the launch city), or
--   * a subscription is trialing or active (and not past the end of a period it was cancelled at), or
--   * a payment failed but the grace period hasn't run out (past_due with grace_until in the future).
-- Never cached across requests, so a webhook's change shows on the next page load.
create or replace function public.member_tier()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then 'guest'
    when (
      select (s.value #>> '{}')::date >= public.local_today()
      from public.app_settings s
      where s.key = 'founding_until' and jsonb_typeof(s.value) = 'string'
    ) is true then 'paid'
    when exists (
      select 1 from public.subscriptions sub
      where sub.user_id = (select auth.uid())
        and (
          (sub.status in ('trialing', 'active')
            and not (sub.cancel_at_period_end and sub.current_period_end is not null and sub.current_period_end <= now()))
          or (sub.status = 'past_due' and sub.grace_until > now())
        )
    ) then 'paid'
    else 'free'
  end;
$$;

revoke all on function public.member_tier() from public;
grant execute on function public.member_tier() to anon, authenticated, service_role;

-- The member's current (newest) subscription, for /me and the payment banner.
create or replace view public.my_subscription
with (security_invoker = true) as
  select distinct on (user_id)
    id, user_id, provider, status, plan, current_period_start, current_period_end, trial_end,
    cancel_at_period_end, canceled_at, ended_at, grace_until, card_brand, card_last4, created_at
  from public.subscriptions
  where user_id = (select auth.uid())
  order by user_id, created_at desc;

revoke all on public.my_subscription from anon, authenticated;
grant select on public.my_subscription to authenticated;

-- Counting a promo code use, atomically (the webhook calls it once per redemption).
create or replace function public.count_promo_use(p_promo_code_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.promo_codes set uses = uses + 1 where id = p_promo_code_id;
$$;

revoke all on function public.count_promo_use(uuid) from public, anon, authenticated;
grant execute on function public.count_promo_use(uuid) to service_role;

-- Admin billing page: find a user by email (emails live in auth.users, which the app can't query).
create or replace function public.admin_find_user_by_email(p_email text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return (select id from auth.users where lower(email) = lower(trim(p_email)) limit 1);
end;
$$;

revoke all on function public.admin_find_user_by_email(text) from public, anon;
grant execute on function public.admin_find_user_by_email(text) to authenticated, service_role;
