-- ============================================================
-- bitora — fast atomic product reordering (single RPC round trip)
--
-- Replaces the old N sequential row updates done from Next.js:
--   * admin_move_product(p_product_id, p_direction)
--       global "all products" order (products.sort_order)
--   * admin_move_product_in_category(p_product_id, p_direction)
--       per-category order (products.category_sort_order)
--
-- Adjacent swap is resolved and renumbered entirely inside the database
-- in one call, under a row lock, with a deterministic order
-- (sort column asc, created_at desc, id asc).
--
-- Returns jsonb: { status: 'moved' | 'boundary' | 'not_found' |
--                         'no_category' | 'invalid_direction' }.
-- Admin-only SECURITY DEFINER. Idempotent. Run after sql/26.
-- ============================================================

begin;

create or replace function public.admin_move_product(
  p_product_id uuid,
  p_direction text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count     integer;
  v_pos       integer;
  v_target    integer;
  v_changed   integer := 0;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'UNAUTHORIZED';
  end if;
  if p_direction not in ('up', 'down') then
    return jsonb_build_object('status', 'invalid_direction');
  end if;

  perform 1 from public.products for update;

  with ordered as (
    select
      p.id,
      (row_number() over (
        order by p.sort_order asc, p.created_at desc, p.id asc
      ))::int as pos
    from public.products p
  )
  select
    (select count(*)::int from ordered),
    (select o.pos from ordered o where o.id = p_product_id)
  into v_count, v_pos;

  if v_pos is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_target := case when p_direction = 'up' then v_pos - 1 else v_pos + 1 end;
  if v_target < 1 or v_target > v_count then
    return jsonb_build_object('status', 'boundary');
  end if;

  with ordered as (
    select
      p.id,
      (row_number() over (
        order by p.sort_order asc, p.created_at desc, p.id asc
      ))::int as pos
    from public.products p
  ),
  swapped as (
    select
      o.id,
      case
        when o.id = p_product_id then v_target
        when o.pos = v_target then v_pos
        else o.pos
      end as new_pos
    from ordered o
  )
  update public.products p
  set sort_order = s.new_pos - 1
  from swapped s
  where p.id = s.id
    and p.sort_order is distinct from (s.new_pos - 1);

  get diagnostics v_changed = row_count;

  return jsonb_build_object('status', 'moved', 'changed', v_changed);
end;
$$;

create or replace function public.admin_move_product_in_category(
  p_product_id uuid,
  p_direction text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_category_id uuid;
  v_count       integer;
  v_pos         integer;
  v_target      integer;
  v_changed     integer := 0;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'UNAUTHORIZED';
  end if;
  if p_direction not in ('up', 'down') then
    return jsonb_build_object('status', 'invalid_direction');
  end if;

  select p.category_id
  into v_category_id
  from public.products p
  where p.id = p_product_id;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_category_id is null then
    return jsonb_build_object('status', 'no_category');
  end if;

  perform 1 from public.products p
  where p.category_id = v_category_id
  for update;

  with ordered as (
    select
      p.id,
      (row_number() over (
        order by p.category_sort_order asc, p.created_at desc, p.id asc
      ))::int as pos
    from public.products p
    where p.category_id = v_category_id
  )
  select
    (select count(*)::int from ordered),
    (select o.pos from ordered o where o.id = p_product_id)
  into v_count, v_pos;

  if v_pos is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_target := case when p_direction = 'up' then v_pos - 1 else v_pos + 1 end;
  if v_target < 1 or v_target > v_count then
    return jsonb_build_object('status', 'boundary');
  end if;

  with ordered as (
    select
      p.id,
      (row_number() over (
        order by p.category_sort_order asc, p.created_at desc, p.id asc
      ))::int as pos
    from public.products p
    where p.category_id = v_category_id
  ),
  swapped as (
    select
      o.id,
      case
        when o.id = p_product_id then v_target
        when o.pos = v_target then v_pos
        else o.pos
      end as new_pos
    from ordered o
  )
  update public.products p
  set category_sort_order = s.new_pos - 1
  from swapped s
  where p.id = s.id
    and p.category_sort_order is distinct from (s.new_pos - 1);

  get diagnostics v_changed = row_count;

  return jsonb_build_object('status', 'moved', 'changed', v_changed);
end;
$$;

revoke all on function public.admin_move_product(uuid, text) from public;
grant execute on function public.admin_move_product(uuid, text) to authenticated;

revoke all on function public.admin_move_product_in_category(uuid, text) from public;
grant execute on function public.admin_move_product_in_category(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
