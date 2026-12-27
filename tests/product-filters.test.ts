import { describe, expect, it } from "vitest";
import {
  filterProducts,
  resolveProductFilters,
} from "@/lib/product-filters";
import type { ProductSummary } from "@/lib/db/types";

function makeProduct(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return {
    id: "p1",
    name: "منتج تجريبي",
    slug: "p1",
    createdAt: "2026-01-01T00:00:00.000Z",
    categorySortOrder: 0,
    price: 100,
    oldPrice: null,
    hasDiscount: false,
    discountPercent: 0,
    imageUrl: null,
    category: {
      id: "c1",
      name: "ملابس",
      slug: "clothes",
      description: null,
      imageUrl: null,
    },
    material: null,
    gender: null,
    fit: null,
    usageNote: null,
    sizes: [],
    colors: [],
    totalStock: 0,
    inStock: false,
    isActive: true,
    featured: false,
    freeShipping: false,
    quantityTiers: [],
    bundleProductId: null,
    bundlePrice: null,
    sourcing: null,
    ...overrides,
  };
}

describe("resolveProductFilters", () => {
  it("parses query params like the products page", () => {
    expect(
      resolveProductFilters({
        category: "clothes",
        discount: "1",
        q: "  قميص  ",
      })
    ).toEqual({
      categorySlug: "clothes",
      discountOnly: true,
      query: "قميص",
    });
  });

  it("treats missing/empty params as no filter", () => {
    expect(resolveProductFilters({})).toEqual({
      categorySlug: null,
      discountOnly: false,
      query: "",
    });
    expect(resolveProductFilters({ category: "", discount: "0" })).toEqual({
      categorySlug: null,
      discountOnly: false,
      query: "",
    });
  });

  it("caps the search query length", () => {
    expect(resolveProductFilters({ q: "x".repeat(100) }).query).toHaveLength(
      60
    );
  });
});

describe("filterProducts", () => {
  const products = [
    makeProduct({ id: "p1", name: "قميص قطني", category: { id: "c1", name: "ملابس", slug: "clothes", description: null, imageUrl: null } }),
    makeProduct({
      id: "p2",
      name: "ساعة ذكية",
      oldPrice: 200,
      category: {
        id: "c2",
        name: "إلكترونيات",
        slug: "electronics",
        description: null,
        imageUrl: null,
      },
    }),
    makeProduct({ id: "p3", name: "حذاء رياضي", category: null }),
  ];

  it("returns the original list when there are no filters", () => {
    expect(filterProducts(products)).toBe(products);
  });

  it("filters by category slug", () => {
    expect(
      filterProducts(products, { categorySlug: "electronics" }).map((p) => p.id)
    ).toEqual(["p2"]);
  });

  it("filters by offers", () => {
    expect(
      filterProducts(products, { discountOnly: true }).map((p) => p.id)
    ).toEqual(["p2"]);
  });

  it("filters by case-insensitive product name and sanitises wildcard chars", () => {
    expect(
      filterProducts(products, { q: "حذاء" }).map((p) => p.id)
    ).toEqual(["p3"]);
    expect(
      filterProducts(products, { q: "ساعة%" }).map((p) => p.id)
    ).toEqual(["p2"]);
  });

  it("orders products inside a category by their per-category order", () => {
    const category = {
      id: "c1",
      name: "ملابس",
      slug: "clothes",
      description: null,
      imageUrl: null,
    };
    const products = [
      makeProduct({
        id: "p1",
        category,
        categorySortOrder: 2,
        createdAt: "2026-01-03T00:00:00.000Z",
      }),
      makeProduct({
        id: "p2",
        category,
        categorySortOrder: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
      }),
      makeProduct({
        id: "p3",
        category,
        categorySortOrder: 1,
        createdAt: "2026-01-02T00:00:00.000Z",
      }),
    ];

    expect(
      filterProducts(products, { categorySlug: "clothes" }).map((p) => p.id)
    ).toEqual(["p2", "p3", "p1"]);
  });

  it("keeps the server order for the all-products view", () => {
    const products = [
      makeProduct({ id: "p1", categorySortOrder: 5 }),
      makeProduct({ id: "p2", categorySortOrder: 1 }),
    ];
    expect(filterProducts(products)).toBe(products);
  });

  it("combines filters", () => {
    expect(
      filterProducts(products, {
        categorySlug: "clothes",
        discountOnly: true,
      })
    ).toEqual([]);
  });
});
