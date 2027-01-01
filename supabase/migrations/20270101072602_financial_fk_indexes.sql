-- Cover newly introduced financial foreign keys for efficient parent lookups.
create index if not exists idx_chain_transaction_claims_user_id
  on public.chain_transaction_claims(user_id) where user_id is not null;
create index if not exists idx_withdrawal_payout_intents_admin_user_id
  on public.withdrawal_payout_intents(admin_user_id);
create index if not exists idx_withdrawal_payout_intents_submitted_by_admin_id
  on public.withdrawal_payout_intents(submitted_by_admin_id) where submitted_by_admin_id is not null;