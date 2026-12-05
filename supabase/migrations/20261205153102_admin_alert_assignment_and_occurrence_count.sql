-- Add triage assignment and a separate recurrence counter so routine polling
-- does not suppress incident occurrence increments.
alter table public.admin_alerts
  add column if not exists assigned_to uuid references public.admin_users(id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists last_counted_at timestamptz not null default now();

create index if not exists idx_admin_alerts_assigned_to_status
  on public.admin_alerts(assigned_to,status,last_seen_at desc);
