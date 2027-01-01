-- Canonical binary matrix model: a virtual YOU root sits above positions 1 and 2.
-- Preserve historical earnings and ledger snapshots. This guarded repair moves the
-- legacy active position-2 member to position 3 and the empty position-3 node to
-- position 2. A temporary unused position avoids the unique (program_id, position)
-- constraint during the swap. No financial ledger rows are modified.

begin;

do $$
declare
  r record;
  active_node_id uuid;
  available_node_id uuid;
  member_id uuid;
  parent_id uuid;
  temporary_position integer;
begin
  for r in
    select id, code
    from public.programs
    where code in ('2x4','2x6')
  loop
    active_node_id := null;
    available_node_id := null;
    member_id := null;
    parent_id := null;
    temporary_position := null;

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

      select coalesce(max(position),0)+1 into temporary_position
      from public.matrix_nodes
      where program_id=r.id;

      -- Free the occupied position 2 without violating the unique position key.
      update public.matrix_nodes
      set position=temporary_position
      where id=active_node_id;

      update public.matrix_nodes
      set position=2, level=1
      where id=available_node_id;

      update public.matrix_nodes
      set position=3, level=2
      where id=active_node_id;

      update public.matrix_memberships
      set position=3, level=2, updated_at=now()
      where id=member_id;

      -- parent_node_id remains attached to the active position-1 node.
    end if;
  end loop;
end $$;

commit;
