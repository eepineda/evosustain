create table if not exists public.subscription_plans (
  id text primary key check (id in ('monthly','yearly')),
  name_es text not null,
  name_en text not null,
  interval_unit text not null check (interval_unit in ('month','year')),
  amount_minor integer not null check (amount_minor > 0),
  currency text not null default 'gbp' check (currency = 'gbp'),
  stripe_price_id text unique,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans
  (id,name_es,name_en,interval_unit,amount_minor,currency,active)
values
  ('monthly','Suscripción mensual','Monthly subscription','month',499,'gbp',false),
  ('yearly','Suscripción anual','Annual subscription','year',4999,'gbp',false)
on conflict (id) do update set
  name_es=excluded.name_es,
  name_en=excluded.name_en,
  interval_unit=excluded.interval_unit,
  amount_minor=excluded.amount_minor,
  currency=excluded.currency,
  updated_at=now();

create table if not exists public.reader_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  stripe_price_id text,
  status text not null default 'incomplete'
    check (status in ('incomplete','trialing','active','past_due','canceled','unpaid','incomplete_expired','paused')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  preferred_language text not null default 'es' check (preferred_language in ('es','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reader_subscriptions_user_status_idx
  on public.reader_subscriptions(user_id,status);
create index if not exists reader_subscriptions_period_end_idx
  on public.reader_subscriptions(current_period_end);

create table if not exists public.stripe_webhook_events (
  id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

create table if not exists public.edition_delivery_queue (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.published_editions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  language text not null default 'es' check (language in ('es','en')),
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique(edition_id,user_id)
);

alter table public.subscription_plans enable row level security;
alter table public.reader_subscriptions enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.edition_delivery_queue enable row level security;

revoke all on public.subscription_plans from anon, authenticated;
revoke all on public.reader_subscriptions from anon, authenticated;
revoke all on public.stripe_webhook_events from anon, authenticated;
revoke all on public.edition_delivery_queue from anon, authenticated;

comment on table public.subscription_plans is 'GBP subscription catalogue. Prices remain inactive until Stripe is connected and price IDs are assigned.';
comment on table public.reader_subscriptions is 'Server-managed Stripe subscription state; clients must never grant access from local state.';
comment on table public.stripe_webhook_events is 'Idempotency ledger for verified Stripe webhook events.';
comment on table public.edition_delivery_queue is 'Per-subscriber, language-aware email delivery queue for published digital editions.';
