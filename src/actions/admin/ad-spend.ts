"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AD_SPEND_PLATFORMS } from "@/lib/ad-spend";
import type { ActionResult } from "@/lib/checkout-types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, authorized: Boolean(user) };
}

function revalidateFinance() {
  revalidatePath("/admin");
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/ads");
}

export type AdSpendFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
};

const adSpendSchema = z.object({
  spentOn: z
    .string()
    .trim()
    .regex(DATE_REGEX, "اختر تاريخ صحيح")
    .refine((value) => {
      const date = new Date(`${value}T12:00:00Z`);
      return !Number.isNaN(date.getTime());
    }, "اختر تاريخ صحيح"),
  platform: z.enum(AD_SPEND_PLATFORMS, {
    invalid_type_error: "اختر منصة الإعلان",
  }),
  campaign: z
    .string()
    .trim()
    .max(150, "اسم الحملة طويل جدًا (150 حرف كحد أقصى)"),
  amount: z.coerce
    .number({ invalid_type_error: "أدخل مبلغ الإعلان" })
    .positive("المبلغ لازم يكون أكبر من صفر")
    .max(100_000_000, "المبلغ كبير جدًا"),
  note: z.string().trim().max(500, "الملاحظة طويلة جدًا (500 حرف كحد أقصى)"),
});

export async function saveAdSpendAction(
  _prev: AdSpendFormState,
  formData: FormData
): Promise<AdSpendFormState> {
  const { supabase, authorized } = await requireAdmin();
  if (!authorized) {
    return { status: "error", message: "غير مصرح لك بهذا الإجراء" };
  }

  const parsed = adSpendSchema.safeParse({
    spentOn: String(formData.get("spentOn") ?? ""),
    platform: String(formData.get("platform") ?? "meta"),
    campaign: String(formData.get("campaign") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    note: String(formData.get("note") ?? ""),
  });

  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    const fieldErrors: Record<string, string> = {};
    for (const [key, messages] of Object.entries(flat)) {
      const first = messages?.[0];
      if (first) fieldErrors[key] = first;
    }
    return {
      status: "error",
      message: "يرجى مراجعة الحقول",
      fieldErrors,
    };
  }

  const d = parsed.data;
  const { error } = await supabase.from("ad_spend_entries").insert({
    spent_on: d.spentOn,
    platform: d.platform,
    campaign: d.campaign.length > 0 ? d.campaign : null,
    amount: d.amount,
    note: d.note.length > 0 ? d.note : null,
  });

  if (error) {
    const raw = `${error.code ?? ""} ${error.message ?? ""}`;
    console.error("[ad-spend] insert failed:", error.message);
    if (/42P01|PGRST205|does not exist|Could not find the table|schema cache/i.test(raw)) {
      return {
        status: "error",
        message:
          "جدول مصاريف الإعلانات غير موجود — شغّل ملف SQL الجديد (25_admin_finance_ad_spend.sql) ثم أعد المحاولة",
      };
    }
    if (/42501|row-level security|permission denied/i.test(raw)) {
      return {
        status: "error",
        message: "صلاحيات جدول مصاريف الإعلانات ناقصة — أعد تشغيل ملف SQL الجديد",
      };
    }
    return { status: "error", message: "تعذر حفظ مصاريف الإعلان — حاول مرة أخرى" };
  }

  revalidateFinance();
  return { status: "success", message: "تم حفظ مصاريف الإعلان" };
}

export async function deleteAdSpendAction(id: string): Promise<ActionResult> {
  const { supabase, authorized } = await requireAdmin();
  if (!authorized) return { ok: false, error: "غير مصرح لك بهذا الإجراء" };
  if (!UUID_REGEX.test(id)) return { ok: false, error: "معرّف غير صحيح" };

  const { error } = await supabase
    .from("ad_spend_entries")
    .delete()
    .eq("id", id);
  if (error) {
    console.error("[ad-spend] delete failed:", error.message);
    return { ok: false, error: "تعذر حذف مصاريف الإعلان" };
  }

  revalidateFinance();
  return { ok: true };
}
