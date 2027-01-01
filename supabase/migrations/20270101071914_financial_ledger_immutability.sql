-- Protect global transaction claims and platform withdrawal accounting from edits.
create or replace function public.prevent_financial_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception '%.% is append-only', TG_TABLE_SCHEMA, TG_TABLE_NAME;
end;
$$;
revoke all on function public.prevent_financial_ledger_mutation() from public, anon, authenticated;
drop trigger if exists chain_transaction_claims_immutable on public.chain_transaction_claims;
create trigger chain_transaction_claims_immutable
before update or delete on public.chain_transaction_claims
for each row execute function public.prevent_financial_ledger_mutation();
drop trigger if exists platform_withdrawal_ledger_immutable on public.platform_withdrawal_ledger;
create trigger platform_withdrawal_ledger_immutable
before update or delete on public.platform_withdrawal_ledger
for each row execute function public.prevent_financial_ledger_mutation();
