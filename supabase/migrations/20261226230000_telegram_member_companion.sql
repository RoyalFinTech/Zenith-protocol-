create table if not exists public.telegram_member_links (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  telegram_chat_id bigint not null unique,
  telegram_user_id bigint not null unique,
  telegram_username text,
  announcements_enabled boolean not null default true,
  personal_notifications_enabled boolean not null default true,
  referral_updates_enabled boolean not null default true,
  linked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.telegram_link_tokens (
  token_hash text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_telegram_link_tokens_user_expiry
  on public.telegram_link_tokens(user_id,expires_at desc);
create table if not exists public.telegram_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  telegram_chat_id bigint not null,
  message_type text not null check (message_type in ('announcement','personal','referral','support')),
  message_text text not null check (char_length(message_text) between 1 and 4096),
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts integer not null default 0 check (attempts between 0 and 10),
  next_attempt_at timestamptz not null default now(),
  telegram_message_id bigint,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists idx_telegram_outbox_pending
  on public.telegram_outbox(status,next_attempt_at,created_at);
create index if not exists idx_telegram_outbox_chat_pending
  on public.telegram_outbox(telegram_chat_id,status,created_at);
create table if not exists public.telegram_webhook_updates (
  update_id bigint primary key,
  processed_at timestamptz not null default now()
);
alter table public.telegram_member_links enable row level security;
alter table public.telegram_link_tokens enable row level security;
alter table public.telegram_outbox enable row level security;
alter table public.telegram_webhook_updates enable row level security;
revoke all on table public.telegram_member_links from anon,authenticated;
revoke all on table public.telegram_link_tokens from anon,authenticated;
revoke all on table public.telegram_outbox from anon,authenticated;
revoke all on table public.telegram_webhook_updates from anon,authenticated;
comment on table public.telegram_member_links is 'Optional Telegram companion destinations linked only after a wallet-authenticated, single-use deep-link pairing flow.';
comment on table public.telegram_link_tokens is 'Hashed, short-lived, single-use Telegram pairing tokens; never used for login or account recovery.';
comment on table public.telegram_outbox is 'Backend-only delivery queue for opted-in Telegram announcements, personal updates, referral updates and support replies.';
comment on table public.telegram_webhook_updates is 'Telegram Bot API webhook update IDs used for duplicate delivery protection.';