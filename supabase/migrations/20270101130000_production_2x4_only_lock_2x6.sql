-- Production launch policy: operate only the 2x4 matrix until the 2x6 programme is formally reopened.
-- Preserve 2x6 package definitions, economics snapshots, matrix placeholders and all historical records.
begin;

update public.programs
set active = false
where code = '2x6';

update public.program_packages pp
set active = false
from public.programs p
where p.id = pp.program_id
  and p.code = '2x6';

create or replace function public.guard_active_program_package_purchase()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_program_code text;
  v_program_active boolean;
  v_package_active boolean;
begin
  if new.status not in ('pending', 'confirmed') then
    return new;
  end if;

  select p.code, p.active, pp.active
    into v_program_code, v_program_active, v_package_active
  from public.program_packages pp
  join public.programs p on p.id = pp.program_id
  where pp.id = new.package_id;

  if not found then
    raise exception using
      errcode = '23503',
      message = 'The selected package does not exist.';
  end if;

  if not coalesce(v_program_active, false) or not coalesce(v_package_active, false) then
    if v_program_code = '2x6' then
      raise exception using
        errcode = '55000',
        message = 'The 2x6 Matrix is coming soon. Only the 2x4 Matrix is currently available.';
    end if;

    raise exception using
      errcode = '55000',
      message = 'This programme is temporarily unavailable.';
  end if;

  return new;
end
$function$;

drop trigger if exists package_purchases_require_active_program
  on public.package_purchases;

create trigger package_purchases_require_active_program
before insert or update of package_id, status
on public.package_purchases
for each row
execute function public.guard_active_program_package_purchase();

commit;
