-- In-app operational alert centre. Alerts contain operational metadata only;
-- they do not store credentials, access tokens, payment secrets or member balances.
create table if not exists public.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  category text not null check (category in ('security','api','blockchain','operations')),
  severity text not null check (severity in ('info','warning','critical')),
  status text not null default 'open' check (status in ('open','acknowledged','resolved')),
  title text not null,
  message text not null,
  source text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurrence_count integer not null default 1 check (occurrence_count > 0),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  acknowledged_by uuid references public.admin_users(id) on delete set null,
  acknowledged_at timestamptz,
  resolved_by uuid references public.admin_users(id) on delete set null,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_admin_alerts_status_severity_seen
  on public.admin_alerts(status, severity, last_seen_at desc);
create index if not exists idx_admin_alerts_category_seen
  on public.admin_alerts(category, last_seen_at desc);
alter table public.admin_alerts enable row level security;
revoke all on table public.admin_alerts from anon, authenticated;
comment on table public.admin_alerts is
  'Staff-only in-app operational incidents. No external notification delivery is performed.';
