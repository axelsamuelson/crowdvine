"use client";

import { useEffect } from "react";
import { MobileMenu } from "./mobile-menu";
import { ShopMegaMenu } from "./shop-mega-menu";
import { ShopNavSubmenu } from "./shop-nav-submenu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { LogoSvg } from "./logo-svg";
import { CartModalDynamic } from "./cart-modal-dynamic";
import { ProfileIcon } from "./profile-icon";
import { PortalToggle } from "./portal-toggle";
import { NavItem } from "@/lib/types";
import { CompleteOrderRailDynamic } from "./complete-order-rail-dynamic";
import { visibleMegaMenuImageTiles } from "@/lib/nav/mega-menu-images";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import type { ShopNavLink } from "@/lib/nav/shop-submenu";
import type { HeaderProducerLink } from "@/lib/shop/shop-producer-link";
import { useUserRole } from "@/lib/hooks/use-user-role";
import { usePortalAccess } from "@/lib/hooks/use-portal-access";
import { useAdminStatus } from "@/lib/hooks/use-admin-status";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import type { SiteLogos } from "@/lib/context/site-logo-provider";
import { HeaderShoppingContext } from "@/components/market/header-shopping-context";

interface HeaderProps {
  popularCollections: HeaderProducerLink[];
  shopSubmenu: { sv: ShopNavLink[]; en: ShopNavLink[] };
  shopMega: { sv: MegaMenuColumn[]; en: MegaMenuColumn[] };
  isDirtywineSite: boolean;
  initialLogos?: SiteLogos;
}

export function Header({
  popularCollections,
  shopSubmenu,
  shopMega,
  isDirtywineSite,
  initialLogos,
}: HeaderProps) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const pathname = usePathname();
  // Dirty Wine: omit Guider — those routes 301 to pactwines.com (CORS on prefetch).
  const shopLinks =
    paths.locale === "en" ? shopSubmenu.en : shopSubmenu.sv;
  const shopColumns =
    paths.locale === "en" ? shopMega.en : shopMega.sv;
  const imageTiles = visibleMegaMenuImageTiles(paths.locale);
  const navItems: NavItem[] = [
    { label: t("nav.home"), href: paths.home },
    { label: t("nav.shopAll"), href: paths.shop },
    ...(!isDirtywineSite
      ? [
          { label: t("nav.guides"), href: paths.guides } satisfies NavItem,
          // Same link as mobile OM OSS (/om-oss or /about by locale).
          { label: t("common.about"), href: paths.about } satisfies NavItem,
        ]
      : []),
  ];
  const { role } = useUserRole();
  const { showPortalToggle, isB2BOnly, loading } = usePortalAccess();
  const { isAdmin } = useAdminStatus();
  // B2B-only users: redirect from pactwines.com to dirtywine.se
  useEffect(() => {
    if (loading || !isB2BOnly || typeof window === "undefined") return;
    const host = window.location.hostname.toLowerCase();
    if (host.includes("pactwines.com")) {
      const target = `https://dirtywine.se${pathname ?? window.location.pathname}${window.location.search}`;
      window.location.href = target;
    }
  }, [loading, isB2BOnly, pathname]);

  return (
    <header
      className={cn(
        "fixed top-0 left-0 z-50 w-full p-sides",
        // PACT only: solid header (no transparent / overlay chrome over PDP gallery).
        // Dirty Wine keeps its existing (non-solid) chrome unchanged.
        !isDirtywineSite && "bg-background border-b border-border/40",
        // Dirtywine mobile: flex + absolutely centered logo (max 24px) so the wide
        // wordmark cannot shove the cart off-screen. Desktop matches previous 12-col grid.
        // pactwines.com keeps the original 3-col / 12-col grid unchanged.
        isDirtywineSite
          ? "flex items-center justify-between md:grid md:grid-cols-12 md:gap-sides md:items-start"
          : "grid grid-cols-3 items-start md:grid-cols-12 md:gap-sides",
      )}
    >
      {/*
        Stack the mobile menu above the header cart (nav z-10) so open-panel
        «Stäng»/Close is never covered by the cart badge. Same for PACT + Dirty Wine.
      */}
      <div className="relative z-[60] block flex-none md:hidden">
        <MobileMenu
          popularCollections={popularCollections}
          shopLinks={shopLinks}
          shopColumns={shopColumns}
          isDirtywineSite={isDirtywineSite}
        />
      </div>
      <Link
        href={paths.home}
        className={cn(
          "relative z-[70] md:col-span-3 xl:col-span-2 flex shrink-0 justify-center md:justify-start",
          isDirtywineSite &&
            "absolute left-1/2 top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 md:static md:translate-x-0 md:translate-y-0 md:top-auto md:left-auto",
        )}
        prefetch
      >
        <LogoSvg
          className={cn(
            "w-auto",
            isDirtywineSite
              ? // Mobile ≤24px; desktop ≤28px (was ~36–48px via h-12).
                "h-6 max-h-6 max-w-[min(160px,46vw)] md:h-7 md:max-h-7 md:max-w-none"
              : "h-8 md:h-12",
          )}
          initialLogos={initialLogos}
        />
      </Link>
      <nav className="relative z-10 flex gap-2 justify-end items-center md:col-span-9 xl:col-span-10">
        <div className="items-center gap-5 py-0.5 pr-3 bg-transparent hidden md:flex min-w-0">
          {/* Complete order rail should stretch to the left edge of the content column */}
          {/* Hide on checkout — progress rail overlaps dual-offer on mobile. */}
          {pathname?.startsWith("/checkout") ? null : (
            <CompleteOrderRailDynamic />
          )}
          <ul className="flex items-center gap-5 pl-3 shrink-0">
            {navItems.map((item) => {
              const active =
                item.href === paths.home
                  ? pathname === paths.home
                  : pathname === item.href ||
                    pathname?.startsWith(item.href + "/");
              if (item.href === paths.shop && !isDirtywineSite) {
                return (
                  <ShopMegaMenu
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    columns={shopColumns}
                    imageTiles={imageTiles}
                    active={active}
                    submenuLabel={t("nav.shopSubmenu")}
                  />
                );
              }
              if (item.href === paths.shop) {
                return (
                  <ShopNavSubmenu
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    links={shopLinks}
                    active={active}
                    isDirtywineSite={isDirtywineSite}
                    submenuLabel={t("nav.shopSubmenu")}
                  />
                );
              }
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "font-semibold text-base transition-colors duration-200",
                      // Dirtywine: sentence case matching mobile.
                      // PACT keeps uppercase nav labels.
                      isDirtywineSite ? "normal-case" : "uppercase",
                      active ? "text-foreground" : "text-foreground/50",
                    )}
                    prefetch
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {role === "producer" && (
              <li>
                <Link
                  href="/producer"
                  className={cn(
                    "font-semibold text-base transition-colors duration-200",
                    isDirtywineSite ? "normal-case" : "uppercase",
                    pathname === "/producer" ||
                      pathname?.startsWith("/producer/")
                      ? "text-foreground"
                      : "text-foreground/50",
                  )}
                  prefetch
                >
                  {t("nav.producer")}
                </Link>
              </li>
            )}
            {isAdmin && (
              <li>
                <Link
                  href="/admin"
                  className={cn(
                    "font-semibold text-base transition-colors duration-200",
                    isDirtywineSite ? "normal-case" : "uppercase",
                    pathname?.startsWith("/admin")
                      ? "text-foreground"
                      : "text-foreground/50",
                  )}
                  prefetch
                >
                  {t("nav.admin")}
                </Link>
              </li>
            )}
          </ul>
          {showPortalToggle && (
            <PortalToggle showPortalToggle={true} className="shrink-0 ml-2" />
          )}
        </div>
        {!isDirtywineSite ? (
          <div className="hidden shrink-0 md:block">
            <HeaderShoppingContext />
          </div>
        ) : null}
        {!isDirtywineSite ? (
          <ProfileIcon
            className="hidden md:flex"
            label={t("common.profile")}
            showLabel={false}
          />
        ) : null}
        <CartModalDynamic />
      </nav>
      {!isDirtywineSite ? (
        <div className="col-span-3 flex w-full basis-full flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2 md:hidden">
          <HeaderShoppingContext className="w-full justify-between" />
        </div>
      ) : null}
    </header>
  );
}
