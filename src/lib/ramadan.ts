/**
 * Ramadan campaign landing page.
 *
 * Meta Ads point at `/products?category=ramdan`, so we keep that exact URL
 * and render a dedicated landing experience for it instead of changing the
 * ad link. Accept the common `ramadan` spelling too, just in case.
 */
export const RAMADAN_CATEGORY_SLUG = "ramdan";

export const RAMADAN_LANDING_PATH = `/products?category=${RAMADAN_CATEGORY_SLUG}`;

export function isRamadanCategory(slug: string | null | undefined): boolean {
  if (!slug) return false;
  const normalized = slug.trim().toLowerCase();
  return normalized === RAMADAN_CATEGORY_SLUG || normalized === "ramadan";
}
