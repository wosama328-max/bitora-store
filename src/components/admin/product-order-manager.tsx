"use client";

import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
} from "lucide-react";
import { moveProductInCategoryAction } from "@/actions/admin/products";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ProductOrderItem = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  price: number;
  isActive: boolean;
};

export type ProductOrderCategory = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  products: ProductOrderItem[];
};

export function ProductOrderManager({
  categories,
}: {
  categories: ProductOrderCategory[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localCategories, setLocalCategories] = useState(categories);
  const [activeCategoryId, setActiveCategoryId] = useState(() => {
    const withProducts = categories.find((c) => c.products.length > 0);
    return (withProducts ?? categories[0])?.id ?? "";
  });

  // Adopt fresh server data after router.refresh().
  useEffect(() => {
    setLocalCategories(categories);
  }, [categories]);

  const activeCategory =
    localCategories.find((c) => c.id === activeCategoryId) ??
    localCategories[0] ??
    null;
  const busy = busyId !== null || isPending;

  async function move(
    productId: string,
    direction: "up" | "down",
    key: string
  ) {
    if (busy || !activeCategory) return;
    setBusyId(key);

    const categoryId = activeCategory.id;
    const list = activeCategory.products;
    const currentIndex = list.findIndex((p) => p.id === productId);
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    const previousCategories = localCategories;

    if (
      currentIndex >= 0 &&
      targetIndex >= 0 &&
      targetIndex < list.length
    ) {
      // Optimistic swap — the row moves instantly, before the server replies.
      setLocalCategories((prev) =>
        prev.map((category) => {
          if (category.id !== categoryId) return category;
          const next = category.products.slice();
          const current = next[currentIndex]!;
          next[currentIndex] = next[targetIndex]!;
          next[targetIndex] = current;
          return { ...category, products: next };
        })
      );
    }

    const result = await moveProductInCategoryAction(productId, direction);
    setBusyId(null);
    if (result.ok) {
      startTransition(() => router.refresh());
    } else {
      // Roll back the optimistic swap if the server rejected it.
      setLocalCategories(previousCategories);
      if (result.error) {
        toast({ variant: "error", title: result.error });
      }
    }
  }

  return (
    <div className="space-y-5">
      {/* Category tabs */}
      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="اختيار التصنيف"
      >
        {localCategories.map((category) => {
          const active = activeCategory?.id === category.id;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategoryId(category.id)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors",
                active
                  ? "border-brand-ink bg-brand-soft text-brand-ink"
                  : "border-line bg-white text-ink/70 hover:border-brand-line hover:text-brand-ink"
              )}
            >
              <span>{category.name}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                  active
                    ? "bg-white/70 text-brand-ink"
                    : "bg-surface text-muted"
                )}
              >
                {formatNumber(category.products.length)}
              </span>
              {!category.isActive ? (
                <span
                  className="size-1.5 rounded-full bg-muted"
                  title="تصنيف مخفي عن المتجر"
                  aria-label="تصنيف مخفي عن المتجر"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {activeCategory ? (
        <div className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/60 px-4 py-3 sm:px-5">
            <div>
              <p className="font-bold text-ink">{activeCategory.name}</p>
              <p className="mt-0.5 text-xs text-muted">
                {formatNumber(activeCategory.products.length)} منتجًا — الترتيب
                من الأعلى للأسفل هو ترتيب الظهور في صفحة المنتجات
              </p>
            </div>
            <a
              href={`/products?category=${encodeURIComponent(activeCategory.slug)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-bold text-ink/70 transition-colors hover:border-brand-line hover:text-brand-ink"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              معاينة في المتجر
            </a>
          </div>

          {activeCategory.products.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted">
              لا توجد منتجات في هذا التصنيف بعد.
            </p>
          ) : (
            <ul className="divide-y divide-line/70">
              {activeCategory.products.map((product, index) => {
                const lastIndex = activeCategory.products.length - 1;
                return (
                  <li
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-surface text-xs font-bold text-muted">
                        {index + 1}
                      </span>
                      <div className="relative aspect-[4/5] w-10 shrink-0 overflow-hidden rounded-md border border-line bg-surface">
                        {product.imageUrl ? (
                          <Image
                            src={product.imageUrl}
                            alt={product.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <Image
                            src="/bitora-mark-v2.png"
                            alt={product.name}
                            width={32}
                            height={32}
                            className="absolute inset-0 m-auto rounded object-contain opacity-80"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold text-ink">
                          <span className="truncate">{product.name}</span>
                          {!product.isActive ? (
                            <Badge variant="neutral">
                              <EyeOff className="size-3" aria-hidden />
                              مخفي
                            </Badge>
                          ) : null}
                        </p>
                        <p
                          className="mt-0.5 truncate font-mono text-[11px] text-muted"
                          dir="ltr"
                        >
                          /{product.slug}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-brand-ink">
                          {formatPrice(product.price)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        title="تحريك للأعلى داخل التصنيف"
                        aria-label={`تحريك ${product.name} للأعلى`}
                        disabled={busy || index === 0}
                        onClick={() =>
                          void move(product.id, "up", `${product.id}:up`)
                        }
                        className="grid size-9 cursor-pointer place-items-center rounded-lg border border-line bg-white text-muted transition-colors hover:border-brand-line hover:text-brand-ink disabled:cursor-default disabled:opacity-30"
                      >
                        <ChevronUp className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        title="تحريك للأسفل داخل التصنيف"
                        aria-label={`تحريك ${product.name} للأسفل`}
                        disabled={busy || index === lastIndex}
                        onClick={() =>
                          void move(product.id, "down", `${product.id}:down`)
                        }
                        className="grid size-9 cursor-pointer place-items-center rounded-lg border border-line bg-white text-muted transition-colors hover:border-brand-line hover:text-brand-ink disabled:cursor-default disabled:opacity-30"
                      >
                        <ChevronDown className="size-4" aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
