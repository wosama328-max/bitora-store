"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpDown,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  LayoutDashboard,
  LayoutList,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  PlugZap,
  ReceiptText,
  Settings,
  ShoppingCart,
  Tag,
  Users,
  X,
} from "lucide-react";
import { adminLogoutAction } from "@/actions/admin/auth";
import { NewOrdersBadge } from "@/components/admin/new-orders-badge";
import { cn } from "@/lib/utils";
import { SITE } from "@/lib/constants";

const SIDEBAR_STORAGE_KEY = "bitora-admin-sidebar-collapsed";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact: boolean;
  badge?: boolean;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "نظرة عامة",
    items: [
      { href: "/admin", label: "لوحة التحكم", icon: LayoutDashboard, exact: true },
      { href: "/admin/analytics", label: "التحليلات والأرباح", icon: Activity, exact: false },
      { href: "/admin/ads", label: "الإعلانات والمصاريف", icon: Megaphone, exact: false },
    ],
  },
  {
    label: "المتجر",
    items: [
      { href: "/admin/orders", label: "الطلبات", icon: ReceiptText, exact: false, badge: true },
      { href: "/admin/abandoned-carts", label: "السلات المتروكة", icon: ShoppingCart, exact: false },
      { href: "/admin/customers", label: "العملاء", icon: Users, exact: false },
      { href: "/admin/products", label: "المنتجات", icon: Package, exact: false },
      { href: "/admin/product-order", label: "ترتيب المنتجات", icon: ArrowUpDown, exact: false },
      { href: "/admin/categories", label: "التصنيفات", icon: LayoutList, exact: false },
      { href: "/admin/reviews", label: "التقييمات", icon: MessageSquare, exact: false },
    ],
  },
  {
    label: "التسويق والإعدادات",
    items: [
      { href: "/admin/coupons", label: "أكواد الخصم", icon: Tag, exact: false },
      { href: "/admin/safka", label: "ربط صفقة", icon: PlugZap, exact: false },
      { href: "/admin/settings", label: "الإعدادات", icon: Settings, exact: false },
    ],
  },
];

function SidebarContent({
  collapsed,
  onToggle,
  userEmail,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  userEmail: string;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div
        className={cn(
          "flex border-b border-line",
          collapsed
            ? "flex-col items-center gap-2 px-2 py-3"
            : "items-center justify-between gap-3 px-4 py-4"
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Image
            src="/bitora-mark-v2.png"
            alt={SITE.name}
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-md object-contain"
          />
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate font-bold leading-5 text-ink">{SITE.name}</p>
              <p className="text-[11px] text-muted">لوحة التحكم</p>
            </div>
          ) : null}
        </div>

        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
            aria-label={collapsed ? "فتح القائمة الجانبية" : "طي القائمة الجانبية"}
            title={collapsed ? "فتح القائمة الجانبية" : "طي القائمة الجانبية"}
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              <ChevronsLeft className="size-4.5" aria-hidden />
            ) : (
              <ChevronsRight className="size-4.5" aria-hidden />
            )}
          </button>
        ) : null}
      </div>

      {/* Links */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto",
          collapsed ? "space-y-1.5 p-2" : "space-y-2 p-3"
        )}
        aria-label="قائمة الإدارة"
      >
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label}>
            {!collapsed ? (
              <p className="px-3.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wide text-muted/80">
                {group.label}
              </p>
            ) : groupIndex > 0 ? (
              <div className="mx-2 my-2 border-t border-line" aria-hidden />
            ) : null}
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={cn(
                      "relative flex items-center rounded-lg text-sm font-medium transition-colors",
                      collapsed
                        ? "justify-center py-2.5"
                        : "gap-3 px-3.5 py-2.5",
                      active
                        ? "bg-brand-soft text-brand-ink"
                        : "text-ink/70 hover:bg-surface hover:text-ink"
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <item.icon className="size-4.5 shrink-0" aria-hidden />
                    {!collapsed ? (
                      <span className="flex-1 truncate">{item.label}</span>
                    ) : null}
                    {item.badge ? (
                      collapsed ? (
                        <span className="absolute -end-1 -top-1">
                          <NewOrdersBadge />
                        </span>
                      ) : (
                        <NewOrdersBadge />
                      )
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div
        className={cn(
          "space-y-1 border-t border-line",
          collapsed ? "p-2" : "p-3"
        )}
      >
        <Link
          href="/"
          target="_blank"
          title={collapsed ? "عرض المتجر" : undefined}
          aria-label={collapsed ? "عرض المتجر" : undefined}
          className={cn(
            "flex items-center rounded-lg text-sm font-medium text-ink/70 transition-colors hover:bg-surface hover:text-ink",
            collapsed ? "justify-center py-2.5" : "gap-3 px-3.5 py-2.5"
          )}
        >
          <ExternalLink className="size-4.5 shrink-0" aria-hidden />
          {!collapsed ? <span>عرض المتجر</span> : null}
        </Link>

        {!collapsed ? (
          <div className="px-3.5 pb-2 pt-1">
            <p className="truncate text-[11px] leading-5 text-muted">
              {userEmail}
            </p>
          </div>
        ) : null}

        <form action={adminLogoutAction}>
          <button
            type="submit"
            title={collapsed ? "تسجيل الخروج" : undefined}
            aria-label={collapsed ? "تسجيل الخروج" : undefined}
            className={cn(
              "flex w-full cursor-pointer items-center rounded-lg text-sm font-medium text-danger/90 transition-colors hover:bg-danger/5 hover:text-danger",
              collapsed ? "justify-center py-2.5" : "gap-3 px-3.5 py-2.5"
            )}
          >
            <LogOut className="size-4.5 shrink-0" aria-hidden />
            {!collapsed ? <span>تسجيل الخروج</span> : null}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminSidebar({ userEmail }: { userEmail: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useEffect(() => {
    try {
      setDesktopCollapsed(
        window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1"
      );
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  function toggleDesktop() {
    const next = !desktopCollapsed;
    setDesktopCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <>
      {/* Desktop sidebar — collapsible icon rail */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 overflow-hidden border-e border-line bg-white transition-[width] duration-200 lg:block",
          desktopCollapsed ? "w-[72px]" : "w-64"
        )}
      >
        <SidebarContent
          collapsed={desktopCollapsed}
          onToggle={toggleDesktop}
          userEmail={userEmail}
        />
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-white px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <Image
            src="/bitora-mark-v2.png"
            alt={SITE.name}
            width={32}
            height={32}
            className="size-8 rounded object-contain"
          />
          <span className="text-sm font-bold">لوحة التحكم</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-10 cursor-pointer place-items-center rounded-lg text-ink/70 hover:bg-surface hover:text-ink"
          aria-label="فتح القائمة"
        >
          <Menu className="size-5" aria-hidden />
        </button>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/30"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 end-0 w-72 max-w-[85vw] border-s border-line bg-white shadow-card-hover">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute end-4 top-4 z-10 grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink"
              aria-label="إغلاق القائمة"
            >
              <X className="size-5" aria-hidden />
            </button>
            <SidebarContent collapsed={false} userEmail={userEmail} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
