-- ============================================================
-- bitora - 24_product_category_order.sql
--
-- Per-category product ordering shown on /products?category=...
-- (managed from /admin/product-order).
--
-- Keeps products.sort_order as the global "all products" order;
-- category_sort_order controls the order inside each category only.
--
-- Existing products are backfilled from the current global order so
-- the storefront order inside each category does not change on upgrade.
--
-- FULLY IDEMPOTENT: safe to run repeatedly (backfill runs only when the
-- column is first added). Run AFTER sql/23.
-- ============================================================

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'products'
      and column_name = 'category_sort_order'
  ) then
    alter table public.products
      add column category_sort_order integer not null default 0;

    with ranked as (
      select
        id,
        row_number() over (
          partition by category_id
          order by sort_order asc, created_at desc, id asc
        ) - 1 as position
      from public.products
    )
    update public.products p
    set category_sort_order = ranked.position
    from ranked
    where p.id = ranked.id;
  end if;
end
$$;

create index if not exists idx_products_category_sort_order
  on public.products (category_id, category_sort_order);
