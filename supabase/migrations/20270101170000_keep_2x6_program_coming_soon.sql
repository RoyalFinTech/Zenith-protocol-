-- Keep the 2x6 package definitions and economics available for a future launch,
-- but prevent activation while the product policy is "coming soon".
-- This is an availability-only change; it does not alter purchase or settlement records.

update public.programs
set active = false
where code = '2x6';

update public.program_packages pp
set active = false
from public.programs p
where p.id = pp.program_id
  and p.code = '2x6';
