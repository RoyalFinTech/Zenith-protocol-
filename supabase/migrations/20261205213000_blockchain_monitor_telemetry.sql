-- Durable, non-financial health telemetry for the admin blockchain monitor.
-- Samples contain public chain metadata only; they never drive or mutate settlement accounting.

create table if not exists public.chain_monitor_samples (
  id bigserial primary key,
  provider_id text not null,
  chain_id bigint,
  block_number numeric(78,0),
  latency_ms integer not null check (latency_ms >= 0),
  status text not null check (status in ('healthy','chain_mismatch','unavailable')),
  checked_at timestamptz not null default now()
);

create index if not exists idx_chain_monitor_samples_checked_at
  on public.chain_monitor_samples(checked_at desc);

alter table public.chain_monitor_samples enable row level security;
revoke all on table public.chain_monitor_samples from anon, authenticated;

comment on table public.chain_monitor_samples is
  'Read-only operational telemetry for the admin blockchain monitor; not financial or settlement accounting data.';
