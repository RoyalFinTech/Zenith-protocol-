-- Demo withdrawals use the same gross/fee/net accounting as production.
-- This migration never enables a real payout signer or treasury wallet.
alter table public.withdrawal_requests
  add column if not exists service_fee numeric(20,8) not null default 0,
  add column if not exists payout_amount numeric(20,8);
update public.withdrawal_requests
set payout_amount=amount
where payout_amount is null;
alter table public.withdrawal_requests
  alter column payout_amount set not null;
alter table public.withdrawal_requests
  drop constraint if exists withdrawal_requests_gross_fee_net_check;
alter table public.withdrawal_requests
  add constraint withdrawal_requests_gross_fee_net_check
  check (amount = service_fee + payout_amount and service_fee >= 0 and payout_amount >= 0);
