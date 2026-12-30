import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Hourglass,
  Megaphone,
  Package,
  ReceiptText,
  Target,
  Timer,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { getDashboardStats } from "@/lib/db/orders";
import { getVisitStats } from "@/lib/db/analytics";
import { getFinanceSummary } from "@/lib/db/finance";
import { FinanceDailyChart } from "@/components/admin/finance-daily-chart";
import {
  formatNumber,
  formatPrice,
  formatDateTime,
  formatDuration,
} from "@/lib/format";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: typeof ReceiptText;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "positive" | "negative" | "warning";
}) {
  return (
    <div className="card-surface p-4 sm:p-5">
      <div className="flex items-center gap-3 sm:gap-4">
        <div
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg sm:size-11",
            tone === "warning"
              ? "bg-warning/10 text-warning"
              : tone === "positive"
                ? "bg-success/10 text-success"
                : tone === "negative"
                  ? "bg-danger/10 text-danger"
                  : "bg-surface text-brand-ink"
          )}
        >
          <Icon className="size-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted">{label}</p>
          <p
            className={cn(
              "mt-1 truncate text-lg font-bold tabular-nums sm:text-xl",
              tone === "positive"
                ? "text-success"
                : tone === "negative"
                  ? "text-danger"
                  : "text-ink"
            )}
          >
            {value}
          </p>
        </div>
      </div>
      {hint ? (
        <p className="mt-2 text-[11px] leading-5 text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export default async function AdminDashboardPage() {
  const [stats, visitStats, finance] = await Promise.all([
    getDashboardStats(),
    getVisitStats(),
    getFinanceSummary(30),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">لوحة التحكم</h1>
          <p className="mt-1 text-sm text-muted">نظرة عامة على أداء متجرك</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/analytics"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink/80 transition-colors hover:border-brand-line hover:text-brand-ink"
          >
            <Activity className="size-4" aria-hidden />
            التحليلات
          </Link>
          <Link
            href="/admin/ads"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-ink transition-colors hover:bg-brand-strong"
          >
            <Megaphone className="size-4" aria-hidden />
            مصاريف الإعلانات
          </Link>
        </div>
      </header>

      {finance ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">أداء آخر 30 يوم</h2>
              <p className="mt-0.5 text-xs text-muted">
                الإيراد والتكلفة والشحن والإعلانات — الطلبات الملغية مستبعدة
              </p>
            </div>
            <Link
              href="/admin/analytics?days=30"
              className="text-xs font-bold text-brand-ink hover:underline"
            >
              تقرير الأرباح الكامل ←
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard
              icon={Banknote}
              label="إيراد المنتجات"
              value={formatPrice(finance.productRevenue)}
              hint={`${formatNumber(finance.ordersCount)} طلب`}
            />
            <StatCard
              icon={TrendingUp}
              label="الربح قبل الإعلانات"
              value={formatPrice(finance.grossProfit)}
              hint={`تكلفة ${formatPrice(finance.cogs)}`}
              tone={
                finance.grossProfit > 0
                  ? "positive"
                  : finance.grossProfit < 0
                    ? "negative"
                    : "default"
              }
            />
            <StatCard
              icon={Megaphone}
              label="مصاريف الإعلانات"
              value={formatPrice(finance.adSpend)}
              hint={`${formatNumber(finance.adSpendEntries.length)} عملية صرف`}
              tone="warning"
            />
            <StatCard
              icon={Wallet}
              label="الربح بعد الإعلانات"
              value={formatPrice(finance.netProfit)}
              hint={`هامش صافي ${formatNumber(finance.profitMargin)}%`}
              tone={
                finance.netProfit > 0
                  ? "positive"
                  : finance.netProfit < 0
                    ? "negative"
                    : "default"
              }
            />
            <StatCard
              icon={Target}
              label="ROAS"
              value={finance.roas > 0 ? `${formatNumber(finance.roas)}x` : "—"}
              hint="الإيراد ÷ الإعلانات"
              tone={finance.roas >= 1 ? "positive" : "default"}
            />
            <StatCard
              icon={ReceiptText}
              label="متوسط إيراد الطلب"
              value={formatPrice(finance.aov)}
              hint={`ملغي: ${formatNumber(finance.cancelledOrders)} طلب`}
            />
          </div>
        </section>
      ) : (
        <div className="card-surface p-5 text-sm">
          <p className="font-bold">بيانات الأرباح والإعلانات غير جاهزة</p>
          <p className="mt-1 leading-7 text-muted">
            شغّل migration{" "}
            <code
              dir="ltr"
              className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs"
            >
              20261230120000_bitora_admin_finance_ad_spend.sql
            </code>{" "}
            على قاعدة البيانات ثم أعد تحميل الصفحة.
          </p>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {finance ? (
          <div className="card-surface min-w-0 p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">الأرباح والإعلانات يوميًا</h2>
                <p className="mt-0.5 text-xs text-muted">
                  آخر {formatNumber(finance.days)} يوم — الإعلانات تُخصم من ربح
                  نفس اليوم
                </p>
              </div>
            </div>
            <FinanceDailyChart daily={finance.daily} compact />
          </div>
        ) : null}

        {/* Recent orders */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <h2 className="font-bold">أحدث الطلبات</h2>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-ink hover:opacity-75"
            >
              عرض الكل
              <ArrowLeft className="size-3.5" aria-hidden />
            </Link>
          </div>

          {stats.recentOrders.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted sm:px-6">
              لا توجد طلبات بعد — ستظهر هنا فور وصول أول طلب.
            </p>
          ) : (
            <ul className="divide-y divide-line/70">
              {stats.recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface/60 sm:px-6"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-brand-ink">
                        {order.order_number}
                      </p>
                      <p className="mt-1 truncate text-sm font-medium text-ink">
                        {order.customer_name}
                      </p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="text-sm font-bold tabular-nums text-ink">
                        {formatPrice(order.total)}
                      </p>
                      <div className="mt-1.5">
                        <OrderStatusBadge status={order.status} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold">ملخص الطلبات والزوار</h2>
          <p className="mt-0.5 text-xs text-muted">
            كل الفترات — الطلبات، المبيعات، والتكلفة
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            icon={ReceiptText}
            label="إجمالي الطلبات"
            value={formatNumber(stats.totalOrders)}
          />
          <StatCard
            icon={Timer}
            label="الطلبات الجديدة"
            value={formatNumber(stats.pendingOrders)}
          />
          <StatCard
            icon={Package}
            label="قيد التجهيز"
            value={formatNumber(stats.preparingOrders)}
          />
          <StatCard
            icon={Truck}
            label="الطلبات المشحونة"
            value={formatNumber(stats.shippedOrders)}
          />
          <StatCard
            icon={CheckCircle2}
            label="الطلبات المكتملة"
            value={formatNumber(stats.deliveredOrders)}
          />
          <StatCard
            icon={Banknote}
            label="إجمالي المبيعات"
            value={formatPrice(stats.totalSales)}
          />
          <StatCard
            icon={Banknote}
            label="تكلفة المنتجات"
            value={formatPrice(stats.totalCost)}
          />
          <StatCard
            icon={TrendingUp}
            label="صافي الأرباح (قبل الإعلانات)"
            value={formatPrice(stats.totalProfit)}
            tone={
              stats.totalProfit > 0
                ? "positive"
                : stats.totalProfit < 0
                  ? "negative"
                  : "default"
            }
          />
          <StatCard
            icon={Users}
            label="عدد زوار الموقع"
            value={visitStats ? formatNumber(visitStats.uniqueVisitors) : "—"}
          />
          <StatCard
            icon={Hourglass}
            label="متوسط مدة الزيارة"
            value={
              visitStats ? formatDuration(visitStats.avgDurationSeconds) : "—"
            }
          />
        </div>
      </section>

      {stats.recentOrders.length > 0 ? (
        <p className="text-xs text-muted">
          آخر تحديث: {formatDateTime(new Date().toISOString())}
        </p>
      ) : null}
    </div>
  );
}
