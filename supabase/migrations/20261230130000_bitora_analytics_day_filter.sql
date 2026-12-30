-- ============================================================
-- bitora — single-day filter for analytics + finance
--
-- Adds an optional p_day date argument to:
--   * admin_analytics_overview(p_days, p_day)
--   * admin_finance_summary(p_days, p_day)
-- When p_day is passed, both RPCs return exactly that calendar day
-- (Africa/Cairo boundaries), ignoring p_days. Existing range calls
-- keep working with only p_days supplied.
--
-- Drops the old 1-argument signatures first so PostgREST is never
-- ambiguous between overloads. Idempotent. Run after sql/25.
-- ============================================================

begin;

drop function if exists public.admin_analytics_overview(integer);
drop function if exists public.admin_finance_summary(integer);
create or replace function public.admin_analytics_overview(
  p_days integer default 7,
  p_day date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_days      integer;
  v_start_day date;
  v_end_day   date;
  v_start     timestamptz;
  v_end_ts    timestamptz;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'UNAUTHORIZED';
  end if;

  if p_day is not null then
    v_days := 1;
    v_start_day := p_day;
    v_end_day := p_day;
  else
    v_days := greatest(1, least(coalesce(p_days, 7), 90));
    v_end_day := (now() at time zone 'Africa/Cairo')::date;
    v_start_day := v_end_day - (v_days - 1);
  end if;

  v_start := (v_start_day::timestamp at time zone 'Africa/Cairo');
  v_end_ts := ((v_end_day + 1)::timestamp at time zone 'Africa/Cairo');

  return (
    with
    visits as (
      select sv.* from public.site_visits sv where sv.entered_at >= v_start and sv.entered_at < v_end_ts
    ),
    pageviews as (
      select pv.* from public.analytics_pageviews pv where pv.entered_at >= v_start and pv.entered_at < v_end_ts
    ),
    events as (
      select ev.* from public.analytics_events ev where ev.created_at >= v_start and ev.created_at < v_end_ts
    ),
    visits_per_pv as (
      select sv.visit_id, count(pv.id)::int as page_count
      from visits sv
      left join pageviews pv on pv.visit_id = sv.visit_id
      group by sv.visit_id
    ),
    pv_by_visit as (
      select pv.visit_id, count(*)::int as pageviews
      from pageviews pv
      group by pv.visit_id
    ),
    ev_by_visit as (
      select ev.visit_id,
             count(*) filter (where ev.event_type = 'purchase')::int as purchases,
             coalesce(sum(case when ev.event_type = 'purchase' then ev.value else 0 end), 0) as purchase_value
      from events ev
      where ev.visit_id is not null
      group by ev.visit_id
    ),
    kpi as (
      select
        (select count(distinct visitor_id)::int from visits) as visitors,
        (select count(*)::int from visits) as visits,
        (select count(*)::int from pageviews) as pageviews,
        (select coalesce(round(avg(duration_seconds)), 0)::int from visits) as avg_visit_duration_seconds,
        (select coalesce(round(avg(duration_seconds)), 0)::int from pageviews) as avg_page_duration_seconds,
        (select coalesce(round(avg(max_scroll)), 0)::int from pageviews) as avg_scroll,
        coalesce(round((select count(*)::numeric from pageviews) / nullif((select count(*) from visits), 0), 1), 0) as pages_per_visit,
        (select coalesce(round(100.0 * count(*) filter (where page_count <= 1) / nullif(count(*), 0), 1), 0) from visits_per_pv) as bounce_rate,
        (select count(*)::int from pageviews where product_id is not null) as product_views,
        (select count(distinct visitor_id)::int from pageviews where product_id is not null) as product_viewers,
        (select count(*)::int from events where event_type = 'add_to_cart') as add_to_cart,
        (select count(*)::int from events where event_type = 'add_to_wishlist') as add_to_wishlist,
        (select count(*)::int from events where event_type = 'initiate_checkout') as initiate_checkout,
        (select count(*)::int from events where event_type = 'purchase') as purchases,
        (select coalesce(sum(value), 0) from events where event_type = 'purchase') as purchase_value,
        (select count(*)::int from events) as events_total,
        (select count(*)::int from visits where fbclid is not null or lower(coalesce(source, '')) = 'meta') as meta_visits,
        coalesce(round(100.0 * (select count(*) from events where event_type = 'purchase') / nullif((select count(*) from visits), 0), 1), 0) as conversion_rate
    ),
    daily_visits as (
      select (entered_at at time zone 'Africa/Cairo')::date as day, count(*)::int as visits, count(distinct visitor_id)::int as visitors
      from visits group by 1
    ),
    daily_pv as (
      select (entered_at at time zone 'Africa/Cairo')::date as day, count(*)::int as pageviews
      from pageviews group by 1
    ),
    daily_purchases as (
      select (created_at at time zone 'Africa/Cairo')::date as day, count(*)::int as purchases, coalesce(sum(value), 0) as purchase_value
      from events where event_type = 'purchase' group by 1
    ),
    daily as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'visitors', coalesce(dv.visitors, 0),
        'visits', coalesce(dv.visits, 0),
        'pageviews', coalesce(dp.pageviews, 0),
        'purchases', coalesce(dpu.purchases, 0),
        'purchase_value', coalesce(dpu.purchase_value, 0)
      ) order by d.day), '[]'::jsonb) as data
      from (
        select generate_series(v_start_day, v_end_day, interval '1 day')::date as day
      ) d
      left join daily_visits dv on dv.day = d.day
      left join daily_pv dp on dp.day = d.day
      left join daily_purchases dpu on dpu.day = d.day
    ),
    funnel as (
      select jsonb_build_object(
        'product_views', k.product_views,
        'product_viewers', k.product_viewers,
        'add_to_cart', k.add_to_cart,
        'add_to_cart_visitors', (select count(distinct visitor_id)::int from events where event_type = 'add_to_cart' and visitor_id is not null),
        'initiate_checkout', k.initiate_checkout,
        'initiate_checkout_visitors', (select count(distinct visitor_id)::int from events where event_type = 'initiate_checkout' and visitor_id is not null),
        'purchases', k.purchases,
        'purchase_visitors', (select count(distinct visitor_id)::int from events where event_type = 'purchase' and visitor_id is not null),
        'purchase_value', k.purchase_value
      ) as data
      from kpi k
    ),
    top_products as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', t.product_id,
        'slug', t.slug,
        'name', t.name,
        'views', t.views,
        'unique_visitors', t.unique_visitors,
        'avg_duration_seconds', t.avg_duration_seconds,
        'total_duration_seconds', t.total_duration_seconds,
        'avg_scroll', t.avg_scroll,
        'add_to_cart', t.add_to_cart,
        'wishlist_adds', t.wishlist_adds
      ) order by t.views desc), '[]'::jsonb) as data
      from (
        select pv.product_id,
               p.slug,
               p.name,
               count(*)::int as views,
               count(distinct pv.visitor_id)::int as unique_visitors,
               coalesce(round(avg(pv.duration_seconds)), 0)::int as avg_duration_seconds,
               coalesce(sum(pv.duration_seconds), 0)::int as total_duration_seconds,
               coalesce(round(avg(pv.max_scroll)), 0)::int as avg_scroll,
               (select count(*)::int from events e where e.product_id = pv.product_id and e.event_type = 'add_to_cart') as add_to_cart,
               (select count(*)::int from events e where e.product_id = pv.product_id and e.event_type = 'add_to_wishlist') as wishlist_adds
        from pageviews pv
        join public.products p on p.id = pv.product_id
        where pv.product_id is not null
        group by pv.product_id, p.slug, p.name
        order by count(*) desc
        limit 20
      ) t
    ),
    sources as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'source', s.source,
        'medium', s.medium,
        'campaign', s.campaign,
        'visits', s.visits,
        'visitors', s.visitors,
        'pageviews', s.pageviews,
        'meta_visits', s.meta_visits,
        'purchases', s.purchases,
        'purchase_value', s.purchase_value
      ) order by s.visits desc), '[]'::jsonb) as data
      from (
        select coalesce(nullif(btrim(v.source), ''), 'direct') as source,
               nullif(btrim(v.medium), '') as medium,
               nullif(btrim(v.campaign), '') as campaign,
               count(*)::int as visits,
               count(distinct v.visitor_id)::int as visitors,
               coalesce(sum(coalesce(pb.pageviews, 0)), 0)::int as pageviews,
               count(*) filter (where nullif(btrim(v.fbclid), '') is not null)::int as meta_visits,
               coalesce(sum(coalesce(eb.purchases, 0)), 0)::int as purchases,
               coalesce(sum(coalesce(eb.purchase_value, 0)), 0) as purchase_value
        from visits v
        left join pv_by_visit pb on pb.visit_id = v.visit_id
        left join ev_by_visit eb on eb.visit_id = v.visit_id
        group by 1, 2, 3
        order by count(*) desc
        limit 20
      ) s
    ),
    device_types as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'label', d.device_type, 'visits', d.visits, 'visitors', d.visitors
      ) order by d.visits desc), '[]'::jsonb) as data
      from (
        select coalesce(nullif(btrim(v.device_type), ''), 'unknown') as device_type,
               count(*)::int as visits,
               count(distinct v.visitor_id)::int as visitors
        from visits v group by 1
      ) d
    ),
    browsers as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'label', b.browser, 'visits', b.visits, 'visitors', b.visitors
      ) order by b.visits desc), '[]'::jsonb) as data
      from (
        select coalesce(nullif(btrim(v.browser), ''), 'unknown') as browser,
               count(*)::int as visits,
               count(distinct v.visitor_id)::int as visitors
        from visits v group by 1
      ) b
    ),
    os_list as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'label', o.os, 'visits', o.visits, 'visitors', o.visitors
      ) order by o.visits desc), '[]'::jsonb) as data
      from (
        select coalesce(nullif(btrim(v.os), ''), 'unknown') as os,
               count(*)::int as visits,
               count(distinct v.visitor_id)::int as visitors
        from visits v group by 1
      ) o
    ),
    pages as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'path', pg.path,
        'views', pg.views,
        'unique_visitors', pg.unique_visitors,
        'avg_duration_seconds', pg.avg_duration_seconds,
        'avg_scroll', pg.avg_scroll
      ) order by pg.views desc), '[]'::jsonb) as data
      from (
        select pv.path,
               count(*)::int as views,
               count(distinct pv.visitor_id)::int as unique_visitors,
               coalesce(round(avg(pv.duration_seconds)), 0)::int as avg_duration_seconds,
               coalesce(round(avg(pv.max_scroll)), 0)::int as avg_scroll
        from pageviews pv
        group by pv.path
        order by count(*) desc
        limit 20
      ) pg
    ),
    events_summary as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'event_type', e.event_type,
        'count', e.cnt,
        'unique_visitors', e.unique_visitors,
        'purchase_value', e.purchase_value
      ) order by e.cnt desc), '[]'::jsonb) as data
      from (
        select ev.event_type,
               count(*)::int as cnt,
               count(distinct ev.visitor_id)::int as unique_visitors,
               coalesce(sum(case when ev.event_type = 'purchase' then ev.value else 0 end), 0) as purchase_value
        from events ev
        group by ev.event_type
        order by count(*) desc
      ) e
    )
    select jsonb_build_object(
      'days', v_days,
      'range_start', to_char(v_start_day, 'YYYY-MM-DD'),
      'range_end', to_char(v_end_day, 'YYYY-MM-DD'),
      'kpis', (select to_jsonb(k) from kpi k),
      'daily', (select data from daily),
      'funnel', (select data from funnel),
      'top_products', (select data from top_products),
      'sources', (select data from sources),
      'devices', (select data from device_types),
      'browsers', (select data from browsers),
      'operating_systems', (select data from os_list),
      'pages', (select data from pages),
      'events', (select data from events_summary)
    )
  );
end;
$$;

create or replace function public.admin_finance_summary(
  p_days integer default 30,
  p_day date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_days      integer;
  v_end_day   date;
  v_start_day date;
  v_start     timestamptz;
  v_end       timestamptz;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'UNAUTHORIZED';
  end if;

  if p_day is not null then
    v_days := 1;
    v_start_day := p_day;
    v_end_day := p_day;
  else
    v_days := greatest(1, least(coalesce(p_days, 30), 366));
    v_end_day := (now() at time zone 'Africa/Cairo')::date;
    v_start_day := v_end_day - (v_days - 1);
  end if;

  v_start := (v_start_day::timestamp at time zone 'Africa/Cairo');
  v_end := ((v_end_day + 1)::timestamp at time zone 'Africa/Cairo');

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
      where a.spent_on between v_start_day and v_end_day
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
        where spent_on between v_start_day and v_end_day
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
        where spent_on between v_start_day and v_end_day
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
        where spent_on between v_start_day and v_end_day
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
      where spent_on between v_start_day and v_end_day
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
        select generate_series(v_start_day, v_end_day, interval '1 day')::date as day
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
      'range_end', to_char(v_end_day, 'YYYY-MM-DD'),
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
revoke all on function public.admin_analytics_overview(integer, date) from public;
grant execute on function public.admin_analytics_overview(integer, date) to authenticated;

revoke all on function public.admin_finance_summary(integer, date) from public;
grant execute on function public.admin_finance_summary(integer, date) to authenticated;

notify pgrst, 'reload schema';

commit;
