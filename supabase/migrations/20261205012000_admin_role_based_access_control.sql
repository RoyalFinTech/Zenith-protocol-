-- Additive staff role model for the separate admin portal.
-- Existing single-admin installations retain access as Super Admin.
-- If multiple admin users already exist, stop and require an operator-led role assignment.

alter table public.admin_users
  add column if not exists role text not null default 'support';

alter table public.admin_users
  drop constraint if exists admin_users_role_check;

alter table public.admin_users
  add constraint admin_users_role_check
  check (role in ('super_admin','admin','finance','support','compliance','operations'));

do $$
declare
  admin_count integer;
begin
  select count(*) into admin_count from public.admin_users;
  if admin_count = 1 then
    update public.admin_users set role = 'super_admin', updated_at = now();
  elsif admin_count > 1 then
    raise exception 'RBAC migration requires explicit role assignment: found % admin users; no roles were changed', admin_count;
  end if;
end
$$;

create index if not exists idx_admin_users_role_active
  on public.admin_users(role, is_active);

comment on column public.admin_users.role is
  'Server-enforced admin portal role. New admin accounts default to least-privilege support.';
