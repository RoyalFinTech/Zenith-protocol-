-- Global transaction claims prevent the same BNB Smart Chain transaction
-- from being accepted once as a direct package payment and again as a deposit.
create table if not exists public.chain_transaction_claims (
  id uuid primary key default gen_random_uuid(),
  chain_id bigint not null check (chain_id = 56),
  tx_hash text not null check (tx_hash ~ '^0x[0-9a-fA-F]{64}$'),
  claim_type text not null check (claim_type in ('package_purchase','deposit_intent')),
  claim_id uuid not null,
  user_id uuid not null references public.app_users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_chain_transaction_claims_chain_hash
  on public.chain_transaction_claims(chain_id,lower(tx_hash));
create unique index if not exists uq_chain_transaction_claims_owner
  on public.chain_transaction_claims(claim_type,claim_id);

-- Backfill all hashes already recorded by the two flows before enabling new claims.
-- If a hash is already shared across flows, migration fails rather than choosing a
-- winner and silently preserving a possible double-credit/double-activation.
-- The unique chain/hash index intentionally rejects any existing cross-flow duplicate
-- during backfill, causing the whole migration to stop for manual reconciliation.

insert into public.chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
select 56,pp.payment_tx_hash,'package_purchase',pp.id,pp.user_id
from public.package_purchases pp
where pp.payment_tx_hash is not null
;

insert into public.chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
select di.chain_id,di.tx_hash,'deposit_intent',di.id,di.user_id
from public.deposit_intents di
where di.tx_hash is not null
;

alter table public.chain_transaction_claims enable row level security;
revoke all on table public.chain_transaction_claims from anon, authenticated;
