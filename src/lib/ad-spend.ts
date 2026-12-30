/**
 * Client-safe ad spend constants/types shared by admin UI, server actions
 * and the finance data layer.
 */

export const AD_SPEND_PLATFORMS = [
  "meta",
  "tiktok",
  "google",
  "snapchat",
  "other",
] as const;

export type AdSpendPlatform = (typeof AD_SPEND_PLATFORMS)[number];

export const AD_SPEND_PLATFORM_LABELS: Record<AdSpendPlatform, string> = {
  meta: "Meta (فيسبوك / إنستجرام)",
  tiktok: "TikTok",
  google: "Google Ads",
  snapchat: "Snapchat",
  other: "منصة أخرى",
};

export const AD_SPEND_PLATFORM_SHORT_LABELS: Record<AdSpendPlatform, string> = {
  meta: "Meta",
  tiktok: "TikTok",
  google: "Google",
  snapchat: "Snapchat",
  other: "أخرى",
};

export const AD_SPEND_PLATFORM_OPTIONS = AD_SPEND_PLATFORMS.map((value) => ({
  value,
  label: AD_SPEND_PLATFORM_LABELS[value],
}));

export function isAdSpendPlatform(value: unknown): value is AdSpendPlatform {
  return (
    typeof value === "string" &&
    (AD_SPEND_PLATFORMS as readonly string[]).includes(value)
  );
}
