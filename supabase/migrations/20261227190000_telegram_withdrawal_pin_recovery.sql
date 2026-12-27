-- Move withdrawal PIN recovery delivery to the member's already-linked private Telegram chat.
-- Wallet authentication remains mandatory for requesting and completing a PIN reset.
alter table public.pin_reset_challenges
  alter column whatsapp_number drop not null,
  add column if not exists telegram_chat_id bigint;

update public.pin_reset_challenges
set consumed_at=coalesce(consumed_at,now())
where consumed_at is null;

create index if not exists idx_pin_reset_challenges_telegram_active
  on public.pin_reset_challenges(user_id,telegram_chat_id,created_at desc)
  where consumed_at is null;

comment on column public.pin_reset_challenges.telegram_chat_id is
  'Private Telegram chat receiving a single-use withdrawal PIN recovery code; never used for wallet sign-in or wallet recovery.';
