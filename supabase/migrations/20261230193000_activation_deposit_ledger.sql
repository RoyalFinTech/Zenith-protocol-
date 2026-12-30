-- Activation-only deposit accounting.
-- Historical direct package payments are deliberately NOT backfilled: they already funded
-- a package and must never become reusable deposit balance.

create table if not exists public.deposit_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  amount numeric(20,8) not null check (amount > 0),
  asset text not null default 'USDT' check (asset = 'USDT'),
  chain_id bigint not null check (chain_id = 56),
  token_address text not null check (token_address ~ '^0x[0-9a-fA-F]{40}$'),
  sender_wallet_address text not null check (sender_wallet_address ~ '^0x[0-9a-fA-F]{40}$'),
  receiver_address text not null check (receiver_address ~ '^0x[0-9a-fA-F]{40}$'),
  status text not null default 'pending' check (status in ('pending','confirmed','failed','expired')),
  tx_hash text,
  transfer_log_index integer,
  block_number bigint,
  confirmations integer not null default 0 check (confirmations >= 0),
  verified_at timestamptz,
  expires_at timestamptz not null default (now() + interval '3 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (tx_hash is null and transfer_log_index is null and block_number is null and verified_at is null)
    or
    (tx_hash is not null
      and tx_hash ~ '^0x[0-9a-fA-F]{64}
create unique index if not exists uq_deposit_intents_chain_transfer
  on public.deposit_intents(chain_id, lower(tx_hash), transfer_log_index)
  where tx_hash is not null;
create index if not exists idx_deposit_intents_user_created
  on public.deposit_intents(user_id, created_at desc);

create table if not exists public.deposit_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  deposit_intent_id uuid references public.deposit_intents(id) on delete restrict,
  package_purchase_id uuid references public.package_purchases(id) on delete restrict,
  entry_type text not null check (entry_type in ('verified_deposit','package_activation','activation_refund')),
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,8) not null check (amount > 0),
  asset text not null default 'USDT' check (asset = 'USDT'),
  reference text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (entry_type = 'verified_deposit' and direction = 'credit' and deposit_intent_id is not null and package_purchase_id is null)
    or
    (entry_type = 'package_activation' and direction = 'debit' and deposit_intent_id is null and package_purchase_id is not null)
    or
    (entry_type = 'activation_refund' and direction = 'credit' and deposit_intent_id is null and package_purchase_id is not null)
  )
);
create unique index if not exists uq_deposit_ledger_verified_deposit
  on public.deposit_ledger_entries(deposit_intent_id) where entry_type = 'verified_deposit';
create unique index if not exists uq_deposit_ledger_activation_debit
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'package_activation';
create unique index if not exists uq_deposit_ledger_activation_refund
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'activation_refund';
create index if not exists idx_deposit_ledger_user_created
  on public.deposit_ledger_entries(user_id, created_at desc);

alter table public.package_purchases
  add column if not exists funding_source text not null default 'wallet_direct'
    check (funding_source in ('wallet_direct','deposit_balance')),
  add column if not exists deposit_balance_debit_entry_id uuid;

alter table public.package_purchases
  add constraint package_purchases_deposit_balance_debit_fk
  foreign key (deposit_balance_debit_entry_id)
  references public.deposit_ledger_entries(id) on delete restrict;
create unique index if not exists uq_package_purchase_deposit_debit
  on public.package_purchases(deposit_balance_debit_entry_id)
  where deposit_balance_debit_entry_id is not null;

alter table public.deposit_intents enable row level security;
alter table public.deposit_ledger_entries enable row level security;
revoke all on table public.deposit_intents from anon, authenticated;
revoke all on table public.deposit_ledger_entries from anon, authenticated;

create or replace function public.prevent_deposit_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'deposit_ledger_entries is append-only';
end;
$$;
revoke all on function public.prevent_deposit_ledger_mutation() from public, anon, authenticated;
drop trigger if exists deposit_ledger_entries_immutable on public.deposit_ledger_entries;
create trigger deposit_ledger_entries_immutable
before update or delete on public.deposit_ledger_entries
for each row execute function public.prevent_deposit_ledger_mutation();
 and transfer_log_index is not null and transfer_log_index >= 0 and block_number is not null and block_number > 0)
  ),
  check (status <> 'confirmed' or (tx_hash is not null and verified_at is not null))
);
create unique index if not exists uq_deposit_intents_chain_transfer
  on public.deposit_intents(chain_id, lower(tx_hash), transfer_log_index)
  where tx_hash is not null;
create index if not exists idx_deposit_intents_user_created
  on public.deposit_intents(user_id, created_at desc);

create table if not exists public.deposit_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  deposit_intent_id uuid references public.deposit_intents(id) on delete restrict,
  package_purchase_id uuid references public.package_purchases(id) on delete restrict,
  entry_type text not null check (entry_type in ('verified_deposit','package_activation','activation_refund')),
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,8) not null check (amount > 0),
  asset text not null default 'USDT' check (asset = 'USDT'),
  reference text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (entry_type = 'verified_deposit' and direction = 'credit' and deposit_intent_id is not null and package_purchase_id is null)
    or
    (entry_type = 'package_activation' and direction = 'debit' and deposit_intent_id is null and package_purchase_id is not null)
    or
    (entry_type = 'activation_refund' and direction = 'credit' and deposit_intent_id is null and package_purchase_id is not null)
  )
);
create unique index if not exists uq_deposit_ledger_verified_deposit
  on public.deposit_ledger_entries(deposit_intent_id) where entry_type = 'verified_deposit';
create unique index if not exists uq_deposit_ledger_activation_debit
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'package_activation';
create unique index if not exists uq_deposit_ledger_activation_refund
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'activation_refund';
create index if not exists idx_deposit_ledger_user_created
  on public.deposit_ledger_entries(user_id, created_at desc);

alter table public.package_purchases
  add column if not exists funding_source text not null default 'wallet_direct'
    check (funding_source in ('wallet_direct','deposit_balance')),
  add column if not exists deposit_balance_debit_entry_id uuid;

alter table public.package_purchases
  add constraint package_purchases_deposit_balance_debit_fk
  foreign key (deposit_balance_debit_entry_id)
  references public.deposit_ledger_entries(id) on delete restrict;
create unique index if not exists uq_package_purchase_deposit_debit
  on public.package_purchases(deposit_balance_debit_entry_id)
  where deposit_balance_debit_entry_id is not null;

alter table public.deposit_intents enable row level security;
alter table public.deposit_ledger_entries enable row level security;
revoke all on table public.deposit_intents from anon, authenticated;
revoke all on table public.deposit_ledger_entries from anon, authenticated;

create or replace function public.prevent_deposit_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'deposit_ledger_entries is append-only';
end;
$$;
revoke all on function public.prevent_deposit_ledger_mutation() from public, anon, authenticated;
drop trigger if exists deposit_ledger_entries_immutable on public.deposit_ledger_entries;
create trigger deposit_ledger_entries_immutable
before update or delete on public.deposit_ledger_entries
for each row execute function public.prevent_deposit_ledger_mutation();

      and transfer_log_index is not null
      and transfer_log_index >= 0
      and block_number is not null
      and block_number > 0)
  ),
  check (
    status <> 'confirmed'
    or (
      tx_hash is not null
      and transfer_log_index is not null
      and block_number is not null
      and verified_at is not null
      and confirmations > 0
    )
  )
);
create unique index if not exists uq_deposit_intents_chain_transfer
  on public.deposit_intents(chain_id, lower(tx_hash), transfer_log_index)
  where tx_hash is not null;
create index if not exists idx_deposit_intents_user_created
  on public.deposit_intents(user_id, created_at desc);

create table if not exists public.deposit_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  deposit_intent_id uuid references public.deposit_intents(id) on delete restrict,
  package_purchase_id uuid references public.package_purchases(id) on delete restrict,
  entry_type text not null check (entry_type in ('verified_deposit','package_activation','activation_refund')),
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,8) not null check (amount > 0),
  asset text not null default 'USDT' check (asset = 'USDT'),
  reference text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (entry_type = 'verified_deposit' and direction = 'credit' and deposit_intent_id is not null and package_purchase_id is null)
    or
    (entry_type = 'package_activation' and direction = 'debit' and deposit_intent_id is null and package_purchase_id is not null)
    or
    (entry_type = 'activation_refund' and direction = 'credit' and deposit_intent_id is null and package_purchase_id is not null)
  )
);
create unique index if not exists uq_deposit_ledger_verified_deposit
  on public.deposit_ledger_entries(deposit_intent_id) where entry_type = 'verified_deposit';
create unique index if not exists uq_deposit_ledger_activation_debit
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'package_activation';
create unique index if not exists uq_deposit_ledger_activation_refund
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'activation_refund';
create index if not exists idx_deposit_ledger_user_created
  on public.deposit_ledger_entries(user_id, created_at desc);

alter table public.package_purchases
  add column if not exists funding_source text not null default 'wallet_direct'
    check (funding_source in ('wallet_direct','deposit_balance')),
  add column if not exists deposit_balance_debit_entry_id uuid;

alter table public.package_purchases
  add constraint package_purchases_deposit_balance_debit_fk
  foreign key (deposit_balance_debit_entry_id)
  references public.deposit_ledger_entries(id) on delete restrict;
create unique index if not exists uq_package_purchase_deposit_debit
  on public.package_purchases(deposit_balance_debit_entry_id)
  where deposit_balance_debit_entry_id is not null;

alter table public.deposit_intents enable row level security;
alter table public.deposit_ledger_entries enable row level security;
revoke all on table public.deposit_intents from anon, authenticated;
revoke all on table public.deposit_ledger_entries from anon, authenticated;

create or replace function public.prevent_deposit_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'deposit_ledger_entries is append-only';
end;
$$;
revoke all on function public.prevent_deposit_ledger_mutation() from public, anon, authenticated;
drop trigger if exists deposit_ledger_entries_immutable on public.deposit_ledger_entries;
create trigger deposit_ledger_entries_immutable
before update or delete on public.deposit_ledger_entries
for each row execute function public.prevent_deposit_ledger_mutation();
 and transfer_log_index is not null and transfer_log_index >= 0 and block_number is not null and block_number > 0)
  ),
  check (status <> 'confirmed' or (tx_hash is not null and verified_at is not null))
);
create unique index if not exists uq_deposit_intents_chain_transfer
  on public.deposit_intents(chain_id, lower(tx_hash), transfer_log_index)
  where tx_hash is not null;
create index if not exists idx_deposit_intents_user_created
  on public.deposit_intents(user_id, created_at desc);

create table if not exists public.deposit_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  deposit_intent_id uuid references public.deposit_intents(id) on delete restrict,
  package_purchase_id uuid references public.package_purchases(id) on delete restrict,
  entry_type text not null check (entry_type in ('verified_deposit','package_activation','activation_refund')),
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,8) not null check (amount > 0),
  asset text not null default 'USDT' check (asset = 'USDT'),
  reference text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (entry_type = 'verified_deposit' and direction = 'credit' and deposit_intent_id is not null and package_purchase_id is null)
    or
    (entry_type = 'package_activation' and direction = 'debit' and deposit_intent_id is null and package_purchase_id is not null)
    or
    (entry_type = 'activation_refund' and direction = 'credit' and deposit_intent_id is null and package_purchase_id is not null)
  )
);
create unique index if not exists uq_deposit_ledger_verified_deposit
  on public.deposit_ledger_entries(deposit_intent_id) where entry_type = 'verified_deposit';
create unique index if not exists uq_deposit_ledger_activation_debit
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'package_activation';
create unique index if not exists uq_deposit_ledger_activation_refund
  on public.deposit_ledger_entries(package_purchase_id) where entry_type = 'activation_refund';
create index if not exists idx_deposit_ledger_user_created
  on public.deposit_ledger_entries(user_id, created_at desc);

alter table public.package_purchases
  add column if not exists funding_source text not null default 'wallet_direct'
    check (funding_source in ('wallet_direct','deposit_balance')),
  add column if not exists deposit_balance_debit_entry_id uuid;

alter table public.package_purchases
  add constraint package_purchases_deposit_balance_debit_fk
  foreign key (deposit_balance_debit_entry_id)
  references public.deposit_ledger_entries(id) on delete restrict;
create unique index if not exists uq_package_purchase_deposit_debit
  on public.package_purchases(deposit_balance_debit_entry_id)
  where deposit_balance_debit_entry_id is not null;

alter table public.deposit_intents enable row level security;
alter table public.deposit_ledger_entries enable row level security;
revoke all on table public.deposit_intents from anon, authenticated;
revoke all on table public.deposit_ledger_entries from anon, authenticated;

create or replace function public.prevent_deposit_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'deposit_ledger_entries is append-only';
end;
$$;
revoke all on function public.prevent_deposit_ledger_mutation() from public, anon, authenticated;
drop trigger if exists deposit_ledger_entries_immutable on public.deposit_ledger_entries;
create trigger deposit_ledger_entries_immutable
before update or delete on public.deposit_ledger_entries
for each row execute function public.prevent_deposit_ledger_mutation();
