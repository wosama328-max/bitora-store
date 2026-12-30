import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isAdSpendPlatform,
  type AdSpendPlatform,
} from "@/lib/ad-spend";
import { isValidDateOnly } from "@/lib/format";

export type FinanceDailyPoint = {
  day: string;
  orders: number;
  salesTotal: number;
  productRevenue: number;
  cogs: number;
  shippingLoss: number;
  grossProfit: number;
  adSpend: number;
  netProfit: number;
};

export type AdSpendEntry = {
  id: string;
  spentOn: string;
  platform: AdSpendPlatform;
  campaign: string | null;
  amount: number;
  note: string | null;
  createdAt: string;
};

export type AdSpendPlatformTotal = {
  platform: AdSpendPlatform;
  amount: number;
  count: number;
};

export type AdSpendCampaignTotal = {
  campaign: string;
  amount: number;
  entries: number;
};

export type ProductProfitRow = {
  productId: string | null;
  name: string | null;
  slug: string | null;
  quantity: number;
  revenue: number;
  cost: number;
  profit: number;
};

export type FinanceSummary = {
  days: number;
  rangeStart: string;
  rangeEnd: string;
  ordersCount: number;
  salesTotal: number;
  productRevenue: number;
  cogs: number;
  shippingLoss: number;
  grossProfit: number;
  adSpend: number;
  netProfit: number;
  roas: number;
  aov: number;
  profitMargin: number;
  allOrders: number;
  cancelledOrders: number;
  cancelledValue: number;
  deliveredOrders: number;
  adSpendByPlatform: AdSpendPlatformTotal[];
  adSpendByCampaign: AdSpendCampaignTotal[];
  adSpendEntries: AdSpendEntry[];
  daily: FinanceDailyPoint[];
  productProfit: ProductProfitRow[];
};

function obj(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Signed number reader — profit values can be negative. */
function signed(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function num(value: unknown): number {
  const n = signed(value);
  return n >= 0 ? n : 0;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function platform(value: unknown): AdSpendPlatform {
  return isAdSpendPlatform(value) ? value : "other";
}

function mapDaily(value: unknown): FinanceDailyPoint[] {
  return arr(value).map((row) => {
    const raw = obj(row);
    return {
      day: text(raw.day),
      orders: num(raw.orders),
      salesTotal: signed(raw.sales_total),
      productRevenue: signed(raw.product_revenue),
      cogs: signed(raw.cogs),
      shippingLoss: signed(raw.shipping_loss),
      grossProfit: signed(raw.gross_profit),
      adSpend: signed(raw.ad_spend),
      netProfit: signed(raw.net_profit),
    };
  });
}

function mapSpendEntries(value: unknown): AdSpendEntry[] {
  return arr(value).map((row) => {
    const raw = obj(row);
    return {
      id: text(raw.id),
      spentOn: text(raw.spent_on),
      platform: platform(raw.platform),
      campaign: str(raw.campaign),
      amount: num(raw.amount),
      note: str(raw.note),
      createdAt: text(raw.created_at),
    };
  });
}

function mapByPlatform(value: unknown): AdSpendPlatformTotal[] {
  return arr(value).map((row) => {
    const raw = obj(row);
    return {
      platform: platform(raw.platform),
      amount: num(raw.amount),
      count: num(raw.count),
    };
  });
}

function mapByCampaign(value: unknown): AdSpendCampaignTotal[] {
  return arr(value).map((row) => {
    const raw = obj(row);
    return {
      campaign: text(raw.campaign),
      amount: num(raw.amount),
      entries: num(raw.entries),
    };
  });
}

function mapProductProfit(value: unknown): ProductProfitRow[] {
  return arr(value).map((row) => {
    const raw = obj(row);
    return {
      productId: str(raw.product_id),
      name: str(raw.name),
      slug: str(raw.slug),
      quantity: num(raw.quantity),
      revenue: signed(raw.revenue),
      cost: signed(raw.cost),
      profit: signed(raw.profit),
    };
  });
}

/**
 * Admin-only finance + ad spend summary for the last `days` Cairo days.
 * Returns null when the migration/RPC is not applied yet so pages can
 * show a friendly fallback instead of crashing.
 */
export async function getFinanceSummary(
  days = 30,
  day: string | null = null
): Promise<FinanceSummary | null> {
  const safeDays = Math.min(366, Math.max(1, Math.floor(days) || 30));
  const safeDay = day && isValidDateOnly(day) ? day : null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "admin_finance_summary",
      safeDay ? { p_days: 1, p_day: safeDay } : { p_days: safeDays }
    );

    if (error || !data) {
      console.error("[finance] summary rpc failed:", error?.message);
      return null;
    }

    const raw = obj(data);
    return {
      days: num(raw.days) || (safeDay ? 1 : safeDays),
      rangeStart: text(raw.range_start),
      rangeEnd: text(raw.range_end),
      ordersCount: num(raw.orders_count),
      salesTotal: signed(raw.sales_total),
      productRevenue: signed(raw.product_revenue),
      cogs: signed(raw.cogs),
      shippingLoss: signed(raw.shipping_loss),
      grossProfit: signed(raw.gross_profit),
      adSpend: signed(raw.ad_spend),
      netProfit: signed(raw.net_profit),
      roas: num(raw.roas),
      aov: signed(raw.aov),
      profitMargin: signed(raw.profit_margin),
      allOrders: num(raw.all_orders),
      cancelledOrders: num(raw.cancelled_orders),
      cancelledValue: signed(raw.cancelled_value),
      deliveredOrders: num(raw.delivered_orders),
      adSpendByPlatform: mapByPlatform(raw.ad_spend_by_platform),
      adSpendByCampaign: mapByCampaign(raw.ad_spend_by_campaign),
      adSpendEntries: mapSpendEntries(raw.ad_spend_entries),
      daily: mapDaily(raw.daily),
      productProfit: mapProductProfit(raw.product_profit),
    };
  } catch (err) {
    console.error("[finance] summary failed:", err);
    return null;
  }
}
