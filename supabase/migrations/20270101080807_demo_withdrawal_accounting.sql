-- Demo-only withdrawal service-fee accounting.
-- A completed simulated payout recognizes the fee but never records a chain hash or gas spend.
create table if not exists public.demo_platform_withdrawal_ledger (
  id uuid primary key default gen_random_uuid(),
  withdrawal_request_id uuid not null references public.withdrawal_requests(id) on delete restrict,
  kind text not null check (kind in ('service_fee','network_gas')),
  amount numeric(30,18) not null check (amount >= 0),
  asset text not null check (asset in ('USDT','BNB')),
  simulated boolean not null default true check (simulated = true),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (withdrawal_request_id, kind),
  check ((kind='service_fee' and asset='USDT') or (kind='network_gas' and asset='BNB'))
);
create index if not exists idx_demo_platform_withdrawal_ledger_kind_time
  on public.demo_platform_withdrawal_ledger(kind,created_at desc);
alter table public.demo_platform_withdrawal_ledger enable row level security;
revoke all on table public.demo_platform_withdrawal_ledger from anon,authenticated;
create or replace function public.prevent_demo_platform_withdrawal_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'demo_platform_withdrawal_ledger is append-only';
end;
$$;
revoke all on function public.prevent_demo_platform_withdrawal_ledger_mutation() from public,anon,authenticated;
drop trigger if exists demo_platform_withdrawal_ledger_immutable on public.demo_platform_withdrawal_ledger;
create trigger demo_platform_withdrawal_ledger_immutable
before update or delete on public.demo_platform_withdrawal_ledger
for each row execute function public.prevent_demo_platform_withdrawal_ledger_mutation();
