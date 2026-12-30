-- ============================================================
-- bitora — admin finance & ad spend
--
-- 1) ad_spend_entries: daily ad spend (one row per expense) so the
--    admin can see real profit after advertising.
--    RLS: authenticated (admin) full access, anon has none.
-- 2) admin_finance_summary(p_days): admin-only SECURITY DEFINER RPC
--    returning revenue, product cost, absorbed shipping cost,
--    gross profit, ad spend, net profit after ads, ROAS, AOV,
--    daily breakdown, ad spend by platform/campaign and product profit.
--
-- Profit formula matches admin_dashboard_stats():
--   product_revenue = sum(greatest(subtotal - discount, 0))
--   gross_profit    = product_revenue - cogs - shipping_loss
--   net_profit      = gross_profit - ad_spend
--   where shipping_loss = sum(greatest(shipping_cost - shipping_fee, 0))
--   and cancelled orders are excluded.
--
-- Idempotent: safe to re-run. Run AFTER sql/24.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1) ad_spend_entries
-- ------------------------------------------------------------
create table if not exists public.ad_spend_entries (
  id         uuid primary key default gen_random_uuid(),
  spent_on   date not null default ((now() at time zone 'Africa/Cairo')::date),
  platform   text not null default 'meta'
             check (platform in ('meta', 'tiktok', 'google', 'snapchat', 'other')),
  campaign   text check (campaign is null or char_length(campaign) <= 150),
  amount     numeric(12,2) not null check (amount > 0 and amount <= 100000000),
  note       text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ad_spend_entries_spent_on_idx
  on public.ad_spend_entries (spent_on desc, created_at desc);
create index if not exists ad_spend_entries_platform_idx
  on public.ad_spend_entries (platform);

alter table public.ad_spend_entries enable row level security;

drop policy if exists "ad_spend_entries_admin_all" on public.ad_spend_entries;
create policy "ad_spend_entries_admin_all"
  on public.ad_spend_entries
  for all
  to authenticated
  using (true)
  with check (true);

revoke all on table public.ad_spend_entries from public;
revoke all on table public.ad_spend_entries from anon;
grant select, insert, update, delete on table public.ad_spend_entries to authenticated;
grant all on table public.ad_spend_entries to service_role;

-- ------------------------------------------------------------
-- 2) admin_finance_summary(p_days)
-- ------------------------------------------------------------
create or replace function public.admin_finance_summary(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_days      integer := greatest(1, least(coalesce(p_days, 30), 366));
  v_today     date := (now() at time zone 'Africa/Cairo')::date;
  v_start_day date := v_today - (v_days - 1);
  v_start     timestamptz := (v_start_day::timestamp at time zone 'Africa/Cairo');
  v_end       timestamptz := ((v_today + 1)::timestamp at time zone 'Africa/Cairo');
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'UNAUTHORIZED';
  end if;

  return (
    with
    period_orders as (
      select o.*
      from public.orders o
      where o.created_at >= v_start
        and o.created_at < v_end
    ),
    valid_orders as (
      select o.* from period_orders o where o.status <> 'cancelled'
    ),
    order_counts as (
      select
        count(*)::int as all_orders,
        count(*) filter (where status = 'cancelled')::int as cancelled_orders,
        count(*) filter (where status = 'delivered')::int as delivered_orders,
        coalesce(sum(total) filter (where status = 'cancelled'), 0)::numeric(12,2) as cancelled_value
      from period_orders
    ),
    order_totals as (
      select
        count(*)::int as orders_count,
        coalesce(sum(o.total), 0)::numeric(12,2) as sales_total,
        coalesce(sum(greatest(o.subtotal - coalesce(o.discount, 0), 0)), 0)::numeric(12,2) as product_revenue,
        coalesce(sum(greatest(coalesce(o.shipping_cost, 0) - coalesce(o.shipping_fee, 0), 0)), 0)::numeric(12,2) as shipping_loss
      from valid_orders o
    ),
    costs as (
      select coalesce(sum(oi.cost_price * oi.quantity), 0)::numeric(12,2) as cogs
      from public.order_items oi
      join valid_orders o on o.id = oi.order_id
    ),
    spend as (
      select coalesce(sum(a.amount), 0)::numeric(12,2) as total_spend
      from public.ad_spend_entries a
      where a.spent_on between v_start_day and v_today
    ),
    spend_by_platform as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'platform', p.platform,
        'amount', p.amount,
        'count', p.cnt
      ) order by p.amount desc), '[]'::jsonb) as data
      from (
        select platform,
               sum(amount)::numeric(12,2) as amount,
               count(*)::int as cnt
        from public.ad_spend_entries
        where spent_on between v_start_day and v_today
        group by platform
      ) p
    ),
    spend_by_campaign as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'campaign', c.campaign,
        'amount', c.amount,
        'entries', c.cnt
      ) order by c.amount desc, c.campaign), '[]'::jsonb) as data
      from (
        select btrim(campaign) as campaign,
               sum(amount)::numeric(12,2) as amount,
               count(*)::int as cnt
        from public.ad_spend_entries
        where spent_on between v_start_day and v_today
          and campaign is not null
          and btrim(campaign) <> ''
        group by btrim(campaign)
      ) c
    ),
    spend_entries as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id,
        'spent_on', to_char(e.spent_on, 'YYYY-MM-DD'),
        'platform', e.platform,
        'campaign', nullif(btrim(e.campaign), ''),
        'amount', e.amount,
        'note', nullif(btrim(e.note), ''),
        'created_at', e.created_at
      ) order by e.spent_on desc, e.created_at desc), '[]'::jsonb) as data
      from (
        select *
        from public.ad_spend_entries
        where spent_on between v_start_day and v_today
        order by spent_on desc, created_at desc
        limit 500
      ) e
    ),
    daily_orders as (
      select
        (o.created_at at time zone 'Africa/Cairo')::date as day,
        count(*)::int as orders_count,
        coalesce(sum(o.total), 0)::numeric(12,2) as sales_total,
        coalesce(sum(greatest(o.subtotal - coalesce(o.discount, 0), 0)), 0)::numeric(12,2) as product_revenue,
        coalesce(sum(greatest(coalesce(o.shipping_cost, 0) - coalesce(o.shipping_fee, 0), 0)), 0)::numeric(12,2) as shipping_loss
      from valid_orders o
      group by 1
    ),
    daily_cogs as (
      select
        (o.created_at at time zone 'Africa/Cairo')::date as day,
        coalesce(sum(oi.cost_price * oi.quantity), 0)::numeric(12,2) as cogs
      from public.order_items oi
      join valid_orders o on o.id = oi.order_id
      group by 1
    ),
    daily_spend as (
      select spent_on as day, sum(amount)::numeric(12,2) as ad_spend
      from public.ad_spend_entries
      where spent_on between v_start_day and v_today
      group by 1
    ),
    daily as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'orders', coalesce(dor.orders_count, 0),
        'sales_total', coalesce(dor.sales_total, 0),
        'product_revenue', coalesce(dor.product_revenue, 0),
        'cogs', coalesce(dc.cogs, 0),
        'shipping_loss', coalesce(dor.shipping_loss, 0),
        'gross_profit', coalesce(dor.product_revenue, 0) - coalesce(dc.cogs, 0) - coalesce(dor.shipping_loss, 0),
        'ad_spend', coalesce(ds.ad_spend, 0),
        'net_profit', coalesce(dor.product_revenue, 0) - coalesce(dc.cogs, 0) - coalesce(dor.shipping_loss, 0) - coalesce(ds.ad_spend, 0)
      ) order by d.day), '[]'::jsonb) as data
      from (
        select generate_series(v_start_day, v_today, interval '1 day')::date as day
      ) d
      left join daily_orders dor on dor.day = d.day
      left join daily_cogs dc on dc.day = d.day
      left join daily_spend ds on ds.day = d.day
    ),
    product_profit as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', x.product_id,
        'name', x.name,
        'slug', x.slug,
        'quantity', x.quantity,
        'revenue', x.revenue,
        'cost', x.cost,
        'profit', x.profit
      ) order by x.profit desc, x.revenue desc), '[]'::jsonb) as data
      from (
        select
          pp.product_id,
          pp.name,
          pp.slug,
          pp.quantity,
          pp.revenue,
          pp.cost,
          (pp.revenue - pp.cost)::numeric(12,2) as profit
        from (
          select
            oi.product_id,
            coalesce(p.name, oi.product_name) as name,
            coalesce(p.slug, oi.product_slug) as slug,
            sum(oi.quantity)::int as quantity,
            round(coalesce(sum(greatest(
              oi.subtotal - case
                when o.subtotal > 0 then o.discount * oi.subtotal / o.subtotal
                else 0
              end, 0
            )), 0), 2)::numeric(12,2) as revenue,
            round(coalesce(sum(oi.cost_price * oi.quantity), 0), 2)::numeric(12,2) as cost
          from public.order_items oi
          join valid_orders o on o.id = oi.order_id
          left join public.products p on p.id = oi.product_id
          group by oi.product_id, coalesce(p.name, oi.product_name), coalesce(p.slug, oi.product_slug)
          order by revenue desc
          limit 20
        ) pp
      ) x
    )
    select jsonb_build_object(
      'days', v_days,
      'range_start', to_char(v_start_day, 'YYYY-MM-DD'),
      'range_end', to_char(v_today, 'YYYY-MM-DD'),
      'orders_count', ot.orders_count,
      'sales_total', ot.sales_total,
      'product_revenue', ot.product_revenue,
      'cogs', c.cogs,
      'shipping_loss', ot.shipping_loss,
      'gross_profit', (ot.product_revenue - c.cogs - ot.shipping_loss),
      'ad_spend', sp.total_spend,
      'net_profit', (ot.product_revenue - c.cogs - ot.shipping_loss - sp.total_spend),
      'roas', case
        when sp.total_spend > 0
          then round(ot.product_revenue / sp.total_spend, 2)
        else 0
      end,
      'aov', case
        when ot.orders_count > 0
          then round(ot.product_revenue / ot.orders_count, 2)
        else 0
      end,
      'profit_margin', case
        when ot.product_revenue > 0
          then round(100 * (ot.product_revenue - c.cogs - ot.shipping_loss - sp.total_spend) / ot.product_revenue, 1)
        else 0
      end,
      'all_orders', oc.all_orders,
      'cancelled_orders', oc.cancelled_orders,
      'cancelled_value', oc.cancelled_value,
      'delivered_orders', oc.delivered_orders,
      'ad_spend_by_platform', (select data from spend_by_platform),
      'ad_spend_by_campaign', (select data from spend_by_campaign),
      'ad_spend_entries', (select data from spend_entries),
      'daily', (select data from daily),
      'product_profit', (select data from product_profit)
    )
    from order_totals ot, costs c, spend sp, order_counts oc
  );
end;
$$;

revoke all on function public.admin_finance_summary(integer) from public;
grant execute on function public.admin_finance_summary(integer) to authenticated;
