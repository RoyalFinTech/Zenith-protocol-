-- Private image evidence attached to authenticated member support cases.
create table if not exists public.member_support_attachments (
  id uuid primary key default gen_random_uuid(),
  support_message_id uuid not null references public.member_support_messages(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 180),
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check (byte_size between 1 and 4194304),
  content bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_member_support_attachments_message
  on public.member_support_attachments(support_message_id,created_at);
alter table public.member_support_attachments enable row level security;
revoke all on table public.member_support_attachments from anon,authenticated;
comment on table public.member_support_attachments is 'Private image evidence for member support cases; only backend-authenticated member/admin routes may access bytes.';