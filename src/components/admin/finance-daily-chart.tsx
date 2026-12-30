import type { FinanceDailyPoint } from "@/lib/db/finance";
import {
  STORE_TIMEZONE,
  formatNumber,
  formatPrice,
  parseDateOnly,
} from "@/lib/format";

function dayLabel(day: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      numberingSystem: "latn",
      calendar: "gregory",
      timeZone: STORE_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
    }).format(parseDateOnly(day));
  } catch {
    return day;
  }
}

function shortDayLabel(day: string): string {
  const label = dayLabel(day);
  return label.split("/")[0] ?? label;
}

/**
 * Daily financial chart: product revenue, ad spend and net profit after ads.
 * Handles negative net profit by drawing loss bars below the zero line.
 */
export function FinanceDailyChart({
  daily,
  compact = false,
}: {
  daily: FinanceDailyPoint[];
  compact?: boolean;
}) {
  if (daily.length === 0) {
    return (
      <p className="text-xs leading-6 text-muted">
        لا توجد بيانات مالية لهذه الفترة بعد.
      </p>
    );
  }

  const values = daily.flatMap((point) => [
    point.productRevenue,
    point.adSpend,
    point.netProfit,
  ]);
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const span = Math.max(1, max - min);
  const zeroPct = ((0 - min) / span) * 100;
  const hasActivity = daily.some(
    (point) =>
      point.productRevenue > 0 || point.adSpend > 0 || point.orders > 0
  );
  const chartHeight = compact ? "h-28" : "h-40";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-brand-ink/80" aria-hidden />
          إيراد المنتجات
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-warning" aria-hidden />
          مصاريف الإعلانات
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-success" aria-hidden />
          الربح بعد الإعلانات
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-danger" aria-hidden />
          خسارة
        </span>
      </div>

      <div className="overflow-x-auto pb-1" dir="ltr">
        <div
          className="flex items-stretch gap-1.5"
          style={{ minWidth: `${Math.max(100, daily.length * (compact ? 26 : 32))}px` }}
        >
          {daily.map((point) => {
            const revenuePct = (Math.max(0, point.productRevenue) / span) * 100;
            const spendPct = (Math.max(0, point.adSpend) / span) * 100;
            const profit = point.netProfit;
            const profitPct = (Math.abs(profit) / span) * 100;
            const profitBottom =
              profit >= 0
                ? zeroPct
                : ((profit - min) / span) * 100;

            return (
              <div
                key={point.day}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${dayLabel(point.day)} — إيراد: ${formatPrice(point.productRevenue)} · إعلانات: ${formatPrice(point.adSpend)} · صافي الربح: ${formatPrice(point.netProfit)} · طلبات: ${formatNumber(point.orders)}`}
              >
                <div className={`relative w-full ${chartHeight}`}>
                  <div
                    className="absolute inset-x-0 border-t border-dashed border-line"
                    style={{ bottom: `${zeroPct}%` }}
                    aria-hidden
                  />
                  {revenuePct > 0 ? (
                    <div
                      className="absolute rounded-t-sm bg-brand-ink/75"
                      style={{
                        left: "5%",
                        width: "26%",
                        bottom: `${zeroPct}%`,
                        height: `${Math.max(1.5, revenuePct)}%`,
                      }}
                      aria-hidden
                    />
                  ) : null}
                  {spendPct > 0 ? (
                    <div
                      className="absolute rounded-t-sm bg-warning/85"
                      style={{
                        left: "37%",
                        width: "26%",
                        bottom: `${zeroPct}%`,
                        height: `${Math.max(1.5, spendPct)}%`,
                      }}
                      aria-hidden
                    />
                  ) : null}
                  {profitPct > 0 ? (
                    <div
                      className={`absolute ${
                        profit >= 0
                          ? "rounded-t-sm bg-success"
                          : "rounded-b-sm bg-danger/80"
                      }`}
                      style={{
                        left: "69%",
                        width: "26%",
                        bottom: `${profitBottom}%`,
                        height: `${Math.max(1.5, profitPct)}%`,
                      }}
                      aria-hidden
                    />
                  ) : null}
                </div>
                <span className="text-[10px] leading-4 tabular-nums text-muted">
                  {daily.length > 14
                    ? shortDayLabel(point.day)
                    : dayLabel(point.day)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {!hasActivity ? (
        <p className="text-xs text-muted">
          لا توجد طلبات أو مصاريف إعلانية مسجلة في هذه الفترة بعد.
        </p>
      ) : null}
    </div>
  );
}
