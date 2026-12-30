import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AnalyticsOverview,
  AnalyticsSession,
} from "@/lib/db/analytics";
import type { FinanceSummary } from "@/lib/db/finance";

const state = vi.hoisted(() => ({
  overview: null as AnalyticsOverview | null,
  sessions: [] as AnalyticsSession[],
  finance: null as FinanceSummary | null,
}));

vi.mock("@/lib/db/analytics", () => ({
  getAnalyticsOverview: async () => state.overview,
  getAnalyticsSessions: async () => state.sessions,
}));

vi.mock("@/lib/db/finance", () => ({
  getFinanceSummary: async () => state.finance,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

vi.mock("next/link", async () => {
  const ReactMod = await import("react");
  return {
    default: function MockLink({
      href,
      children,
      scroll,
      ...rest
    }: {
      href: string;
      children?: React.ReactNode;
      scroll?: boolean;
      [key: string]: unknown;
    }) {
      void scroll;
      return ReactMod.createElement("a", { href, ...rest }, children);
    },
  };
});

import AdminAnalyticsPage from "@/app/admin/(dashboard)/analytics/page";

function makeOverview(overrides: Partial<AnalyticsOverview> = {}): AnalyticsOverview {
  return {
    days: 7,
    rangeStart: "2026-12-11",
    rangeEnd: "2026-12-17",
    kpis: {
      visitors: 4,
      visits: 6,
      pageviews: 18,
      avgVisitDurationSeconds: 62,
      avgPageDurationSeconds: 21,
      avgScroll: 74,
      pagesPerVisit: 3,
      bounceRate: 16.7,
      productViews: 5,
      productViewers: 3,
      addToCart: 2,
      addToWishlist: 1,
      initiateCheckout: 1,
      purchases: 1,
      purchaseValue: 850,
      eventsTotal: 9,
      metaVisits: 3,
      conversionRate: 16.7,
    },
    daily: [
      {
        day: "2026-12-17",
        visitors: 4,
        visits: 6,
        pageviews: 18,
        purchases: 1,
        purchaseValue: 850,
      },
    ],
    funnel: {
      productViews: 5,
      productViewers: 3,
      addToCart: 2,
      addToCartVisitors: 2,
      initiateCheckout: 1,
      initiateCheckoutVisitors: 1,
      purchases: 1,
      purchaseVisitors: 1,
      purchaseValue: 850,
    },
    topProducts: [
      {
        productId: "prod-1",
        slug: "desk-phone-stand-galaxy-buds-3-pro-gift",
        name: "هدية حامل موبايل + سماعات",
        views: 4,
        uniqueVisitors: 2,
        avgDurationSeconds: 58,
        totalDurationSeconds: 232,
        avgScroll: 63,
        addToCart: 1,
        wishlistAdds: 1,
      },
    ],
    sources: [
      {
        source: "meta",
        medium: "paid_social",
        campaign: "test_launch",
        visits: 3,
        visitors: 2,
        pageviews: 9,
        metaVisits: 3,
        purchases: 1,
        purchaseValue: 850,
      },
    ],
    devices: [{ label: "desktop", visits: 4, visitors: 3 }],
    browsers: [{ label: "Chrome", visits: 5, visitors: 3 }],
    operatingSystems: [{ label: "Windows", visits: 4, visitors: 3 }],
    pages: [
      {
        path: "/products/desk-phone-stand-galaxy-buds-3-pro-gift",
        views: 3,
        uniqueVisitors: 2,
        avgDurationSeconds: 45,
        avgScroll: 70,
      },
    ],
    events: [
      {
        eventType: "view_content",
        count: 4,
        uniqueVisitors: 2,
        purchaseValue: 0,
      },
      {
        eventType: "purchase",
        count: 1,
        uniqueVisitors: 1,
        purchaseValue: 850,
      },
    ],
    ...overrides,
  };
}

function makeSession(overrides: Partial<AnalyticsSession> = {}): AnalyticsSession {
  return {
    visitId: "visit12345678",
    visitorId: "visitor12345678",
    enteredAt: "2026-12-17T10:00:00.000Z",
    lastSeenAt: "2026-12-17T10:02:00.000Z",
    durationSeconds: 120,
    landingPath: "/?utm_source=meta&utm_medium=paid_social&utm_campaign=test_launch",
    referrer: "https://facebook.com/",
    referrerHost: "facebook.com",
    source: "meta",
    medium: "paid_social",
    campaign: "test_launch",
    content: null,
    term: null,
    fbclid: "test-fbclid-123",
    gclid: null,
    deviceType: "desktop",
    browser: "Chrome",
    os: "Windows",
    screen: "1536x864",
    language: "en-US",
    timezone: "Africa/Cairo",
    pageCount: 2,
    eventCount: 2,
    purchaseValue: 850,
    pages: [
      {
        id: "page-1",
        path: "/products/desk-phone-stand-galaxy-buds-3-pro-gift",
        title: "هدية حامل موبايل",
        productId: "prod-1",
        productSlug: "desk-phone-stand-galaxy-buds-3-pro-gift",
        productName: "هدية حامل موبايل + سماعات",
        durationSeconds: 58,
        maxScroll: 100,
        enteredAt: "2026-12-17T10:00:30.000Z",
      },
    ],
    events: [
      {
        id: "evt-1",
        eventType: "initiate_checkout",
        productId: "prod-1",
        productSlug: "desk-phone-stand-galaxy-buds-3-pro-gift",
        path: "/checkout",
        value: 850,
        currency: "EGP",
        metadata: {},
        createdAt: "2026-12-17T10:01:00.000Z",
      },
    ],
    ...overrides,
  };
}

async function render(days = "7", date?: string): Promise<string> {
  const element = await AdminAnalyticsPage({
    searchParams: Promise.resolve(date ? { days, date } : { days }),
  });
  return renderToStaticMarkup(element);
}

function makeFinance(overrides: Partial<FinanceSummary> = {}): FinanceSummary {
  return {
    days: 7,
    rangeStart: "2026-12-11",
    rangeEnd: "2026-12-17",
    ordersCount: 3,
    salesTotal: 3200,
    productRevenue: 3050,
    cogs: 1400,
    shippingLoss: 150,
    grossProfit: 1500,
    adSpend: 600,
    netProfit: 900,
    roas: 5.08,
    aov: 1016.67,
    profitMargin: 29.5,
    allOrders: 4,
    cancelledOrders: 1,
    cancelledValue: 850,
    deliveredOrders: 1,
    adSpendByPlatform: [{ platform: "meta", amount: 600, count: 2 }],
    adSpendByCampaign: [{ campaign: "test_launch", amount: 600, entries: 2 }],
    adSpendEntries: [
      {
        id: "11111111-1111-1111-1111-111111111111",
        spentOn: "2026-12-15",
        platform: "meta",
        campaign: "test_launch",
        amount: 600,
        note: null,
        createdAt: "2026-12-15T10:00:00.000Z",
      },
    ],
    daily: [
      {
        day: "2026-12-17",
        orders: 1,
        salesTotal: 1200,
        productRevenue: 1100,
        cogs: 500,
        shippingLoss: 50,
        grossProfit: 550,
        adSpend: 200,
        netProfit: 350,
      },
    ],
    productProfit: [
      {
        productId: "prod-1",
        name: "هدية حامل موبايل + سماعات",
        slug: "desk-phone-stand-galaxy-buds-3-pro-gift",
        quantity: 2,
        revenue: 1100,
        cost: 500,
        profit: 600,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  state.overview = makeOverview();
  state.sessions = [makeSession()];
  state.finance = makeFinance();
});

describe("AdminAnalyticsPage", () => {
  it("renders KPIs, funnel, sources, events and sessions with real data", async () => {
    const html = await render("7");

    expect(html).toContain("تحليلات الزوار والإعلانات");
    expect(html).toContain("زوار فريدون");
    expect(html).toContain("850 ج.م");
    expect(html).toContain("33.3%"); // conversion from product viewers to purchase
    expect(html).toContain("مسار التحويل (الفانل)");
    expect(html).toContain("المصادر والحملات الإعلانية");
    expect(html).toContain("test_launch");
    expect(html).toContain("paid_social");
    expect(html).toContain("آخر الجلسات");
    expect(html).toContain("هدية حامل موبايل + سماعات");
    expect(html).toContain("بدء إتمام الطلب");
    expect(html).toContain("طلب مكتمل");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("undefined");
  });

  it("highlights the requested day range", async () => {
    const html = await render("14");
    expect(html).toContain('href="/admin/analytics?days=14"');
    expect(html).toMatch(/aria-current="page"[^>]*href="\/admin\/analytics\?days=14"|href="\/admin\/analytics\?days=14"[^>]*aria-current="page"/);
  });

  it("renders an empty state cleanly when there is no activity", async () => {
    state.overview = makeOverview({
      daily: [
        {
          day: "2026-12-17",
          visitors: 0,
          visits: 0,
          pageviews: 0,
          purchases: 0,
          purchaseValue: 0,
        },
      ],
      topProducts: [],
      sources: [],
      devices: [],
      browsers: [],
      operatingSystems: [],
      pages: [],
      events: [],
      kpis: {
        ...makeOverview().kpis,
        visitors: 0,
        visits: 0,
        pageviews: 0,
        avgVisitDurationSeconds: 0,
        avgPageDurationSeconds: 0,
        avgScroll: 0,
        pagesPerVisit: 0,
        bounceRate: 0,
        productViews: 0,
        productViewers: 0,
        addToCart: 0,
        addToWishlist: 0,
        initiateCheckout: 0,
        purchases: 0,
        purchaseValue: 0,
        eventsTotal: 0,
        metaVisits: 0,
        conversionRate: 0,
      },
      funnel: {
        productViews: 0,
        productViewers: 0,
        addToCart: 0,
        addToCartVisitors: 0,
        initiateCheckout: 0,
        initiateCheckoutVisitors: 0,
        purchases: 0,
        purchaseVisitors: 0,
        purchaseValue: 0,
      },
    });
    state.sessions = [];

    const html = await render("7");
    expect(html).toContain("لا توجد زيارات مسجلة في هذه الفترة بعد.");
    expect(html).toContain("لا توجد جلسات مسجلة بعد");
    expect(html).toContain("لا توجد أحداث مسجلة بعد.");
    expect(html).not.toContain("NaN");
  });

  it("shows the migration fallback when the overview RPC is unavailable", async () => {
    state.overview = null;
    const html = await render("7");
    expect(html).toContain("بيانات التحليلات غير جاهزة");
    expect(html).not.toContain("المصادر والحملات الإعلانية");
  });

  it("renders finance KPIs, net profit after ads, ad spend manager and product profit", async () => {
    const html = await render("7");
    expect(html).toContain("الأداء المالي والأرباح");
    expect(html).toContain("الربح بعد الإعلانات");
    expect(html).toContain("900 ج.م");
    expect(html).toContain("5.08x");
    expect(html).toContain("إضافة مصاريف إعلان");
    expect(html).toContain("test_launch");
    expect(html).toContain("أربح المنتجات");
    expect(html).toContain("أداء الحملات الإعلانية");
    expect(html).not.toContain("NaN");
  });

  it("shows the finance migration fallback when finance data is unavailable", async () => {
    state.finance = null;
    const html = await render("7");
    expect(html).toContain("بيانات الأرباح والإعلانات غير جاهزة");
    expect(html).not.toContain("الأداء المالي والأرباح");
  });

  it("renders the single-day filter and marks the chosen day", async () => {
    const html = await render("7", "2026-12-17");
    expect(html).toContain("فلتر يوم محدد");
    expect(html).toContain('name="date"');
    expect(html).toContain('value="2026-12-17"');
    expect(html).toContain("عرض يوم");
    expect(html).toContain("رجوع لكل الفترة");
    expect(html).toContain('href="/admin/analytics?days=7"');
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/admin\/analytics\?days=7"/);
  });

  it("ignores an invalid date param and keeps the range view", async () => {
    const html = await render("14", "not-a-date");
    expect(html).toContain("فلتر يوم محدد");
    expect(html).not.toContain("رجوع لكل الفترة");
    expect(html).toMatch(
      /aria-current="page"[^>]*href="\/admin\/analytics\?days=14"|href="\/admin\/analytics\?days=14"[^>]*aria-current="page"/
    );
  });
});
