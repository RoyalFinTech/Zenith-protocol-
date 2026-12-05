-- Staff lifecycle audit records are separate from member activity audit_logs.
-- No existing member or financial records are modified.
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_admin_user_id uuid references public.admin_users(id) on delete set null,
  target_admin_user_id uuid references public.admin_users(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created
  on public.admin_audit_logs(created_at desc);
create index if not exists idx_admin_audit_logs_actor
  on public.admin_audit_logs(actor_admin_user_id, created_at desc);
create index if not exists idx_admin_audit_logs_target
  on public.admin_audit_logs(target_admin_user_id, created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on table public.admin_audit_logs from anon, authenticated;
