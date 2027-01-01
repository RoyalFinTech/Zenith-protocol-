-- Canonical binary matrix model: a virtual YOU root sits above positions 1 and 2.
-- Existing confirmed earnings are immutable historical snapshots. This migration
-- only repairs the demo-era legacy placement where an active position 2 was
-- incorrectly stored as a child of position 1. It moves that member to position
-- 3 (a real child of position 1) while swapping the available position-3 row
-- into position 2. No ledger or earnings row is rewritten.

begin;

do $$
declare
  r record;
  active_node_id uuid;
  available_node_id uuid;
  member_id uuid;
  parent_id uuid;
begin
  for r in
    select id, code
    from public.programs
    where code in ('2x4','2x6')
  loop
    select n.id, m.id, m.parent_node_id
      into active_node_id, member_id, parent_id
    from public.matrix_nodes n
    join public.matrix_memberships m on m.node_id=n.id
    where n.program_id=r.id
      and n.position=2
      and n.status='active'
      and m.status in ('active','completed')
    for update of n,m;

    if active_node_id is not null then
      if parent_id is null or not exists (
        select 1 from public.matrix_nodes p
        where p.id=parent_id and p.program_id=r.id and p.position=1 and p.status='active'
      ) then
        raise exception 'Matrix position 2 in program % has an unexpected parent; manual review required', r.code;
      end if;

      select id into available_node_id
      from public.matrix_nodes
      where program_id=r.id and position=3 and status='available' and user_id is null
      for update;

      if available_node_id is null then
        raise exception 'Matrix position 3 in program % is not available; manual review required', r.code;
      end if;

      -- Move the empty slot first to avoid the unique (program_id, position) constraint.
      update public.matrix_nodes
      set position=2, level=1
      where id=available_node_id;

      update public.matrix_nodes
      set position=3, level=2
      where id=active_node_id;

      update public.matrix_memberships
      set position=3, level=2, updated_at=now()
      where id=member_id;

      -- The existing parent_node_id already points to position 1 and remains valid.
    end if;
  end loop;
end $$;

commit;
