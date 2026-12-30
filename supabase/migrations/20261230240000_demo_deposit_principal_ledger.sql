-- Isolated demo-only principal ledger. Never applied to production.
-- Credits represent simulated deposits; debits fund simulated package activations.
create table if not exists public.demo_deposit_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  amount numeric(20,8) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  check ((status = 'confirmed') = (confirmed_at is not null))
);
create index if not exists demo_deposit_intents_user_created_idx
  on public.demo_deposit_intents(user_id,created_at desc);

create table if not exists public.demo_deposit_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  deposit_intent_id uuid references public.demo_deposit_intents(id) on delete restrict,
  package_purchase_id uuid references public.package_purchases(id) on delete restrict,
  entry_type text not null check (entry_type in ('deposit_credit','activation_debit')),
  amount numeric(20,8) not null check (amount > 0),
  created_at timestamptz not null default now(),
  check (
    (entry_type='deposit_credit' and deposit_intent_id is not null and package_purchase_id is null)
    or
    (entry_type='activation_debit' and package_purchase_id is not null and deposit_intent_id is null)
  )
);
create unique index if not exists demo_deposit_ledger_one_credit_per_intent
  on public.demo_deposit_ledger_entries(deposit_intent_id)
  where entry_type='deposit_credit';
create unique index if not exists demo_deposit_ledger_one_debit_per_purchase
  on public.demo_deposit_ledger_entries(package_purchase_id)
  where entry_type='activation_debit';
create index if not exists demo_deposit_ledger_user_created_idx
  on public.demo_deposit_ledger_entries(user_id,created_at desc);

alter table public.demo_deposit_intents enable row level security;
alter table public.demo_deposit_ledger_entries enable row level security;
revoke all on public.demo_deposit_intents from anon, authenticated;
revoke all on public.demo_deposit_ledger_entries from anon, authenticated;
