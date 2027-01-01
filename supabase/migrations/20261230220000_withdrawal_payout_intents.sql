-- A payout intent is prepared by an authorized admin and then signed by the
-- treasury wallet in the browser. No private key is stored by the backend.
create table if not exists public.withdrawal_payout_intents (
  id uuid primary key default gen_random_uuid(),
  withdrawal_request_id uuid not null references public.withdrawal_requests(id) on delete restrict,
  admin_user_id uuid not null references public.admin_users(id) on delete restrict,
  submitted_by_admin_id uuid references public.admin_users(id) on delete set null,
  sender_address text not null check (sender_address ~* '^0x[0-9a-f]{40}$'),
  recipient_address text not null check (recipient_address ~* '^0x[0-9a-f]{40}$'),
  chain_id bigint not null check (chain_id = 56),
  nonce bigint not null check (nonce >= 0),
  token_address text not null check (token_address ~* '^0x[0-9a-f]{40}$'),
  token_decimals smallint not null check (token_decimals between 6 and 18),
  amount numeric(20,8) not null check (amount > 0),
  amount_raw numeric(78,0) not null check (amount_raw > 0),
  calldata text not null check (calldata ~* '^0x[a-f0-9]+$'),
  gas_estimate numeric(78,0) not null check (gas_estimate > 0),
  gas_price_wei numeric(78,0) not null check (gas_price_wei > 0),
  status text not null default 'prepared' check (status in ('prepared','submitted','verified','failed','cancelled')),
  tx_hash text check (tx_hash is null or tx_hash ~* '^0x[0-9a-f]{64}$'),
  gas_used numeric(78,0),
  effective_gas_price_wei numeric(78,0),
  actual_gas_cost_wei numeric(78,0),
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists uq_withdrawal_payout_intents_active_withdrawal
  on public.withdrawal_payout_intents(withdrawal_request_id)
  where status in ('prepared','submitted','verified');
create unique index if not exists uq_withdrawal_payout_intents_active_sender_nonce
  on public.withdrawal_payout_intents(chain_id,lower(sender_address),nonce)
  where status in ('prepared','submitted','verified');
create unique index if not exists uq_withdrawal_payout_intents_tx_hash
  on public.withdrawal_payout_intents(lower(tx_hash)) where tx_hash is not null;
alter table public.withdrawal_payout_intents enable row level security;
revoke all on table public.withdrawal_payout_intents from anon, authenticated;
