"use client";

import { useEffect } from "react";
import { MobileMenu } from "./mobile-menu";
import { ShopMegaMenu } from "./shop-mega-menu";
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
import type { MenuBDirectory } from "@/lib/nav/menu-b-types";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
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
  shopMega: { sv: MegaMenuColumn[]; en: MegaMenuColumn[] };
  menuDirectory?: MenuBDirectory | null;
  initialLogos?: SiteLogos;
}

export function Header({
  popularCollections,
  shopMega,
  menuDirectory = null,
  initialLogos,
}: HeaderProps) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const pathname = usePathname();
  const shopColumns = paths.locale === "en" ? shopMega.en : shopMega.sv;
  const imageTiles = visibleMegaMenuImageTiles(paths.locale);

  // PACT v4: no HEM — shop / guides / about only.
  const navItems: NavItem[] = [
    { label: t("nav.shopAll"), href: paths.shop },
    { label: t("nav.guides"), href: paths.guides },
    { label: t("common.about"), href: paths.about },
  ];

  const { role } = useUserRole();
  const { showPortalToggle, isB2BOnly, loading } = usePortalAccess();
  const { isAdmin } = useAdminStatus();

  useEffect(() => {
    if (loading || !isB2BOnly || typeof window === "undefined") return;
    const host = window.location.hostname.toLowerCase();
    if (host.includes("pactwines.com")) {
      const target = `https://dirtywine.se${pathname ?? window.location.pathname}${window.location.search}`;
      window.location.href = target;
    }
  }, [loading, isB2BOnly, pathname]);

  function renderNavList(items: NavItem[]) {
    return items.map((item) => {
      const active =
        item.href === paths.home
          ? pathname === paths.home
          : pathname === item.href || pathname?.startsWith(item.href + "/");
      if (item.href === paths.shop) {
        return (
          <ShopMegaMenu
            key={item.href}
            href={item.href}
            label={item.label}
            columns={shopColumns}
            imageTiles={imageTiles}
            active={active}
            submenuLabel={t("nav.shopSubmenu")}
            directory={menuDirectory}
          />
        );
      }
      return (
        <li key={item.href}>
          <Link
            href={item.href}
            className={cn(
              "font-semibold text-base uppercase transition-colors duration-200",
              active ? "text-foreground" : "text-foreground/50",
            )}
            prefetch
          >
            {item.label}
          </Link>
        </li>
      );
    });
  }

  return (
    <header
      className={cn(
        "fixed top-0 left-0 z-50 w-full",
        // Height locks to --top-spacing so pt-top-spacing / sticky offsets match
        // the real bar (incl. 1px border via border-box). Horizontal padding only.
        "box-border h-[var(--top-spacing)] border-b border-border/40 bg-background px-sides",
        "grid grid-cols-3 items-center md:flex md:items-center md:justify-between md:gap-10 xl:gap-12",
      )}
    >
      <div className="relative z-[60] block flex-none md:hidden">
        <MobileMenu
          popularCollections={popularCollections}
          shopColumns={shopColumns}
          menuDirectory={menuDirectory}
        />
      </div>

      {/* Logo: plain <a href> for SSR/SEO (Margaux). */}
      <a
        href={paths.home}
        aria-label={t("nav.logoHome")}
        className="relative z-[70] flex shrink-0 justify-center md:justify-start"
      >
        <LogoSvg className="h-8 w-auto md:h-10" initialLogos={initialLogos} />
      </a>

      {/* Desktop: nav immediately after logo (left cluster). */}
      <nav className="relative z-10 hidden min-w-0 flex-1 items-center md:flex">
        <div className="flex min-w-0 items-center gap-5">
          {pathname?.startsWith("/checkout") ? null : <CompleteOrderRailDynamic />}
          <ul className="flex items-center gap-5 shrink-0">
            {renderNavList(navItems)}
            {role === "producer" && (
              <li>
                <Link
                  href="/producer"
                  className={cn(
                    "font-semibold text-base uppercase transition-colors duration-200",
                    pathname === "/producer" || pathname?.startsWith("/producer/")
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
                    "font-semibold text-base uppercase transition-colors duration-200",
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
      </nav>

      {/* Right cluster: picker · profile · cart. */}
      <nav className="relative z-10 flex gap-2 justify-end items-center">
        <div className="hidden shrink-0 md:block">
          <HeaderShoppingContext />
        </div>
        <ProfileIcon
          className="hidden md:flex"
          label={t("common.profile")}
          showLabel={false}
        />
        <CartModalDynamic />
      </nav>
    </header>
  );
}
