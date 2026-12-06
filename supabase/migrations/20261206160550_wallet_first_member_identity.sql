-- Wallet-first member identity: keep profile fields optional and retain referral attribution.
alter table public.app_users
  alter column username drop not null,
  alter column display_name drop not null,
  add column if not exists full_name text;

create table if not exists public.member_referrals (
  id uuid primary key default gen_random_uuid(),
  referred_user_id uuid not null references public.app_users(id) on delete cascade,
  referrer_user_id uuid not null references public.app_users(id) on delete restrict,
  referral_code text not null,
  created_at timestamptz not null default now(),
  constraint member_referrals_one_referrer unique (referred_user_id),
  constraint member_referrals_not_self check (referred_user_id <> referrer_user_id)
);

create index if not exists idx_member_referrals_referrer_created
  on public.member_referrals(referrer_user_id, created_at desc);

alter table public.member_referrals enable row level security;
revoke all on table public.member_referrals from anon, authenticated;

comment on table public.member_referrals is
  'Wallet-first referral attribution captured at first successful wallet authentication; does not change financial or matrix placement records.';
