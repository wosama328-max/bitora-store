"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Moon,
  Plus,
  ShoppingCart,
  Star,
  Zap,
} from "lucide-react";
import { ProductGrid } from "@/components/products/product-card";
import { RamadanProductGallery } from "@/components/products/ramadan-product-gallery";
import { useToast } from "@/components/ui/toast";
import { cartStore } from "@/lib/cart/store";
import { trackAnalyticsEvent } from "@/lib/analytics/client";
import { FAQ_ITEMS } from "@/lib/faq";
import { MAX_QTY_PER_LINE } from "@/lib/constants";
import { productOfferPrice, roundMoney } from "@/lib/offers";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductSummary } from "@/lib/db/types";

export type RamadanLandingReview = {
  id: string;
  name: string;
  rating: number;
  comment: string;
  productId: string;
  productName: string;
};

type RamadanLandingProps = {
  /** Ramadan-category products, already ordered for the campaign. */
  products: ProductSummary[];
  /** Approved reviews for the campaign products. */
  reviews: RamadanLandingReview[];
  /** All image URLs of the main (first) product, for the gallery. */
  heroImages: string[];
};

const DISPLAY_REVIEW_COUNT = 150;

function quantityLabel(quantity: number): string {
  if (quantity === 1) return "قطعة واحدة";
  if (quantity === 2) return "قطعتين";
  return `${formatNumber(quantity)} قطع`;
}

function Stars({ rating, className }: { rating: number; className?: string }) {
  const filled = Math.round(rating);
  return (
    <span
      className={cn("inline-flex items-center gap-0.5", className)}
      role="img"
      aria-label={`${rating} من 5 نجوم`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          aria-hidden
          className={cn(
            "size-3.5",
            index < filled
              ? "fill-amber-400 text-amber-400"
              : "text-gray-300"
          )}
        />
      ))}
    </span>
  );
}

export function RamadanLanding({
  products,
  reviews,
  heroImages,
}: RamadanLandingProps) {
  const router = useRouter();
  const { toast } = useToast();
  const hero = products[0]!;

  /* ---------------- analytics: view content ---------------- */
  const trackedView = useRef(false);
  useEffect(() => {
    if (trackedView.current) return;
    trackedView.current = true;
    trackAnalyticsEvent({
      eventType: "view_content",
      productId: hero.id,
      productSlug: hero.slug,
      value: hero.price,
      metadata: {
        productName: hero.name,
        slug: hero.slug,
        price: hero.price,
        contentId: hero.id,
        landing: "ramadan",
      },
    });
  }, [hero]);

  /* ---------------- offer box state ---------------- */
  const inStockSizes = useMemo(
    () => hero.sizes.filter((s) => s.stock > 0),
    [hero.sizes]
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(
    inStockSizes[0]?.size ?? null
  );
  const selected =
    hero.sizes.find((s) => s.size === selectedSize) ?? null;

  const quantityOptions = useMemo(() => {
    const quantities = Array.from(
      new Set([1, ...hero.quantityTiers.map((tier) => tier.quantity)])
    ).sort((a, b) => a - b);

    return quantities.map((quantity) => {
      const total = productOfferPrice(hero.price, quantity, hero.quantityTiers);
      const regular = roundMoney(hero.price * quantity);
      const savings = Math.max(0, roundMoney(regular - total));
      return {
        quantity,
        total,
        savings,
        label: quantityLabel(quantity),
        perPiece: roundMoney(total / quantity),
      };
    });
  }, [hero]);

  const [quantity, setQuantity] = useState(1);

  const maxQuantity = selected
    ? Math.min(selected.stock, MAX_QTY_PER_LINE)
    : MAX_QTY_PER_LINE;

  const selectedTotal = productOfferPrice(
    hero.price,
    quantity,
    hero.quantityTiers
  );

  function addToCart(goToCheckout: boolean) {
    if (!selected || selected.stock <= 0) {
      toast({
        variant: "error",
        title: "يرجى اختيار المقاس أولًا",
      });
      return;
    }
    const qty = Math.max(1, Math.min(quantity, maxQuantity));
    const lineTotal = productOfferPrice(hero.price, qty, hero.quantityTiers);

    cartStore.addItem({
      productId: hero.id,
      slug: hero.slug,
      name: hero.name,
      image: hero.imageUrl,
      size: selected.size,
      color: null,
      price: hero.price,
      quantity: qty,
      maxStock: selected.stock,
      freeShipping: hero.freeShipping,
      quantityTiers: hero.quantityTiers,
      bundleProductId: hero.bundleProductId,
      bundlePrice: hero.bundlePrice,
    });

    trackAnalyticsEvent({
      eventType: "add_to_cart",
      productId: hero.id,
      productSlug: hero.slug,
      value: lineTotal,
      metadata: {
        productName: hero.name,
        slug: hero.slug,
        price: hero.price,
        quantity: qty,
        size: selected.size,
        color: null,
        landing: "ramadan",
      },
    });

    if (goToCheckout) {
      router.push("/checkout");
      return;
    }

    toast({
      variant: "success",
      title: "تمت الإضافة إلى السلة",
      description: `${hero.name}${qty > 1 ? ` — ${quantityLabel(qty)}` : ""}`,
    });
  }

  /* ---------------- derived display data ---------------- */
  const galleryImages = useMemo(() => {
    const list = heroImages.filter((url) => url.length > 0);
    if (list.length > 0) return list;
    return hero.imageUrl ? [hero.imageUrl] : ["/bitora-mark-v2.png"];
  }, [heroImages, hero.imageUrl]);

  const ratingStats = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, review) => acc + review.rating, 0);
    return {
      average: Math.round((sum / reviews.length) * 10) / 10,
      count: reviews.length,
    };
  }, [reviews]);

  const heroReviews = useMemo(
    () => reviews.filter((review) => review.productId === hero.id),
    [reviews, hero.id]
  );
  const heroRating = useMemo(() => {
    if (heroReviews.length === 0) return null;
    const sum = heroReviews.reduce((acc, review) => acc + review.rating, 0);
    return {
      average: Math.round((sum / heroReviews.length) * 10) / 10,
      count: heroReviews.length,
    };
  }, [heroReviews]);

  const displayReviews = useMemo(
    () =>
      reviews
        .filter((review) => review.rating >= 4 && review.comment.trim())
        .slice(0, 6),
    [reviews]
  );

  const priceSaving = Math.max(0, roundMoney((hero.oldPrice ?? 0) - hero.price));
  const stockNote = !hero.inStock
    ? "نفدت الكمية حاليًا"
    : selected && selected.stock <= 3
      ? `كمية محدودة — تبقى ${formatNumber(selected.stock)} قطع فقط`
      : selected
        ? "متوفر وجاهز للشحن"
        : null;

  return (
    <div className="bg-white">
      {/* ============ FEATURED OFFER ============ */}
      <section id="ramadan-offer" className="scroll-mt-24 pt-4 pb-10 sm:pt-10 sm:pb-16">
        <div className="container-page">
          <div className="grid gap-6 sm:gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            {/* Image gallery — swipe through every product photo */}
            <RamadanProductGallery
              images={galleryImages}
              name={hero.name}
              badges={
                <>
                  {hero.hasDiscount ? (
                    <span className="rounded-md bg-brand px-2.5 py-1 text-xs font-extrabold text-ink shadow-sm">
                      خصم {hero.discountPercent}%
                    </span>
                  ) : null}
                  {hero.freeShipping ? (
                    <span className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-brand-ink shadow-sm">
                      شحن مجاني
                    </span>
                  ) : null}
                </>
              }
            />

            {/* Buy box */}
            <div className="min-w-0">
              <p className="section-kicker">عرض رمضان المميز</p>
              <h2 className="mt-2 text-2xl font-extrabold leading-snug sm:text-3xl">
                {hero.name}
              </h2>

              {heroRating ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted sm:text-sm">
                  <Stars rating={heroRating.average} />
                  <span className="font-bold text-ink">
                    {heroRating.average.toFixed(1)}
                  </span>
                  <span>من {formatNumber(DISPLAY_REVIEW_COUNT)} تعليق</span>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-2">
                <span className="text-3xl font-extrabold text-brand-ink sm:text-4xl">
                  {formatPrice(hero.price)}
                </span>
                {hero.oldPrice && hero.oldPrice > hero.price ? (
                  <>
                    <s className="text-base text-muted">
                      {formatPrice(hero.oldPrice)}
                    </s>
                    <span className="rounded-md bg-brand px-2 py-0.5 text-xs font-extrabold text-ink">
                      وفّر {formatPrice(priceSaving)}
                    </span>
                  </>
                ) : null}
              </div>

              {stockNote ? (
                <p
                  className={cn(
                    "mt-2 text-xs font-semibold",
                    !hero.inStock
                      ? "text-danger"
                      : selected && selected.stock <= 3
                        ? "text-warning"
                        : "text-success"
                  )}
                >
                  {stockNote}
                </p>
              ) : null}

              {/* Sizes (only when the product actually has options) */}
              {hero.sizes.length > 1 ? (
                <div className="mt-6">
                  <p className="mb-2.5 text-sm font-bold">
                    المقاس
                    <span className="ms-1 text-danger" aria-hidden>
                      *
                    </span>
                  </p>
                  <div
                    className="flex flex-wrap gap-2"
                    role="radiogroup"
                    aria-label="المقاسات المتاحة"
                  >
                    {hero.sizes.map((s) => {
                      const isSelected = s.size === selectedSize;
                      const disabled = s.stock <= 0;
                      return (
                        <button
                          key={s.size}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={disabled}
                          onClick={() => setSelectedSize(s.size)}
                          className={cn(
                            "min-w-12 rounded-lg border-2 px-3.5 py-2.5 text-sm font-bold transition-colors",
                            isSelected
                              ? "border-brand-ink bg-brand-soft text-brand-ink"
                              : "border-line text-ink/70 hover:border-brand-line",
                            disabled &&
                              "cursor-not-allowed border-line/60 text-muted/50 line-through"
                          )}
                        >
                          {s.size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Quantity offers */}
              {quantityOptions.length > 1 ? (
                <div className="mt-6">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold">
                      اختار الكمية واستفيد بالعرض
                    </p>
                    <p className="text-xs text-muted">
                      وفّر أكتر لما تطلب أكتر
                    </p>
                  </div>
                  <div
                    className="grid grid-cols-2 gap-3"
                    role="radiogroup"
                    aria-label="عروض الكمية"
                  >
                    {quantityOptions.map((option) => {
                      const isSelected = quantity === option.quantity;
                      const disabled = option.quantity > maxQuantity;
                      return (
                        <button
                          key={option.quantity}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={disabled}
                          onClick={() => setQuantity(option.quantity)}
                          className={cn(
                            "relative flex cursor-pointer flex-col rounded-xl border-2 p-3.5 text-start transition-colors",
                            isSelected
                              ? "border-brand-ink bg-brand-soft"
                              : "border-line bg-white hover:border-brand-line",
                            disabled &&
                              "cursor-not-allowed border-line/60 opacity-40 hover:border-line/60"
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "text-sm font-bold",
                                isSelected ? "text-brand-ink" : "text-ink"
                              )}
                            >
                              {option.label}
                            </span>
                            {option.savings > 0 ? (
                              <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-extrabold text-ink">
                                وفّر {formatPrice(option.savings)}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1.5 text-xl font-extrabold text-brand-ink">
                            {formatPrice(option.total)}
                          </span>
                          <span className="mt-0.5 text-[11px] text-muted">
                            {option.savings > 0
                              ? `${formatPrice(option.perPiece)} للقطعة`
                              : "سعر القطعة"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Live total when a multi-piece offer is selected */}
              {quantity > 1 ? (
                <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-brand-line bg-brand-soft/60 px-4 py-3">
                  <span className="text-sm font-medium text-ink/75">
                    إجمالي {quantityLabel(quantity)}
                  </span>
                  <span className="flex items-baseline gap-2">
                    {hero.price * quantity > selectedTotal ? (
                      <s className="text-xs text-muted">
                        {formatPrice(roundMoney(hero.price * quantity))}
                      </s>
                    ) : null}
                    <span className="text-lg font-extrabold text-brand-ink">
                      {formatPrice(selectedTotal)}
                    </span>
                  </span>
                </div>
              ) : null}

              {/* Actions */}
              <div className="mt-6 grid gap-3 sm:grid-cols-[1.45fr_1fr]">
                <button
                  type="button"
                  onClick={() => addToCart(true)}
                  disabled={!hero.inStock}
                  className="inline-flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand px-5 text-base font-extrabold text-ink shadow-lg shadow-brand/30 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Zap className="size-5" aria-hidden />
                  اطلب دلوقتي — الدفع عند الاستلام
                </button>
                <button
                  type="button"
                  onClick={() => addToCart(false)}
                  disabled={!hero.inStock}
                  className="inline-flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-line bg-white px-5 text-sm font-bold text-ink transition-colors hover:border-brand-line hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShoppingCart className="size-5" aria-hidden />
                  أضف للسلة
                </button>
              </div>

              <p className="mt-3 text-center text-xs leading-6 text-pretty text-muted sm:text-start">
                هنتواصل معاك لتأكيد الطلب قبل الشحن • توصيل لكل محافظات مصر
                خلال <span className="whitespace-nowrap">2–5 أيام عمل</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============ ALL RAMADAN PRODUCTS ============ */}
      {products.length > 0 ? (
        <section
          id="ramadan-products"
          className="scroll-mt-24 border-y border-line bg-surface/50 py-10 sm:py-16"
        >
          <div className="container-page">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7 sm:gap-4">
              <div>
                <p className="section-kicker">زينة رمضان كاملة</p>
                <h2 className="mt-1.5 text-2xl font-extrabold sm:text-3xl">
                  كل منتجات رمضان
                </h2>
              </div>
              <Link
                href="/products"
                prefetch={false}
                className="text-sm font-semibold text-brand-ink hover:underline"
              >
                تصفح كل المنتجات
              </Link>
            </div>
            <ProductGrid
              products={products}
              columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
            />
          </div>
        </section>
      ) : null}

      {/* ============ REAL CUSTOMER REVIEWS ============ */}
      {displayReviews.length > 0 ? (
        <section className="py-12 sm:py-16">
          <div className="container-page">
            <div className="mb-7">
              <p className="section-kicker">آراء العملاء</p>
              <h2 className="mt-1.5 text-2xl font-extrabold sm:text-3xl">
                عملاء جرّبوا منتجات رمضان
              </h2>
              {ratingStats ? (
                <p className="mt-2 text-sm text-muted">
                  متوسط التقييم{" "}
                  <span className="font-bold text-ink">
                    {ratingStats.average.toFixed(1)} من 5
                  </span>{" "}
                  من {formatNumber(DISPLAY_REVIEW_COUNT)} تعليق
                </p>
              ) : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {displayReviews.map((review) => (
                <figure
                  key={review.id}
                  className="flex h-full flex-col rounded-2xl border border-line bg-white p-5"
                >
                  <Stars rating={review.rating} />
                  <blockquote className="mt-3 flex-1 text-sm leading-7 text-ink/85">
                    “{review.comment}”
                  </blockquote>
                  <figcaption className="mt-4 border-t border-line pt-3 text-xs leading-5 text-muted">
                    <span className="font-bold text-ink">{review.name}</span>
                    {" · "}
                    {review.productName}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ============ FAQ ============ */}
      <section className="border-t border-line bg-surface/50 py-12 sm:py-16">
        <div className="container-page grid gap-8 lg:grid-cols-[0.8fr_1.3fr] lg:items-start">
          <div>
            <p className="section-kicker">أسئلة شائعة</p>
            <h2 className="mt-1.5 text-2xl font-extrabold sm:text-3xl">
              عندك سؤال قبل الطلب؟
            </h2>
            <p className="mt-3 text-sm leading-8 text-muted">
              كل اللي محتاج تعرفه عن الطلب والشحن والدفع والاستبدال — ولو عندك
              سؤال تاني كلمنا في أي وقت.
            </p>
            <Link
              href="/track"
              prefetch={false}
              className="mt-5 inline-flex h-11 items-center justify-center rounded-lg border border-line bg-white px-5 text-sm font-bold text-ink transition-colors hover:border-brand-line hover:text-brand-ink"
            >
              تتبع طلبك
            </Link>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.question}
                className="group rounded-xl border border-line bg-white transition-colors open:border-brand-line open:shadow-card"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-bold text-ink sm:text-base [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-surface text-brand-ink transition-transform duration-300 group-open:rotate-45 group-open:border-brand-line group-open:bg-brand-soft">
                    <Plus className="size-4" aria-hidden />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-8 text-muted">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FINAL CTA ============ */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#04251c] via-[#0a4634] to-[#031a14] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 start-1/3 size-72 rounded-full bg-[#f4d06f]/15 blur-3xl"
        />
        <div className="container-page relative py-12 text-center sm:py-14">
          <Moon className="mx-auto size-8 text-[#f4d06f]" aria-hidden />
          <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
            جاهز تستقبل رمضان ببيت منوّر؟
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-white/75">
            اطلب دلوقتي والدفع عند الاستلام — شحن لكل محافظات مصر خلال{" "}
            <span className="whitespace-nowrap">2–5 أيام عمل</span>.
          </p>
          <a
            href="#ramadan-offer"
            className="mt-6 inline-flex h-13 items-center justify-center gap-2 rounded-xl bg-[#c8f000] px-8 text-base font-extrabold text-ink transition-colors hover:bg-[#b5e000]"
          >
            اطلب دلوقتي
            <ArrowLeft className="size-4.5" aria-hidden />
          </a>
        </div>
      </section>
    </div>
  );
}
