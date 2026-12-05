-- Add an explicit member access state for operator-controlled suspension.
-- Existing members remain active; no member, matrix, ledger, purchase or withdrawal
-- records are rewritten. Session revocation is performed by the admin action endpoint.
alter table public.app_users
  add column if not exists account_status text not null default 'active';

alter table public.app_users
  drop constraint if exists app_users_account_status_check;

alter table public.app_users
  add constraint app_users_account_status_check
  check (account_status in ('active','suspended'));

alter table public.app_users
  add column if not exists suspended_at timestamptz,
  add column if not exists suspension_reason text;

create index if not exists idx_app_users_account_status
  on public.app_users(account_status, created_at desc);

comment on column public.app_users.account_status is
  'Member access control state. Suspended accounts cannot create or use authenticated sessions.';
