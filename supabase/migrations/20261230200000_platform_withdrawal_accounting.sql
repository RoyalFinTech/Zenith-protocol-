-- Record withdrawal platform service fees and actual BNB network costs separately.
-- Rows are written only after the payout transaction is verified on-chain.
create table if not exists public.platform_withdrawal_ledger (
  id uuid primary key default gen_random_uuid(),
  withdrawal_request_id uuid not null references public.withdrawal_requests(id) on delete restrict,
  kind text not null check (kind in ('service_fee','network_gas')),
  amount numeric(30,18) not null check (amount >= 0),
  asset text not null check (asset in ('USDT','BNB')),
  tx_hash text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (withdrawal_request_id, kind),
  check ((kind = 'service_fee' and asset = 'USDT') or (kind = 'network_gas' and asset = 'BNB'))
);

create index if not exists idx_platform_withdrawal_ledger_kind_time
  on public.platform_withdrawal_ledger(kind, created_at desc);

alter table public.platform_withdrawal_ledger enable row level security;
revoke all on table public.platform_withdrawal_ledger from anon, authenticated;
