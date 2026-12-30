-- Add an explicit gross / service-fee / net-payout split to withdrawal requests.
-- Historical requests retain their original gross payout semantics (fee = 0).
alter table public.withdrawal_requests
  add column if not exists service_fee numeric(20,8) not null default 0,
  add column if not exists payout_amount numeric(20,8);

update public.withdrawal_requests
set payout_amount = amount
where payout_amount is null;

alter table public.withdrawal_requests
  alter column payout_amount set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'withdrawal_requests_amount_split_check'
      and conrelid = 'public.withdrawal_requests'::regclass
  ) then
    alter table public.withdrawal_requests
      add constraint withdrawal_requests_amount_split_check
      check (amount = service_fee + payout_amount and service_fee >= 0 and payout_amount > 0);
  end if;
end $$;
