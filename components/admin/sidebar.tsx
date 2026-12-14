"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ChevronDown, LogOut, PanelLeft } from "lucide-react";
import {
  adminNavigationGroups,
  adminTopLevelNav,
  type AdminNavGroup,
  type AdminNavItem,
} from "@/components/admin/admin-nav-config";
import { useAdminNavVisibility } from "@/lib/admin/admin-nav-visibility-context";

interface SidebarProps {
  userEmail: string;
  onSignOut: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  /** When true, hide the desktop aside entirely (lg+). Mobile drawer unchanged. */
  desktopHidden?: boolean;
}

const PANEL_TOGGLE_CLASS =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-zinc-800 dark:hover:text-white";

export function Sidebar({
  userEmail,
  onSignOut,
  mobileOpen,
  onMobileClose,
  desktopHidden = false,
}: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { setNavHidden } = useAdminNavVisibility();
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());

  const analyticsSite =
    pathname.startsWith("/admin/analytics/b2b") ||
    searchParams.get("site") === "dirtywine"
      ? "dirtywine"
      : "pact";

  const isItemVisible = (item: AdminNavItem) => {
    if (!item.onlyWhenSite) return true;
    return item.onlyWhenSite === analyticsSite;
  };

  const isItemActive = (item: AdminNavItem) => {
    if (pathname === item.href) return true;
    // Exact-only for /admin and Analys overview so nested routes don't light them.
    if (item.href === "/admin" || item.href === "/admin/analytics") return false;
    return pathname.startsWith(item.href + "/");
  };

  const activeGroupNames = useMemo(() => {
    return new Set(
      adminNavigationGroups
        .filter((g) => g.items.some((it) => isItemActive(it) && isItemVisible(it)))
        .map((g) => g.name),
    );
  }, [pathname, analyticsSite]);

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      for (const name of activeGroupNames) next.add(name);
      return next;
    });
  }, [activeGroupNames]);

  const toggleGroup = (group: AdminNavGroup) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      const isOpen = next.has(group.name);
      if (isOpen) {
        next.delete(group.name);
        return next;
      }
      next.add(group.name);
      return next;
    });
  };

  const SidebarContent = (
    <>
      {/* Logo – template style */}
      <div className="flex h-16 items-center gap-2 border-b border-gray-200 px-4 dark:border-[#1F1F23]">
        <Link
          href="/admin"
          onClick={onMobileClose}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gray-900 dark:bg-white">
            <span className="text-sm font-bold text-white dark:text-gray-900">
              C
            </span>
          </div>
          <span className="truncate text-lg font-semibold text-gray-900 dark:text-white">
            CrowdVine
          </span>
        </Link>
        <button
          type="button"
          className={`${PANEL_TOGGLE_CLASS} hidden lg:inline-flex`}
          aria-label="Dölj menyn"
          title="Dölj menyn"
          onClick={() => setNavHidden(true)}
        >
          <PanelLeft className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* Navigation – plain overflow avoids Radix ScrollArea SSR/client style drift */}
      <div className="min-h-0 flex-1 overflow-y-auto py-4 px-4">
        <nav className="space-y-3">
          <div className="space-y-1">
            {adminTopLevelNav.map((item) => {
              const isActive = isItemActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onMobileClose}
                  className={cn(
                    "flex items-center px-3 py-2 text-[15px] rounded-md transition-colors",
                    isActive
                      ? "text-gray-900 dark:text-white font-medium bg-gray-100 dark:bg-[#1F1F23]"
                      : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#1F1F23]",
                  )}
                >
                  <item.icon className="mr-3 h-4 w-4 shrink-0" />
                  {item.name}
                </Link>
              );
            })}
          </div>

          {adminNavigationGroups.map((group) => (
            <div key={group.name}>
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                className="group flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-semibold uppercase tracking-wider text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-[#1F1F23] dark:hover:text-gray-200"
              >
                <span className="flex items-center gap-2">
                  <group.icon className="h-4 w-4 shrink-0 opacity-80" />
                  {group.name}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform",
                    openGroups.has(group.name) ? "rotate-180" : "rotate-0",
                  )}
                  aria-hidden
                />
              </button>

              {openGroups.has(group.name) ? (
                <div className="mt-1 space-y-1 pl-2">
                  {group.items.filter(isItemVisible).map((item) => {
                    const isActive = isItemActive(item);
                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        onClick={onMobileClose}
                        className={cn(
                          "flex items-center px-3 py-2 text-[15px] rounded-md transition-colors",
                          isActive
                            ? "text-gray-900 dark:text-white font-medium bg-gray-100 dark:bg-[#1F1F23]"
                            : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#1F1F23]",
                        )}
                      >
                        <item.icon className="mr-3 h-4 w-4 shrink-0" />
                        {item.name}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ))}
        </nav>
      </div>

      {/* User section – template footer style */}
      <div className="border-t border-gray-200 dark:border-[#1F1F23] px-4 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 dark:text-gray-300 truncate">
            <div className="h-7 w-7 rounded-full bg-gray-200 dark:bg-[#1F1F23] flex items-center justify-center flex-shrink-0">
              <span className="font-medium text-gray-700 dark:text-gray-300 text-xs">
                {userEmail.charAt(0).toUpperCase()}
              </span>
            </div>
            <span className="truncate">{userEmail}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onSignOut}
            className="w-full justify-start text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1F1F23]"
          >
            <LogOut className="mr-3 h-4 w-4" />
            Logga ut
          </Button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {!desktopHidden ? (
        <aside className="hidden h-full w-64 flex-shrink-0 flex-col border-r border-gray-200 bg-white dark:border-[#1F1F23] dark:bg-[#0F0F12] lg:flex">
          {SidebarContent}
        </aside>
      ) : null}

      {/*
        Only mount the Sheet while open. Radix portals SSR in-place but client
        portals to document.body, which causes hydration mismatches under admin.
      */}
      {mobileOpen ? (
        <Sheet
          open
          onOpenChange={(open) => !open && onMobileClose?.()}
        >
          <SheetContent
            side="left"
            className="w-64 p-0 bg-white dark:bg-[#0F0F12] border-r border-gray-200 dark:border-[#1F1F23]"
          >
            <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
            <div className="flex h-full flex-col">{SidebarContent}</div>
          </SheetContent>
        </Sheet>
      ) : null}
    </>
  );
}
