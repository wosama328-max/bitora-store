import type { Metadata } from "next";
import { ProductsBrowser } from "@/components/products/products-browser";
import {
  RamadanLanding,
  type RamadanLandingReview,
} from "@/components/products/ramadan-landing";
import { JsonLd } from "@/components/seo/json-ld";
import { getActiveProducts, getProductBySlug } from "@/lib/db/products";
import { getCategories } from "@/lib/db/categories";
import { getApprovedReviewsForProducts } from "@/lib/db/reviews";
import { filterProducts, resolveProductFilters } from "@/lib/product-filters";
import { RAMADAN_CATEGORY_SLUG, RAMADAN_LANDING_PATH, isRamadanCategory } from "@/lib/ramadan";
import { SITE } from "@/lib/constants";
import { productsPageSchema } from "@/lib/structured-data";
import { buildOpenGraph, buildRobots, buildTwitter } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PRODUCTS_DESCRIPTION = `تصفح تشكيلة ${SITE.name} من الإلكترونيات والمنزل والموضة والجمال والمزيد — دفع عند الاستلام وشحن لكل محافظات مصر.`;

type PageProps = {
  searchParams: Promise<{ category?: string; discount?: string; q?: string }>;
};

export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const { category, q, discount } = await searchParams;
  const query = q?.trim() ?? "";

  // Meta Ads land on /products?category=ramdan — give that exact URL its own
  // campaign metadata instead of the generic category listing.
  if (isRamadanCategory(category) && query.length === 0 && discount !== "1") {
    const title = "زينة رمضان — ستائر وأضواء رمضان بأفضل الأسعار";
    const description =
      "زيّن بيتك لرمضان مع ستائر الفوانيس المضيئة، أضواء LED، وماكينة القطايف — الدفع عند الاستلام وشحن لكل محافظات مصر خلال 2-5 أيام عمل.";
    return {
      title,
      description,
      alternates: { canonical: RAMADAN_LANDING_PATH },
      robots: buildRobots(),
      openGraph: buildOpenGraph({
        title: `${title} | ${SITE.name}`,
        description,
        url: RAMADAN_LANDING_PATH,
      }),
      twitter: buildTwitter({
        title: `${title} | ${SITE.name}`,
        description,
      }),
    };
  }

  if (query.length > 0) {
    const title = `نتائج البحث: ${query.slice(0, 40)}`;
    return {
      title,
      robots: { index: false, follow: true },
      openGraph: buildOpenGraph({
        title: `${title} | ${SITE.name}`,
        description: PRODUCTS_DESCRIPTION,
        url: "/products",
      }),
      twitter: buildTwitter({
        title: `${title} | ${SITE.name}`,
        description: PRODUCTS_DESCRIPTION,
      }),
    };
  }

  const title = discount === "1" ? "العروض والتخفيضات" : "المنتجات";
  const titleWithSite = `${title} | ${SITE.name}`;

  return {
    title,
    description: PRODUCTS_DESCRIPTION,
    alternates: { canonical: "/products" },
    robots: buildRobots(),
    openGraph: buildOpenGraph({
      title: titleWithSite,
      description: PRODUCTS_DESCRIPTION,
      url: "/products",
    }),
    twitter: buildTwitter({
      title: titleWithSite,
      description: PRODUCTS_DESCRIPTION,
    }),
  };
}

export default async function ProductsPage({ searchParams }: PageProps) {
  const { category, discount, q } = await searchParams;
  const filters = resolveProductFilters({ category, discount, q });

  // Load the catalog once and filter categories/offers/search on the client
  // so chip switching is instant instead of a fresh server roundtrip.
  const [categories, products] = await Promise.all([
    getCategories(),
    getActiveProducts(),
  ]);

  // The Meta Ads link `/products?category=ramdan` keeps the exact same URL
  // but renders a dedicated Ramadan landing page with its own offer/CTA.
  if (
    isRamadanCategory(filters.categorySlug) &&
    !filters.query &&
    !filters.discountOnly
  ) {
    const ramadanCategory =
      categories.find((c) => isRamadanCategory(c.slug)) ??
      categories.find((c) => c.slug === filters.categorySlug);
    const ramadanProducts = filterProducts(products, {
      categorySlug: ramadanCategory?.slug ?? RAMADAN_CATEGORY_SLUG,
    });

    if (ramadanProducts.length > 0) {
      let reviews: RamadanLandingReview[] = [];
      const [heroDetails, reviewRows] = await Promise.all([
        getProductBySlug(ramadanProducts[0]!.slug).catch(() => null),
        getApprovedReviewsForProducts(
          ramadanProducts.map((product) => product.id)
        ).catch(() => []),
      ]);
      const heroImages = (heroDetails?.images ?? [])
        .map((image) => image.url)
        .filter(Boolean);

      try {
        const nameById = new Map(
          ramadanProducts.map((product) => [product.id, product.name])
        );
        reviews = reviewRows.map(({ productId, review }) => ({
          ...review,
          productId,
          productName: nameById.get(productId) ?? "",
        }));
      } catch {
        // Reviews are an enhancement — never block the landing page.
        reviews = [];
      }

      return (
        <>
          <JsonLd data={productsPageSchema(ramadanProducts)} />
          <RamadanLanding
            products={ramadanProducts}
            reviews={reviews}
            heroImages={heroImages}
          />
        </>
      );
    }
  }

  return (
    <>
      <JsonLd data={productsPageSchema(products)} />
      <ProductsBrowser
        key={`${filters.categorySlug ?? "all"}|${filters.discountOnly ? "discount" : "none"}|${filters.query}`}
        categories={categories}
        products={products}
        initialFilters={filters}
      />
    </>
  );
}
