-- Phase 1: additive, write-disabled evidence store for future shadow settlement verification.
-- This migration creates no historical evidence and does not change package or ledger behavior.

create table if not exists public.chain_settlement_evidence (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.package_purchases(id) on delete restrict,
  evidence_version smallint not null default 1 check (evidence_version > 0),

  chain_id bigint not null check (chain_id > 0),
  transaction_hash text not null check (transaction_hash ~ '^0x[0-9a-fA-F]{64}$'),
  block_number bigint not null check (block_number >= 0),
  block_hash text not null check (block_hash ~ '^0x[0-9a-fA-F]{64}$'),
  transaction_index integer not null check (transaction_index >= 0),
  log_index integer not null check (log_index >= 0),

  token_contract text not null check (token_contract ~ '^0x[0-9a-fA-F]{40}$'),
  sender_address text not null check (sender_address ~ '^0x[0-9a-fA-F]{40}$'),
  receiver_address text not null check (receiver_address ~ '^0x[0-9a-fA-F]{40}$'),
  raw_amount numeric(78,0) not null check (raw_amount > 0),
  token_decimals smallint not null check (token_decimals between 0 and 36),
  receipt_status text not null check (receipt_status = 'success'),

  observed_confirmations integer not null check (observed_confirmations >= 0),
  provider_id text not null check (length(btrim(provider_id)) > 0),
  canonicality_status text not null default 'observed'
    check (canonicality_status in ('observed','canonical','disputed','orphaned')),
  observed_at timestamptz not null default now(),
  verified_at timestamptz not null default now(),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chain_settlement_evidence_one_per_purchase unique (purchase_id),
  constraint chain_settlement_evidence_unique_event unique (chain_id, transaction_hash, log_index)
);

create index if not exists idx_chain_settlement_evidence_chain_block
  on public.chain_settlement_evidence(chain_id, block_number desc);
create index if not exists idx_chain_settlement_evidence_canonicality
  on public.chain_settlement_evidence(canonicality_status, last_checked_at);

alter table public.chain_settlement_evidence enable row level security;
revoke all on table public.chain_settlement_evidence from anon, authenticated;

comment on table public.chain_settlement_evidence is
  'Versioned, append-oriented chain receipt evidence for shadow verification. Not yet written by runtime settlement code; never authoritative for financial accounting until a separately reviewed rollout.';
