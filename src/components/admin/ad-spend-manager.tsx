"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  deleteAdSpendAction,
  saveAdSpendAction,
  type AdSpendFormState,
} from "@/actions/admin/ad-spend";
import {
  AD_SPEND_PLATFORM_OPTIONS,
  AD_SPEND_PLATFORM_SHORT_LABELS,
  type AdSpendPlatform,
} from "@/lib/ad-spend";
import type { AdSpendEntry } from "@/lib/db/finance";
import {
  STORE_TIMEZONE,
  formatPrice,
  parseDateOnly,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const INITIAL: AdSpendFormState = { status: "idle" };

const PLATFORM_BADGE: Record<
  AdSpendPlatform,
  "info" | "violet" | "warning" | "cyan" | "neutral"
> = {
  meta: "info",
  tiktok: "violet",
  google: "warning",
  snapchat: "cyan",
  other: "neutral",
};

function formatEntryDay(day: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      numberingSystem: "latn",
      calendar: "gregory",
      timeZone: STORE_TIMEZONE,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(parseDateOnly(day));
  } catch {
    return day;
  }
}

export function AdSpendManager({
  entries,
  defaultDate,
  compact = false,
}: {
  entries: AdSpendEntry[];
  defaultDate: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    saveAdSpendAction,
    INITIAL
  );
  const [deleting, setDeleting] = useState<AdSpendEntry | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (state.status === "success") {
      toast({
        variant: "success",
        title: state.message ?? "تم حفظ مصاريف الإعلان",
      });
      formRef.current?.reset();
      router.refresh();
    } else if (state.status === "error" && state.message) {
      toast({ variant: "error", title: state.message });
    }
    // Only react to a new action result object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    const result = await deleteAdSpendAction(deleting.id);
    setDeleteLoading(false);
    if (result.ok) {
      toast({ variant: "success", title: "تم حذف مصاريف الإعلان" });
      setDeleting(null);
      router.refresh();
    } else {
      toast({ variant: "error", title: result.error });
    }
  }

  return (
    <div className="space-y-4">
      <form
        ref={formRef}
        action={formAction}
        className="rounded-xl border border-line bg-surface/50 p-4"
        noValidate
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand-ink">
            <Megaphone className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">إضافة مصاريف إعلان</p>
            <p className="text-[11px] text-muted">
              تُخصم من الأرباح في نفس اليوم — أضف مصاريف كل حملة أو المنصة يوميًا.
            </p>
          </div>
        </div>

        {state.status === "error" && state.message ? (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {state.message}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="التاريخ"
            name="spentOn"
            type="date"
            defaultValue={defaultDate}
            dir="ltr"
            className="text-left"
            required
            error={state.fieldErrors?.spentOn}
          />
          <Select
            label="المنصة"
            name="platform"
            defaultValue="meta"
            options={AD_SPEND_PLATFORM_OPTIONS}
            error={state.fieldErrors?.platform}
          />
          <Input
            label="المبلغ (ج.م)"
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            dir="ltr"
            className="text-left"
            placeholder="500"
            required
            error={state.fieldErrors?.amount}
          />
          <Input
            label="اسم الحملة (اختياري)"
            name="campaign"
            placeholder="مثال: Ramadan_Retargeting"
            error={state.fieldErrors?.campaign}
          />
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input
              label="ملاحظة (اختياري)"
              name="note"
              placeholder="تفاصيل إضافية عن الصرف"
              error={state.fieldErrors?.note}
            />
          </div>
          <Button
            type="submit"
            loading={isPending}
            className="h-11 sm:w-44"
          >
            إضافة المصاريف
          </Button>
        </div>
      </form>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-white px-5 py-8 text-center">
          <p className="text-sm font-bold text-ink">لا توجد مصاريف مسجلة</p>
          <p className="mt-1 text-xs leading-6 text-muted">
            أضف أول مصاريف إعلانية فوق، وسيظهر الربح بعد الإعلانات و ROAS هنا وفي
            لوحة التحليلات.
          </p>
        </div>
      ) : (
        <div
          className={cn(
            "overflow-hidden rounded-xl border border-line bg-white",
            compact && "max-h-96 overflow-y-auto"
          )}
        >
          <ul className="divide-y divide-line/70">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold tabular-nums text-ink">
                      {formatEntryDay(entry.spentOn)}
                    </span>
                    <Badge variant={PLATFORM_BADGE[entry.platform]}>
                      {AD_SPEND_PLATFORM_SHORT_LABELS[entry.platform]}
                    </Badge>
                    {entry.campaign ? (
                      <span
                        dir="ltr"
                        className="max-w-[220px] truncate rounded-md bg-surface px-2 py-0.5 font-mono text-[11px] text-ink/75"
                        title={entry.campaign}
                      >
                        {entry.campaign}
                      </span>
                    ) : null}
                  </div>
                  {entry.note ? (
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted">
                      {entry.note}
                    </p>
                  ) : null}
                </div>

                <span className="shrink-0 text-sm font-bold tabular-nums text-ink">
                  {formatPrice(entry.amount)}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-danger hover:bg-danger/5 hover:text-danger"
                  onClick={() => setDeleting(entry)}
                  aria-label={`حذف مصاريف ${formatEntryDay(entry.spentOn)}`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        loading={deleteLoading}
        title="حذف مصاريف الإعلان؟"
        description={
          deleting
            ? `${formatEntryDay(deleting.spentOn)} — ${formatPrice(deleting.amount)} (${AD_SPEND_PLATFORM_SHORT_LABELS[deleting.platform]})`
            : ""
        }
        confirmLabel="حذف نهائي"
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
