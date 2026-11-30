"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ShopLinks } from "@/components/layout/shop-links";
import { SidebarLinks } from "@/components/layout/sidebar/product-sidebar-links";
import { useMobileMenu } from "@/components/layout/header/mobile-menu-context";
import { Factory } from "lucide-react";
import { useUserRole } from "@/lib/hooks/use-user-role";
import { usePortalAccess } from "@/lib/hooks/use-portal-access";
import { useAdminStatus } from "@/lib/hooks/use-admin-status";
import { PortalToggle } from "./portal-toggle";
import { Shield } from "lucide-react";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import type { ShopNavLink } from "@/lib/nav/shop-submenu";
import { ShopMegaColumns } from "./shop-mega-panel";
import { HeaderShoppingContext } from "@/components/market/header-shopping-context";
import { cn } from "@/lib/utils";

/** Same 1px black rule as mega / mobile level-2 (no light-gray zebra remnant). */
const PACT_RULE = "border-[#0A0A0A]";

/** PACT mobile nav row — desktop header uppercase nav + Inès tokens. */
const PACT_NAV_ROW = cn(
  "flex h-14 w-full items-center border-t text-[15px] font-medium uppercase tracking-[0.02em] text-[#0A0A0A] active:bg-[rgba(10,10,10,0.04)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/70 focus-visible:ring-offset-4 focus-visible:ring-offset-foreground/20",
  PACT_RULE,
);

const PACT_NAV_CURRENT = "underline decoration-1 underline-offset-4";

const PACT_NAV_SECONDARY = cn(
  "flex h-14 w-full items-center border-t text-[15px] font-medium uppercase tracking-[0.02em] text-[#737373] active:bg-[rgba(10,10,10,0.04)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/70 focus-visible:ring-offset-4 focus-visible:ring-offset-foreground/20",
  PACT_RULE,
);

function isNavCurrent(pathname: string | null, href: string, homeHref: string) {
  if (!pathname) return false;
  if (href === homeHref) return pathname === homeHref;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileMenu({
  popularCollections,
  shopLinks,
  shopColumns,
  isDirtywineSite,
}: {
  popularCollections: { handle: string; title: string }[];
  shopLinks: readonly ShopNavLink[];
  shopColumns: readonly MegaMenuColumn[];
  isDirtywineSite: boolean;
}) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const { isOpen, openMobileMenu, closeMobileMenu } = useMobileMenu();
  const shopPanelId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const shopButtonRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const [showScrollFade, setShowScrollFade] = useState(false);
  // Dirty Wine: omit Profil / Om oss / Guider (PACT-only; guides 301 → CORS).
  // PACT order (Inès): Hem, Butik, Guider, Om oss, Profil.
  const navItems = isDirtywineSite
    ? [
        { href: paths.shop, label: t("common.shop") },
        { href: paths.home, label: t("common.home") },
      ]
    : [
        { href: paths.home, label: t("common.home") },
        // Same label as desktop header (Alla naturviner / All natural wines); footer keeps common.shop.
        { href: paths.shop, label: t("nav.shopAll") },
        { href: paths.guides, label: t("common.guides") },
        { href: paths.about, label: t("common.about") },
        { href: "/profile", label: t("common.profile") },
      ];
  const pathname = usePathname();
  const { role } = useUserRole();
  const { showPortalToggle } = usePortalAccess();
  const { isAdmin } = useAdminStatus();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        closeMobileMenu();
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, closeMobileMenu]);

  useEffect(() => {
    closeMobileMenu();
    setShopOpen(false);
  }, [pathname, closeMobileMenu]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (shopOpen) {
        setShopOpen(false);
        shopButtonRef.current?.focus();
        return;
      }
      closeMobileMenu();
      menuButtonRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, shopOpen, closeMobileMenu]);

  useLayoutEffect(() => {
    if (!isOpen || isDirtywineSite) return;
    const footer = footerRef.current;
    if (!footer) return;
    const measure = () => setFooterHeight(footer.getBoundingClientRect().height);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(footer);
    return () => ro.disconnect();
  }, [isOpen, isDirtywineSite, showPortalToggle]);

  useEffect(() => {
    if (!isOpen || isDirtywineSite) {
      setShowScrollFade(false);
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    const updateFade = () => {
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollFade(remaining > 4);
    };
    updateFade();
    el.addEventListener("scroll", updateFade, { passive: true });
    window.addEventListener("resize", updateFade);
    return () => {
      el.removeEventListener("scroll", updateFade);
      window.removeEventListener("resize", updateFade);
    };
  }, [isOpen, isDirtywineSite, footerHeight, popularCollections.length]);

  const pactShell = !isDirtywineSite;

  return (
    <>
      <Button
        ref={menuButtonRef}
        onClick={() => (isOpen ? closeMobileMenu() : openMobileMenu())}
        aria-expanded={isOpen}
        aria-label={isOpen ? t("common.closeMenu") : t("common.openMenu")}
        variant="secondary"
        size="sm"
        // Match cart trigger corner radius on mobile (rounded-sm, not pill).
        // Dirtywine: sentence case "Meny"; PACT keeps uppercase "MENU".
        className={
          isDirtywineSite
            ? "rounded-sm normal-case md:hidden"
            : "rounded-sm uppercase md:hidden"
        }
      >
        {t("common.menu")}
      </Button>

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] bg-foreground/30 transition-opacity duration-300",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={closeMobileMenu}
        aria-hidden="true"
      />

      {isDirtywineSite ? (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] flex w-full p-modal-sides transition-transform duration-300 md:w-[400px]",
            isOpen ? "translate-x-0" : "pointer-events-none -translate-x-full",
          )}
          aria-hidden={!isOpen}
          inert={!isOpen ? true : undefined}
        >
          <div className="relative flex w-full flex-col overflow-hidden rounded bg-muted p-3 md:p-4">
            <div className="mb-10 flex items-center justify-between pl-2">
              <p className="text-2xl font-semibold text-foreground">
                {t("common.menu")}
              </p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                data-testid="mobile-menu-close"
                aria-label={t("common.closeMenu")}
                onClick={closeMobileMenu}
                className="h-11 min-h-11 min-w-[56px] px-3 text-[15px] font-medium text-[#0A0A0A] hover:bg-transparent hover:text-[#0A0A0A]"
              >
                {t("common.close")}
              </Button>
            </div>

            {showPortalToggle && (
              <div className="mb-4 pl-2">
                <PortalToggle showPortalToggle={true} />
              </div>
            )}

            <div className="mx-[-0.75rem] flex-1 overflow-y-auto px-3 md:mx-[-1rem] md:px-4">
              <nav className="mb-10 grid grid-cols-2 gap-x-6 gap-y-4">
                {role === "producer" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={closeMobileMenu}
                    className="justify-start uppercase bg-background/50"
                    asChild
                  >
                    <Link href="/producer" prefetch>
                      <Factory className="mr-2 h-4 w-4" />
                      {t("nav.producer")}
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={closeMobileMenu}
                    className="justify-start uppercase bg-background/50"
                    asChild
                  >
                    <Link href="/admin" prefetch>
                      <Shield className="mr-2 h-4 w-4" />
                      {t("nav.admin")}
                    </Link>
                  </Button>
                )}
                {navItems.map((item) => (
                  <Button
                    key={item.href}
                    size="sm"
                    variant="secondary"
                    onClick={closeMobileMenu}
                    className="justify-start uppercase bg-background/50"
                    asChild
                  >
                    <Link href={item.href} prefetch>
                      {item.label}
                    </Link>
                  </Button>
                ))}
              </nav>

              <div className="mb-10">
                <ShopLinks
                  label={t("home.popularProducers")}
                  locale={paths.locale}
                  limit={10}
                  collections={popularCollections}
                  onLinkClick={closeMobileMenu}
                />
              </div>
            </div>

            <div className="mt-auto border-t border-gray-200/50 pt-6">
              <div className="mb-4">
                <p className="text-sm italic leading-tight opacity-50">
                  {t("home.tagline")}
                </p>
              </div>
              <SidebarLinks className="w-full gap-2" />
            </div>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] flex w-full flex-col border-y border-[#0A0A0A] bg-background transition-transform duration-300",
            isOpen ? "translate-x-0" : "pointer-events-none -translate-x-full",
          )}
          aria-hidden={!isOpen}
          inert={!isOpen ? true : undefined}
          data-testid="mobile-menu-panel-pact"
        >
          <div className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-end border-b border-[#0A0A0A] bg-background px-4">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid="mobile-menu-close"
              aria-label={t("common.closeMenu")}
              onClick={closeMobileMenu}
              className="h-11 min-h-11 min-w-[56px] px-3 text-[15px] font-medium uppercase tracking-[0.02em] text-[#0A0A0A] hover:bg-transparent hover:text-[#0A0A0A]"
            >
              {t("common.close")}
            </Button>
          </div>

          {showPortalToggle && (
            <div className={cn("shrink-0 border-b px-4 py-3", PACT_RULE)}>
              <PortalToggle showPortalToggle={true} />
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <div
              ref={scrollRef}
              className="h-full overflow-y-auto px-4"
              style={{ paddingBottom: Math.max(footerHeight, 1) }}
            >
              <nav
                className="mb-0 flex flex-col"
                data-testid="mobile-menu-nav-pact"
              >
                {navItems.map((item) => {
                  const current = isNavCurrent(
                    pathname,
                    item.href,
                    paths.home,
                  );
                  if (item.href === paths.shop && shopColumns.length > 0) {
                    return (
                      <div key={item.href}>
                        <button
                          ref={shopButtonRef}
                          type="button"
                          aria-expanded={shopOpen}
                          aria-controls={shopPanelId}
                          onClick={() => setShopOpen(true)}
                          className={cn(
                            PACT_NAV_ROW,
                            "justify-between gap-3 pr-1",
                            current && PACT_NAV_CURRENT,
                          )}
                        >
                          <span>{item.label}</span>
                          <span aria-hidden className="text-base leading-none text-[#0A0A0A]">
                            ›
                          </span>
                        </button>
                      </div>
                    );
                  }
                  if (item.href === paths.shop) {
                    return (
                      <div key={item.href}>
                        <a
                          href={item.href}
                          onClick={closeMobileMenu}
                          aria-current={current ? "page" : undefined}
                          className={cn(
                            PACT_NAV_ROW,
                            current && PACT_NAV_CURRENT,
                          )}
                        >
                          {item.label}
                        </a>
                        {shopLinks.length > 0 ? (
                          <ul>
                            {shopLinks.map((link) => (
                              <li key={link.href}>
                                <a
                                  href={link.href}
                                  onClick={closeMobileMenu}
                                  className={cn(
                                    "flex h-11 w-full items-center border-t pl-4 text-[13px] font-medium uppercase tracking-[0.02em] text-[#0A0A0A]",
                                    PACT_RULE,
                                  )}
                                >
                                  {link.label}
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      onClick={closeMobileMenu}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        PACT_NAV_ROW,
                        current && PACT_NAV_CURRENT,
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                {(isAdmin || role === "producer") && (
                  <div
                    className={cn("mt-6 flex flex-col border-b", PACT_RULE)}
                    data-testid="mobile-menu-nav-admin"
                  >
                    {isAdmin ? (
                      <Link
                        href="/admin"
                        prefetch
                        onClick={closeMobileMenu}
                        className={PACT_NAV_SECONDARY}
                      >
                        {t("nav.admin")}
                      </Link>
                    ) : null}
                    {role === "producer" ? (
                      <Link
                        href="/producer"
                        prefetch
                        onClick={closeMobileMenu}
                        className={PACT_NAV_SECONDARY}
                      >
                        {t("nav.producer")}
                      </Link>
                    ) : null}
                  </div>
                )}
              </nav>

              <div className="mb-10 mt-10">
                <ShopLinks
                  label={t("home.popularProducers")}
                  locale={paths.locale}
                  limit={10}
                  collections={popularCollections}
                  onLinkClick={closeMobileMenu}
                  labelClassName="text-[13px] font-medium uppercase tracking-[0.04em] text-[#737373] md:text-[13px]"
                  listClassName="mt-0 flex flex-col gap-0"
                  linkClassName="flex h-10 items-center text-[17px] font-normal text-[#0A0A0A] no-underline hover:no-underline"
                />
              </div>

              {/* Del B: picker in the scroll flow (above footer) so the open panel expands inline. */}
              <div
                className="mb-6 border-t pt-4"
                data-testid="mobile-menu-shopping-context"
              >
                <HeaderShoppingContext className="w-full" placement="drawer" />
              </div>
            </div>

            {showScrollFade ? (
              <div
                data-testid="mobile-menu-scroll-fade"
                aria-hidden
                className="pointer-events-none absolute inset-x-0 z-10 h-16 bg-gradient-to-t from-background to-transparent"
                style={{ bottom: footerHeight }}
              />
            ) : null}
          </div>

          <div
            ref={footerRef}
            className={cn(
              "absolute inset-x-0 bottom-0 z-20 border-t bg-background px-4 pt-6 pb-4",
              PACT_RULE,
            )}
          >
            <div className="mb-4">
              <p className="text-[14px] font-normal leading-tight text-[#737373]">
                {t("home.tagline")}
              </p>
            </div>
            <SidebarLinks className="w-full gap-2" />
          </div>
        </div>
      )}

      {shopColumns.length > 0 && pactShell ? (
        <div
          id={shopPanelId}
          className={cn(
            "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[65] flex flex-col border-y border-[#0A0A0A] bg-background",
            shopOpen ? "visible" : "invisible pointer-events-none",
          )}
        >
          <button
            type="button"
            className={cn(
              PACT_NAV_ROW,
              "sticky top-0 z-10 shrink-0 border-b border-[#0A0A0A] bg-background px-4",
            )}
            onClick={() => {
              setShopOpen(false);
              shopButtonRef.current?.focus();
            }}
          >
            {t("common.back")}
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ShopMegaColumns columns={shopColumns} layout="stack" />
          </div>
        </div>
      ) : null}
    </>
  );
}
