-- Public announcements and wallet-authenticated member support inbox.
create table if not exists public.public_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 5 and 3000),
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_by uuid references public.admin_users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_public_announcements_published
  on public.public_announcements(status,published_at desc);

create table if not exists public.member_support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  category text not null check (category in ('general','technical','account','payment','referral','feedback')),
  subject text not null check (char_length(subject) between 3 and 120),
  message text not null check (char_length(message) between 10 and 5000),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  admin_note text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_member_support_messages_status_created
  on public.member_support_messages(status,created_at desc);
create index if not exists idx_member_support_messages_user_created
  on public.member_support_messages(user_id,created_at desc);

alter table public.public_announcements enable row level security;
alter table public.member_support_messages enable row level security;
revoke all on table public.public_announcements from anon,authenticated;
revoke all on table public.member_support_messages from anon,authenticated;
comment on table public.public_announcements is 'Public read-only platform announcements published by authorized administrators.';
comment on table public.member_support_messages is 'Private member-to-admin support messages; access is enforced by the backend admin and member sessions.';
