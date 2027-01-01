-- Enforce append-only accounting for simulated demo principal.
-- This migration is demo-only and never applies to the production database.
create or replace function public.prevent_demo_deposit_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'demo_deposit_ledger_entries is append-only';
end;
$$;
revoke all on function public.prevent_demo_deposit_ledger_mutation() from public, anon, authenticated;
drop trigger if exists demo_deposit_ledger_entries_immutable on public.demo_deposit_ledger_entries;
create trigger demo_deposit_ledger_entries_immutable
before update or delete on public.demo_deposit_ledger_entries
for each row execute function public.prevent_demo_deposit_ledger_mutation();
