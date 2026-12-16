"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ShopLinks } from "@/components/layout/shop-links";
import { SidebarLinks } from "@/components/layout/sidebar/product-sidebar-links";
import { useMobileMenu } from "@/components/layout/header/mobile-menu-context";
import { useUserRole } from "@/lib/hooks/use-user-role";
import { usePortalAccess } from "@/lib/hooks/use-portal-access";
import { useAdminStatus } from "@/lib/hooks/use-admin-status";
import { PortalToggle } from "./portal-toggle";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import type { ShopNavLink } from "@/lib/nav/shop-submenu";
import { ShopMegaColumns } from "./shop-mega-panel";
import { MobileShoppingContextRow } from "@/components/market/header-shopping-context";
import {
  BOX_PATH,
  stylePlpLinks,
  mobileGrapeLinks,
  mobileRegionLinks,
  splitTrailingParenGroup,
  PICKER_COUNTRIES_LEFT,
  PICKER_COUNTRIES_RIGHT,
} from "@/lib/nav/mobile-menu-v4";
import type { MenuBDirectorySummary } from "@/lib/nav/menu-b-types";
import { useMenuDirectory } from "@/lib/hooks/use-menu-directory";
import {
  MenuBGrapesAllView,
  MenuBProducersAllView,
} from "@/components/layout/header/menu-b-all-view";
import {
  countryMenuLabel,
  displayCurrencyForCountry,
  shoppingPricesFootnote,
} from "@/lib/market/shopping-context-label";
import { alternateLanguagePath } from "@/lib/i18n/localized-paths";
import { translate } from "@/lib/i18n/messages";
import { chooseShipToCountry } from "@/lib/market/choose-ship-to-country";
import {
  readGeoCountryCookie,
  readShipToCookie,
} from "@/lib/market/ship-to-client";
import { cn } from "@/lib/utils";

function RegionLinkLabel({ label }: { label: string }) {
  const parts = splitTrailingParenGroup(label);
  if (!parts) return <>{label}</>;
  return (
    <>
      {parts.lead}
      <span className="whitespace-nowrap">{parts.paren}</span>
    </>
  );
}

const PACT_RULE = "border-[#0A0A0A]";

const LABEL =
  "mb-1 mt-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#555555]";

const ROW_LG = cn(
  "flex min-h-14 w-full items-center justify-between border-t text-[22px] font-semibold uppercase tracking-[0.02em] text-[#0A0A0A]",
  PACT_RULE,
);

const ROW_SM = cn(
  "flex h-12 w-full items-center justify-between border-t text-[13px] font-semibold uppercase tracking-[0.02em] text-[#0A0A0A]",
  PACT_RULE,
);

const SUB_TITLE =
  "px-4 pt-4 text-[28px] font-semibold uppercase leading-tight tracking-[0.02em] text-[#0A0A0A]";

type PactPanel =
  | "root"
  | "style"
  | "region"
  | "grape"
  | "producers"
  | "all-producers"
  | "all-grapes"
  | "locale";

/**
 * Stable module-level shell. Must not be declared inside MobileMenu — a new
 * component identity each render remounts children and resets A–Ö filter state
 * when the heading count updates via onVisibleCountChange.
 */
function SubpageShell({
  id,
  title,
  children,
  active,
  backLabel,
  onBack,
  zClass = "z-[65]",
  lazy = false,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
  active: boolean;
  backLabel: string;
  onBack: () => void;
  zClass?: string;
  /** Render children only after the panel has been opened (keeps links out of SSR). */
  lazy?: boolean;
}) {
  const [opened, setOpened] = useState(active);
  useEffect(() => {
    if (active) setOpened(true);
  }, [active]);
  const showChildren = !lazy || opened;
  return (
    <div
      id={id}
      data-testid={`mobile-menu-panel-${id}`}
      className={cn(
        "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] flex flex-col border-y border-[#0A0A0A] bg-background",
        zClass,
        active ? "visible" : "invisible pointer-events-none",
      )}
      aria-hidden={!active}
    >
      <button
        type="button"
        className={cn(ROW_SM, "sticky top-0 z-10 shrink-0 border-b bg-background px-4")}
        onClick={onBack}
      >
        <span>‹ {backLabel}</span>
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <h2 className={SUB_TITLE}>{title}</h2>
        <div className="mx-4 mt-2 h-[3px] bg-[#0A0A0A]" aria-hidden />
        {showChildren ? children : null}
      </div>
    </div>
  );
}

export function MobileMenu({
  popularCollections,
  shopLinks,
  shopColumns,
  menuDirectory = null,
  isDirtywineSite,
}: {
  popularCollections: { handle: string; title: string }[];
  shopLinks: readonly ShopNavLink[];
  shopColumns: readonly MegaMenuColumn[];
  menuDirectory?: MenuBDirectorySummary | null;
  isDirtywineSite: boolean;
}) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const { isOpen, openMobileMenu, closeMobileMenu } = useMobileMenu();
  const shopPanelId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const shopButtonRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [pactPanel, setPactPanel] = useState<PactPanel>("root");
  const [showScrollFade, setShowScrollFade] = useState(false);
  const [ship, setShip] = useState<string | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  const [visibleProducerCount, setVisibleProducerCount] = useState<
    number | null
  >(null);
  const [visibleGrapeCount, setVisibleGrapeCount] = useState<number | null>(
    null,
  );

  const dirtyNavItems = [
    { href: paths.shop, label: t("common.shop") },
    { href: paths.home, label: t("common.home") },
  ];

  const pathname = usePathname();
  const router = useRouter();
  const { role } = useUserRole();
  const { showPortalToggle } = usePortalAccess();
  const { isAdmin } = useAdminStatus();
  const locale = paths.locale === "en" ? "en" : "sv";
  const styleLinks = stylePlpLinks(locale);
  const regionLinks = mobileRegionLinks(shopColumns);
  const grapeLinks = mobileGrapeLinks(shopColumns);
  const producerLinks = popularCollections
    .filter((c) => c.handle !== "wine-boxes")
    .slice(0, 7);
  const { directory: menuLists, loading: menuListsLoading } = useMenuDirectory(
    pactPanel === "all-grapes" || pactPanel === "all-producers",
  );
  const grapeCount = menuDirectory?.grapeCount ?? grapeLinks.length;
  const grapeHeadingCount = visibleGrapeCount ?? grapeCount;
  const producerCount = menuDirectory?.producerCount ?? producerLinks.length;
  const producerHeadingCount = visibleProducerCount ?? producerCount;
  const regionCount = menuDirectory?.regionCount ?? 0;
  const countryCode = ship ?? geo ?? "SE";
  const currencyCode = displayCurrencyForCountry(countryCode);

  useEffect(() => {
    setShip(readShipToCookie());
    setGeo(readGeoCountryCookie());
  }, []);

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
    setPactPanel("root");
  }, [pathname, closeMobileMenu]);

  useEffect(() => {
    if (!isOpen) {
      setPactPanel("root");
      setShopOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (!isDirtywineSite && (pactPanel === "all-producers" || pactPanel === "all-grapes")) {
        setPactPanel(pactPanel === "all-producers" ? "producers" : "grape");
        return;
      }
      if (!isDirtywineSite && pactPanel !== "root") {
        setPactPanel("root");
        return;
      }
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
  }, [isOpen, shopOpen, closeMobileMenu, isDirtywineSite, pactPanel]);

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
  }, [isOpen, isDirtywineSite, popularCollections.length, pactPanel]);

  const pactShell = !isDirtywineSite;

  function openPanel(panel: PactPanel) {
    setPactPanel(panel);
  }

  function backToRoot() {
    setPactPanel("root");
    menuButtonRef.current?.focus();
  }

  const tVars = (key: string, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
  const backLabelDefault = t("common.back");

  return (
    <>
      {pactShell ? (
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => (isOpen ? closeMobileMenu() : openMobileMenu())}
          aria-expanded={isOpen}
          aria-label={isOpen ? t("common.closeMenu") : t("common.openMenu")}
          data-testid={isOpen ? "mobile-menu-close" : "mobile-menu-open"}
          className={cn(
            // Text only — no fill, blur, or hover plate; keyboard focus ring kept.
            "inline-flex h-11 min-h-11 min-w-[56px] items-center justify-center rounded-sm px-1",
            "bg-transparent text-sm font-semibold uppercase text-foreground shadow-none",
            "hover:bg-transparent focus-visible:outline-none",
            "focus-visible:ring-1 focus-visible:ring-foreground/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            "md:hidden",
          )}
        >
          {isOpen ? t("common.close") : t("common.menu")}
        </button>
      ) : (
        <Button
          ref={menuButtonRef}
          onClick={() => (isOpen ? closeMobileMenu() : openMobileMenu())}
          aria-expanded={isOpen}
          aria-label={isOpen ? t("common.closeMenu") : t("common.openMenu")}
          data-testid={isOpen ? "mobile-menu-close" : "mobile-menu-open"}
          variant="secondary"
          size="sm"
          className="h-11 min-h-11 min-w-[56px] rounded-sm normal-case md:hidden"
        >
          {isOpen ? t("common.close") : t("common.menu")}
        </Button>
      )}

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] bg-foreground/30 transition-opacity duration-300",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={closeMobileMenu}
        aria-hidden="true"
      />

      {/* SSR-visible Stil + producer anchors (CSS-hidden when drawer closed). */}
      {pactShell ? (
        <nav
          data-testid="mobile-menu-ssr-links"
          className="sr-only"
          aria-hidden="true"
        >
          {styleLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {t(link.labelKey)}
            </a>
          ))}
          <a href={paths.shop}>{t("nav.shopAll")}</a>
          <a href={locale === "en" ? "/wine/grapes" : "/vin/druvor"}>
            {t("nav.allGrapes")}
          </a>
          <a href={paths.producers}>{t("nav.allProducers")}</a>
          <a href={BOX_PATH[locale]}>{t("nav.boxes")}</a>
          <a href={paths.guides}>{t("nav.guides")}</a>
          <a href={paths.about}>{t("common.about")}</a>
        </nav>
      ) : null}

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
              >
                {t("common.close")}
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <nav className="mb-8 flex flex-col gap-2">
                {dirtyNavItems.map((item) => (
                  <Button
                    key={item.href}
                    size="sm"
                    variant="ghost"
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
          {showPortalToggle && (
            <div className={cn("shrink-0 border-b px-4 py-3", PACT_RULE)}>
              <PortalToggle showPortalToggle={true} />
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <div
              ref={scrollRef}
              className="h-full overflow-y-auto px-4 pb-8"
            >
              <nav
                className="mb-0 flex flex-col"
                data-testid="mobile-menu-nav-pact"
              >
                <a
                  href={paths.shop}
                  onClick={closeMobileMenu}
                  className={ROW_LG}
                >
                  <span>{t("nav.shopAll")}</span>
                  <span aria-hidden>→</span>
                </a>
                <a
                  href={BOX_PATH[locale]}
                  onClick={closeMobileMenu}
                  className={ROW_LG}
                >
                  <span>{t("nav.boxes")}</span>
                  <span aria-hidden>→</span>
                </a>
                <button
                  type="button"
                  className={ROW_LG}
                  aria-expanded={pactPanel === "style"}
                  onClick={() => openPanel("style")}
                >
                  <span>{t("nav.style")}</span>
                  <span aria-hidden>›</span>
                </button>
                <button
                  type="button"
                  className={ROW_LG}
                  aria-expanded={pactPanel === "region"}
                  onClick={() => openPanel("region")}
                >
                  <span>{t("nav.region")}</span>
                  <span aria-hidden>›</span>
                </button>
                <button
                  type="button"
                  className={ROW_LG}
                  aria-expanded={pactPanel === "grape"}
                  onClick={() => openPanel("grape")}
                >
                  <span>{t("nav.grape")}</span>
                  <span aria-hidden>›</span>
                </button>
                <button
                  type="button"
                  className={ROW_LG}
                  aria-expanded={pactPanel === "producers"}
                  onClick={() => openPanel("producers")}
                >
                  <span>{t("nav.producers")}</span>
                  <span aria-hidden>›</span>
                </button>

                <p className={LABEL}>{t("nav.more")}</p>
                <a
                  href={paths.guides}
                  onClick={closeMobileMenu}
                  className={ROW_SM}
                >
                  <span>{t("nav.guides")}</span>
                </a>
                <a
                  href={paths.about}
                  onClick={closeMobileMenu}
                  className={ROW_SM}
                >
                  <span>{t("common.about")}</span>
                </a>
                <a
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={ROW_SM}
                >
                  <span>{t("common.profile")}</span>
                </a>
                {/* Contact only under Profil (Axel); not in the old sticky footer. */}
                <div className={cn("flex justify-between border-t pt-[18px] text-xs text-[#737373]", PACT_RULE)}>
                  <a href="mailto:customer@pactwines.com">customer@pactwines.com</a>
                  <a
                    href="https://www.instagram.com/pactwines/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("nav.instagram")}
                  </a>
                </div>

                {(isAdmin || role === "producer") && (
                  <div className={cn("mt-6 flex flex-col border-b", PACT_RULE)}>
                    {isAdmin ? (
                      <Link
                        href="/admin"
                        prefetch
                        onClick={closeMobileMenu}
                        className={ROW_SM}
                      >
                        {t("nav.admin")}
                      </Link>
                    ) : null}
                    {role === "producer" ? (
                      <Link
                        href="/producer"
                        prefetch
                        onClick={closeMobileMenu}
                        className={ROW_SM}
                      >
                        {t("nav.producer")}
                      </Link>
                    ) : null}
                  </div>
                )}
              </nav>
            </div>

            {showScrollFade ? (
              <div
                data-testid="mobile-menu-scroll-fade"
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-background to-transparent"
              />
            ) : null}
          </div>

          {/* Prototype `.locbar`: always visible without scroll. */}
          <div
            className={cn(
              "shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)]",
              PACT_RULE,
            )}
            data-testid="mobile-menu-locbar"
          >
            <MobileShoppingContextRow
              className="h-[52px] border-t-0 border-b-0 px-4"
              onOpen={() => openPanel("locale")}
            />
          </div>
        </div>
      )}

      {/* Dirty Wine legacy shop stack */}
      {shopLinks.length > 0 && isDirtywineSite ? (
        <div
          id={shopPanelId}
          className={cn(
            "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[65] flex flex-col border-y border-[#0A0A0A] bg-background",
            shopOpen ? "visible" : "invisible pointer-events-none",
          )}
        >
          <button
            ref={shopButtonRef}
            type="button"
            className={cn(ROW_SM, "sticky top-0 z-10 shrink-0 border-b bg-background px-4")}
            onClick={() => setShopOpen(false)}
          >
            {t("common.back")}
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ShopMegaColumns columns={shopColumns} layout="stack" />
          </div>
        </div>
      ) : null}

      {pactShell ? (
        <>
          <SubpageShell
            id="style"
            title={t("nav.style")}
            active={isOpen && pactPanel === "style"}
            backLabel={backLabelDefault}
            onBack={backToRoot}
          >
            <ul className="px-4 pb-8">
              {styleLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={closeMobileMenu}
                    className={cn(ROW_LG, "border-t-0 border-b")}
                  >
                    <span>{t(link.labelKey)}</span>
                    <span aria-hidden>→</span>
                  </a>
                </li>
              ))}
            </ul>
          </SubpageShell>

          <SubpageShell
            id="region"
            title={t("nav.region")}
            active={isOpen && pactPanel === "region"}
            backLabel={backLabelDefault}
            onBack={backToRoot}
          >
            <ul className="px-4 pb-8">
              {regionLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={closeMobileMenu}
                    className={cn(ROW_LG, "border-t-0 border-b")}
                  >
                    <span>
                      <RegionLinkLabel label={link.label} />
                    </span>
                    <span aria-hidden>→</span>
                  </a>
                </li>
              ))}
            </ul>
          </SubpageShell>

          <SubpageShell
            id="grape"
            title={t("nav.grape")}
            active={isOpen && pactPanel === "grape"}
            lazy
            backLabel={backLabelDefault}
            onBack={backToRoot}
          >
            <ul className="px-4 pb-8">
              {grapeLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={closeMobileMenu}
                    className={cn(ROW_LG, "border-t-0 border-b")}
                  >
                    <span>{link.label}</span>
                    <span aria-hidden>→</span>
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className={cn(ROW_LG, "min-h-[68px] border-t-0 border-b text-left")}
                  onClick={() => openPanel("all-grapes")}
                >
                  <span className="flex flex-col gap-1 py-1.5">
                    <span>{t("nav.allGrapes")}</span>
                    <span className="text-xs font-normal normal-case tracking-[0.02em] text-[#6b6b6b]">
                      {tVars("nav.allGrapesCount", { count: grapeCount })}
                    </span>
                  </span>
                  <span aria-hidden className="text-2xl">›</span>
                </button>
              </li>
            </ul>
          </SubpageShell>

          <SubpageShell
            id="producers"
            title={t("nav.producers")}
            active={isOpen && pactPanel === "producers"}
            lazy
            backLabel={backLabelDefault}
            onBack={backToRoot}
          >
            <ul className="px-4 pb-8">
              {producerLinks.map((p) => (
                <li key={p.handle}>
                  <a
                    href={paths.shopCollection(p.handle)}
                    onClick={closeMobileMenu}
                    className={cn(ROW_LG, "border-t-0 border-b")}
                  >
                    <span>{p.title}</span>
                    <span aria-hidden>→</span>
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className={cn(ROW_LG, "min-h-[68px] border-t-0 border-b text-left")}
                  onClick={() => openPanel("all-producers")}
                >
                  <span className="flex flex-col gap-1 py-1.5">
                    <span>{t("nav.allProducers")}</span>
                    <span className="text-xs font-normal normal-case tracking-[0.02em] text-[#6b6b6b]">
                      {tVars("nav.allProducersCount", {
                        count: producerCount,
                        regions: regionCount,
                      })}
                    </span>
                  </span>
                  <span aria-hidden className="text-2xl">›</span>
                </button>
              </li>
            </ul>
          </SubpageShell>

          <SubpageShell
            id="all-grapes"
            title={
              <>
                {t("nav.allGrapes")}{" "}
                <span
                  className="ml-2 font-medium text-[#8a8a8a]"
                  data-testid="menu-b-grape-visible-count"
                >
                  {grapeHeadingCount}
                </span>
              </>
            }
            active={isOpen && pactPanel === "all-grapes"}
            backLabel={t("nav.grape")}
            onBack={() => openPanel("grape")}
            zClass="z-[70]"
          >
            {menuLists ? (
              <MenuBGrapesAllView
                grapes={menuLists.grapes}
                locale={locale}
                variant="mobile"
                hasColorData={menuLists.hasGrapeColorData}
                onClose={() => openPanel("grape")}
                t={tVars}
                shopPath={paths.shop}
                onVisibleCountChange={setVisibleGrapeCount}
              />
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground" role="status">
                {menuListsLoading ? (locale === "en" ? "Loading…" : "Laddar…") : null}{" "}
                <a href={(locale === "en" ? "/wine/grapes" : "/vin/druvor")} className="underline underline-offset-4">
                  {t("nav.allGrapes")}
                </a>
              </p>
            )}
          </SubpageShell>

          <SubpageShell
            id="all-producers"
            title={
              <>
                {t("nav.allProducers")}{" "}
                <span
                  className="ml-2 font-medium text-[#8a8a8a]"
                  data-testid="menu-b-producer-visible-count"
                >
                  {producerHeadingCount}
                </span>
              </>
            }
            active={isOpen && pactPanel === "all-producers"}
            backLabel={t("nav.producers")}
            onBack={() => openPanel("producers")}
            zClass="z-[70]"
          >
            {menuLists ? (
              <MenuBProducersAllView
                producers={menuLists.producers}
                locale={locale}
                variant="mobile"
                onClose={() => openPanel("producers")}
                t={tVars}
                producersPath={paths.producers}
                onVisibleCountChange={setVisibleProducerCount}
              />
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground" role="status">
                {menuListsLoading ? (locale === "en" ? "Loading…" : "Laddar…") : null}{" "}
                <a href={paths.producers} className="underline underline-offset-4">
                  {t("nav.allProducers")}
                </a>
              </p>
            )}
          </SubpageShell>

          <SubpageShell
            id="locale"
            title={t("shopping.landAndLanguage")}
            active={isOpen && pactPanel === "locale"}
            backLabel={backLabelDefault}
            onBack={backToRoot}
          >
            <div className="px-4 pb-10">
              <p className={cn(LABEL, "mt-0")}>{t("shopping.deliverTo")}</p>
              <p className="mb-3 text-[12px] text-foreground/70">
                {shoppingPricesFootnote(locale, countryCode, "selected")}
              </p>
              {/* Closed grid: left/right/top outer + border-b on cells (incl. bottom). */}
              <div className={cn("grid grid-cols-2 border-l border-r border-t", PACT_RULE)}>
                <div className={cn("border-r", PACT_RULE)}>
                  {PICKER_COUNTRIES_LEFT.map((cc) => {
                    const selected = cc === countryCode;
                    return (
                      <button
                        key={cc}
                        type="button"
                        className={cn(
                          "flex h-12 w-full items-center justify-between border-b px-3 text-left text-[13px] font-semibold uppercase",
                          PACT_RULE,
                          selected
                            ? "bg-foreground text-background"
                            : "bg-background text-foreground",
                        )}
                        aria-pressed={selected}
                        onClick={() => {
                          if (cc !== countryCode) {
                            void chooseShipToCountry(cc, pathname || "/");
                          }
                        }}
                      >
                        <span>{countryMenuLabel(cc, locale)}</span>
                        {selected ? <span aria-hidden>✓</span> : null}
                      </button>
                    );
                  })}
                </div>
                <div>
                  {PICKER_COUNTRIES_RIGHT.map((cc) => {
                    const selected = cc === countryCode;
                    return (
                      <button
                        key={cc}
                        type="button"
                        className={cn(
                          "flex h-12 w-full items-center justify-between border-b px-3 text-left text-[13px] font-semibold uppercase",
                          PACT_RULE,
                          selected
                            ? "bg-foreground text-background"
                            : "bg-background text-foreground",
                        )}
                        aria-pressed={selected}
                        onClick={() => {
                          if (cc !== countryCode) {
                            void chooseShipToCountry(cc, pathname || "/");
                          }
                        }}
                      >
                        <span>{countryMenuLabel(cc, locale)}</span>
                        {selected ? <span aria-hidden>✓</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className={LABEL}>{t("shopping.language")}</p>
              <div className={cn("grid grid-cols-2 border-l border-r border-t", PACT_RULE)}>
                {(
                  [
                    { loc: "sv" as const, label: "Svenska" },
                    { loc: "en" as const, label: "English" },
                  ] as const
                ).map(({ loc, label }, index) => {
                  const selected = locale === loc;
                  return (
                    <button
                      key={loc}
                      type="button"
                      className={cn(
                        "flex h-12 w-full items-center justify-between border-b px-3 text-left text-[13px] font-semibold uppercase",
                        PACT_RULE,
                        index === 0 && "border-r",
                        selected
                          ? "bg-foreground text-background"
                          : "bg-background text-foreground",
                      )}
                      aria-pressed={selected}
                      onClick={() => {
                        if (!selected) {
                          router.push(
                            alternateLanguagePath(pathname || "/", loc),
                          );
                        }
                      }}
                    >
                      <span>{label}</span>
                      {selected ? <span aria-hidden>✓</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </SubpageShell>
        </>
      ) : null}
    </>
  );
}
