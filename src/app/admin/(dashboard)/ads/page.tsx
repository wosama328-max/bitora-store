import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Banknote,
  Megaphone,
  Percent,
  ReceiptText,
  Target,
} from "lucide-react";
import { getFinanceSummary } from "@/lib/db/finance";
import { AdSpendManager } from "@/components/admin/ad-spend-manager";
import { FinanceDailyChart } from "@/components/admin/finance-daily-chart";
import {
  AD_SPEND_PLATFORM_SHORT_LABELS,
  type AdSpendPlatform,
} from "@/lib/ad-spend";
import {
  formatNumber,
  formatPrice,
  getStoreTodayDateString,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const DAY_OPTIONS = [7, 14, 30, 90] as const;

function SummaryCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "positive" | "negative" | "warning";
}) {
  return (
    <div className="card-surface p-4">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg",
            tone === "warning"
              ? "bg-warning/10 text-warning"
              : tone === "positive"
                ? "bg-success/10 text-success"
                : tone === "negative"
                  ? "bg-danger/10 text-danger"
                  : "bg-surface text-brand-ink"
          )}
        >
          <Icon className="size-4.5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted">{label}</p>
          <p
            className={cn(
              "mt-0.5 truncate text-lg font-bold tabular-nums sm:text-xl",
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

export default async function AdminAdsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const sp = await searchParams;
  const requestedDays = Number(sp.days);
  const days = (DAY_OPTIONS as readonly number[]).includes(requestedDays)
    ? requestedDays
    : 30;

  const finance = await getFinanceSummary(days);
  const today = getStoreTodayDateString();

  const daysTabs = (
    <nav className="flex flex-wrap gap-1.5" aria-label="فترة الإعلانات">
      {DAY_OPTIONS.map((option) => (
        <Link
          key={option}
          href={`/admin/ads?days=${option}`}
          scroll={false}
          className={cn(
            "rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors",
            option === days
              ? "border-brand-ink bg-brand-soft text-brand-ink"
              : "border-line bg-white text-ink/70 hover:border-brand-line hover:text-brand-ink"
          )}
          aria-current={option === days ? "page" : undefined}
        >
          آخر {formatNumber(option)} يوم
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">الإعلانات والمصاريف</h1>
          <p className="mt-1 text-sm text-muted">
            سجّل مصاريف الإعلانات اليومية علشان تعرف صافي ربحك بعد الإعلانات و ROAS
            بدقة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {daysTabs}
          <Link
            href={`/admin/analytics?days=${days}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 text-xs font-semibold text-ink/80 transition-colors hover:border-brand-line hover:text-brand-ink"
          >
            <Activity className="size-4" aria-hidden />
            التحليلات
          </Link>
        </div>
      </header>

      {!finance ? (
        <div className="card-surface flex items-start gap-3 p-5 text-sm">
          <AlertTriangle
            className="mt-0.5 size-5 shrink-0 text-warning"
            aria-hidden
          />
          <div>
            <p className="font-bold">بيانات الإعلانات والأرباح غير جاهزة</p>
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
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            <SummaryCard
              icon={Megaphone}
              label="مصاريف الإعلانات"
              value={formatPrice(finance.adSpend)}
              hint={`${formatNumber(finance.adSpendEntries.length)} عملية صرف خلال ${formatNumber(finance.days)} يوم`}
              tone="warning"
            />
            <SummaryCard
              icon={Banknote}
              label="الربح بعد الإعلانات"
              value={formatPrice(finance.netProfit)}
              hint={`الربح قبل الإعلانات: ${formatPrice(finance.grossProfit)}`}
              tone={
                finance.netProfit > 0
                  ? "positive"
                  : finance.netProfit < 0
                    ? "negative"
                    : "default"
              }
            />
            <SummaryCard
              icon={Target}
              label="ROAS"
              value={finance.roas > 0 ? `${formatNumber(finance.roas)}x` : "—"}
              hint="إيراد المنتجات ÷ مصاريف الإعلانات"
              tone={finance.roas >= 1 ? "positive" : "default"}
            />
            <SummaryCard
              icon={ReceiptText}
              label="إيراد المنتجات"
              value={formatPrice(finance.productRevenue)}
              hint={`${formatNumber(finance.ordersCount)} طلب غير ملغي · هامش ${formatNumber(finance.profitMargin)}%`}
            />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
            <section className="card-surface min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-bold">الأرباح والإعلانات يوميًا</h2>
                <p className="mt-1 text-xs leading-6 text-muted">
                  الفترة: {finance.rangeStart} → {finance.rangeEnd} — الإعلانات
                  تُخصم من ربح نفس اليوم
                </p>
              </div>
              <FinanceDailyChart daily={finance.daily} />
            </section>

            <section className="card-surface min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-bold">مصاريف الإعلانات حسب المنصة</h2>
                <p className="mt-1 text-xs leading-6 text-muted">
                  إجمالي الصرف خلال الفترة المحددة
                </p>
              </div>
              {finance.adSpendByPlatform.length === 0 ? (
                <p className="text-xs leading-6 text-muted">
                  لا توجد مصاريف مسجلة بعد — أضف أول مصروف من النموذج تحت.
                </p>
              ) : (
                <ul className="space-y-3">
                  {finance.adSpendByPlatform.map((row) => {
                    const max = Math.max(
                      ...finance.adSpendByPlatform.map((item) => item.amount),
                      1
                    );
                    return (
                      <li key={row.platform}>
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-semibold text-ink">
                            {
                              AD_SPEND_PLATFORM_SHORT_LABELS[
                                row.platform as AdSpendPlatform
                              ]
                            }
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {formatPrice(row.amount)} ·{" "}
                            {formatNumber(row.count)} عملية
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface">
                          <div
                            className="h-full rounded-full bg-warning"
                            style={{
                              width: `${Math.max(4, (row.amount / max) * 100)}%`,
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {finance.adSpendByCampaign.length > 0 ? (
                <div className="mt-5 border-t border-line pt-4">
                  <h3 className="mb-2 text-xs font-bold text-ink">
                    حسب الحملة
                  </h3>
                  <ul className="space-y-2">
                    {finance.adSpendByCampaign.slice(0, 8).map((row) => (
                      <li
                        key={row.campaign}
                        className="flex items-center justify-between gap-3 text-[11px]"
                      >
                        <span
                          dir="ltr"
                          className="min-w-0 truncate font-mono text-ink/80"
                          title={row.campaign}
                        >
                          {row.campaign}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-ink">
                          {formatPrice(row.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="mt-5 space-y-2 border-t border-line pt-4 text-[11px] leading-6 text-muted">
                <p className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <Percent className="size-3.5" aria-hidden />
                    الربح قبل الإعلانات
                  </span>
                  <b className="tabular-nums text-ink">
                    {formatPrice(finance.grossProfit)}
                  </b>
                </p>
                <p className="flex items-center justify-between gap-3">
                  <span>تكلفة المنتجات</span>
                  <b className="tabular-nums text-ink">
                    {formatPrice(finance.cogs)}
                  </b>
                </p>
                <p className="flex items-center justify-between gap-3">
                  <span>شحن مدعوم</span>
                  <b className="tabular-nums text-ink">
                    {formatPrice(finance.shippingLoss)}
                  </b>
                </p>
                <p className="flex items-center justify-between gap-3">
                  <span>متوسط إيراد الطلب</span>
                  <b className="tabular-nums text-ink">
                    {formatPrice(finance.aov)}
                  </b>
                </p>
              </div>
            </section>
          </div>

          <section className="card-surface min-w-0 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-bold">سجل مصاريف الإعلانات</h2>
                <p className="mt-1 text-xs leading-6 text-muted">
                  كل عملية صرف تُحفظ بتاريخها ومنصتها، وتُحسب تلقائيًا في الأرباح
                </p>
              </div>
              {finance.adSpend > 0 ? (
                <span className="rounded-full bg-warning/10 px-3 py-1 text-xs font-bold tabular-nums text-warning">
                  الإجمالي: {formatPrice(finance.adSpend)}
                </span>
              ) : null}
            </div>
            <AdSpendManager
              entries={finance.adSpendEntries}
              defaultDate={today}
            />
          </section>
        </>
      )}
    </div>
  );
}
