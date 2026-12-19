"use client";

import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { useMobileMenu } from "@/components/layout/header/mobile-menu-context";
import { DIRTYWINE_CONTACT_EMAIL, DIRTYWINE_LEGAL_ADDRESS_DEFAULT } from "@/lib/b2b/brand";
import { B2BModeProvider } from "@/lib/context/b2b-mode-context";
import type { SiteLogos } from "@/lib/context/site-logo-provider";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { usePortalAccess } from "@/lib/hooks/use-portal-access";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  dirtyWineMenuColumns,
  dirtyWineMenuLabel,
  emptyDirtyWineMenu,
  type DirtyWineMenu,
  type DirtyWineMenuLink,
} from "@/lib/nav/dirtywine-menu";
import { cn } from "@/lib/utils";
import { createClient } from "@/utils/supabase/client";
import { CartModalDynamic } from "./cart-modal-dynamic";
import { CompleteOrderRailDynamic } from "./complete-order-rail-dynamic";
import { LogoSvg } from "./logo-svg";
import { PortalToggle } from "./portal-toggle";
import { ProfileIcon } from "./profile-icon";
import { ShopMegaColumns } from "./shop-mega-panel";

const CLOSE_DELAY_MS = 200;
const PACT_RULE = "border-[#0A0A0A]";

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

const NAV_LINK =
  "font-semibold text-base uppercase transition-colors duration-200";

function SubpageShell({
  id,
  title,
  children,
  active,
  backLabel,
  onBack,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
  active: boolean;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div
      id={id}
      data-testid={`dirtywine-menu-panel-${id}`}
      className={cn(
        "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[65] flex flex-col border-y border-[#0A0A0A] bg-background",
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
        {children}
      </div>
    </div>
  );
}

function SortimentMenu({
  href,
  label,
  menu,
  locale,
  active,
  submenuLabel,
}: {
  href: string;
  label: string;
  menu: DirtyWineMenu;
  locale: AppLocale;
  active: boolean;
  submenuLabel: string;
}) {
  const columns = dirtyWineMenuColumns(menu, locale);
  const menuId = useId();
  const pathname = usePathname();
  const rootRef = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  const pinned = useRef(false);
  const pointerInside = useRef(false);
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);

  function clearCloseTimer() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function closeNow() {
    clearCloseTimer();
    pinned.current = false;
    pointerInside.current = false;
    setOpen(false);
  }

  function syncOpen() {
    clearCloseTimer();
    if (pinned.current || pointerInside.current) {
      setOpen(true);
      return;
    }
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
    }, CLOSE_DELAY_MS);
  }

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    closeNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const root = rootRef.current;
      const target = event.target as HTMLElement | null;
      if (!root || !target) return;
      if (target.closest('[data-testid="shop-mega-scrim"]')) return;
      if (root.contains(target)) return;
      closeNow();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeNow();
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  if (columns.length === 0) {
    return (
      <li>
        <a
          href={href}
          className={cn(NAV_LINK, active ? "text-foreground" : "text-foreground/50")}
        >
          {label}
        </a>
      </li>
    );
  }

  const scrim =
    open && portalReady
      ? createPortal(
          <div
            data-testid="shop-mega-scrim"
            aria-hidden
            className="fixed inset-x-0 bottom-0 top-[calc(var(--top-spacing)+1px)] z-30 bg-[rgba(0,0,0,0.35)]"
            onClick={closeNow}
          />,
          document.body,
        )
      : null;

  return (
    <li
      ref={rootRef}
      className="relative"
      data-mega-open={open ? "true" : "false"}
      onMouseEnter={() => {
        pointerInside.current = true;
        syncOpen();
      }}
      onMouseLeave={() => {
        pointerInside.current = false;
        if (!pinned.current) syncOpen();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        closeNow();
        buttonRef.current?.focus();
      }}
    >
      <a
        href={href}
        className={cn(NAV_LINK, active ? "text-foreground" : "text-foreground/50")}
      >
        {label}
      </a>
      <button
        ref={buttonRef}
        type="button"
        className="ml-0.5 inline-flex size-6 items-center justify-center align-middle text-foreground/50"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={submenuLabel}
        onClick={() => {
          const next = !open;
          pinned.current = next;
          pointerInside.current = true;
          clearCloseTimer();
          setOpen(next);
        }}
      >
        <ChevronDown className="size-3.5" aria-hidden />
      </button>
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-full z-40 h-24 w-full",
          open ? "" : "pointer-events-none",
        )}
      />
      {scrim}
      <div
        id={menuId}
        onClick={(event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest("a[href]")) closeNow();
        }}
        className={cn(
          "fixed inset-x-0 top-[calc(var(--top-spacing)+1px)] z-40 border-y border-[#0A0A0A] bg-background",
          open ? "visible" : "invisible pointer-events-none",
        )}
      >
        <ShopMegaColumns columns={columns} layout="grid" />
      </div>
    </li>
  );
}

function MenuLinkRow({
  href,
  label,
  onClick,
}: {
  href: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <a href={href} onClick={onClick} className={ROW_LG}>
      <span>{label}</span>
      <span aria-hidden>→</span>
    </a>
  );
}

function AccountRow({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslations();
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (mounted) setAuthed(!!data.user);
      })
      .catch(() => {
        if (mounted) setAuthed(false);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(!!session?.user);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <MenuLinkRow
      href={authed ? "/profile" : "/log-in"}
      label={authed ? t("auth.myAccount") : t("auth.signIn")}
      onClick={onNavigate}
    />
  );
}

function DirtyWineMobileMenu({
  menu,
  locale,
}: {
  menu: DirtyWineMenu;
  locale: AppLocale;
}) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const pathname = usePathname();
  const { isOpen, openMobileMenu, closeMobileMenu } = useMobileMenu();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"root" | "type" | "producers">("root");
  const columns = dirtyWineMenuColumns(menu, locale);
  const typeColumn = columns.find((column) => column.id === "colour");
  const allWines = typeColumn?.links[0];
  const inStock = typeColumn?.links.find((link) => link.href.includes("lager=1"));
  const copy =
    locale === "en"
      ? { type: "Type", producers: "Producers" }
      : { type: "Typ", producers: "Producenter" };

  useEffect(() => {
    closeMobileMenu();
    setPanel("root");
  }, [pathname, closeMobileMenu]);

  useEffect(() => {
    if (!isOpen) setPanel("root");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (panel !== "root") {
        setPanel("root");
        return;
      }
      closeMobileMenu();
      menuButtonRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, panel, closeMobileMenu]);

  function linkRows(links: readonly { href: string; label: string }[]) {
    return (
      <ul className="px-4 pb-8">
        {links.map((link) => (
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
      </ul>
    );
  }

  const producerRows: DirtyWineMenuLink[] = menu.producers;

  return (
    <>
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => (isOpen ? closeMobileMenu() : openMobileMenu())}
        aria-expanded={isOpen}
        aria-label={isOpen ? t("common.closeMenu") : t("common.openMenu")}
        data-testid={isOpen ? "mobile-menu-close" : "mobile-menu-open"}
        className={cn(
          "inline-flex h-11 min-h-11 min-w-[56px] items-center justify-center rounded-sm px-1",
          "bg-transparent text-sm font-semibold uppercase text-foreground shadow-none",
          "hover:bg-transparent focus-visible:outline-none",
          "focus-visible:ring-1 focus-visible:ring-foreground/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "md:hidden",
        )}
      >
        {isOpen ? t("common.close") : t("common.menu")}
      </button>

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] bg-foreground/30 transition-opacity duration-300",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={closeMobileMenu}
        aria-hidden="true"
      />

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-[var(--top-spacing)] z-[60] flex w-full flex-col border-y border-[#0A0A0A] bg-background transition-transform duration-300",
          isOpen ? "translate-x-0" : "pointer-events-none -translate-x-full",
        )}
        aria-hidden={!isOpen}
        inert={!isOpen ? true : undefined}
        data-testid="dirtywine-mobile-menu"
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
          <nav className="mb-0 flex flex-col" data-testid="dirtywine-mobile-nav">
            {allWines ? (
              <MenuLinkRow
                href={allWines.href}
                label={allWines.label}
                onClick={closeMobileMenu}
              />
            ) : null}
            {inStock ? (
              <MenuLinkRow
                href={inStock.href}
                label={inStock.label}
                onClick={closeMobileMenu}
              />
            ) : null}
            {menu.colours.length > 0 ? (
              <button
                type="button"
                className={ROW_LG}
                aria-expanded={panel === "type"}
                onClick={() => setPanel("type")}
              >
                <span>{copy.type}</span>
                <span aria-hidden>›</span>
              </button>
            ) : null}
            {producerRows.length > 0 ? (
              <button
                type="button"
                className={ROW_LG}
                aria-expanded={panel === "producers"}
                onClick={() => setPanel("producers")}
              >
                <span>{copy.producers}</span>
                <span aria-hidden>›</span>
              </button>
            ) : null}
            <MenuLinkRow
              href={paths.home}
              label={t("common.home")}
              onClick={closeMobileMenu}
            />
            <AccountRow onNavigate={closeMobileMenu} />
            <div
              className={cn(
                "flex flex-col gap-1 border-t pt-[18px] text-xs text-[#737373]",
                PACT_RULE,
              )}
            >
              <a href={`mailto:${DIRTYWINE_CONTACT_EMAIL}`}>{DIRTYWINE_CONTACT_EMAIL}</a>
              <span>{DIRTYWINE_LEGAL_ADDRESS_DEFAULT}</span>
            </div>
          </nav>
        </div>
      </div>

      <SubpageShell
        id="type"
        title={copy.type}
        active={isOpen && panel === "type"}
        backLabel={t("common.back")}
        onBack={() => setPanel("root")}
      >
        {linkRows(
          menu.colours.map((colour) => ({
            href: colour.href,
            label: dirtyWineMenuLabel(colour.label, colour.count),
          })),
        )}
      </SubpageShell>
      <SubpageShell
        id="producers"
        title={copy.producers}
        active={isOpen && panel === "producers"}
        backLabel={t("common.back")}
        onBack={() => setPanel("root")}
      >
        {linkRows(
          producerRows.map((producer) => ({
            href: producer.href,
            label: dirtyWineMenuLabel(producer.label, producer.count),
          })),
        )}
      </SubpageShell>
    </>
  );
}

function DirtyWineHeaderBar({
  menu,
  locale,
  initialLogos,
}: {
  menu: DirtyWineMenu;
  locale: AppLocale;
  initialLogos?: SiteLogos;
}) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const pathname = usePathname();
  const { showPortalToggle } = usePortalAccess();
  const shopActive =
    pathname === paths.shop || pathname?.startsWith(`${paths.shop}/`);
  const assortmentLabel = locale === "en" ? "Assortment" : "Sortiment";

  return (
    <header
      data-testid="dirtywine-header"
      className="fixed top-0 left-0 z-50 box-border grid h-[var(--top-spacing)] w-full grid-cols-3 items-center border-b border-border/40 bg-background px-sides md:flex md:items-center md:justify-between md:gap-10 xl:gap-12"
    >
      <div className="relative z-[60] block flex-none md:hidden">
        <DirtyWineMobileMenu menu={menu} locale={locale} />
      </div>

      <a
        href={paths.home}
        aria-label={locale === "en" ? "Dirty Wine home" : "Dirty Wine hem"}
        className="relative z-[70] flex shrink-0 justify-center md:justify-start"
      >
        <LogoSvg className="h-8 w-auto md:h-10" initialLogos={initialLogos} />
      </a>

      <nav className="relative z-10 hidden min-w-0 flex-1 items-center md:flex">
        <div className="flex min-w-0 items-center gap-5">
          {pathname?.startsWith("/checkout") ? null : <CompleteOrderRailDynamic />}
          <ul className="flex shrink-0 items-center gap-5">
            <SortimentMenu
              href={paths.shop}
              label={assortmentLabel}
              menu={menu}
              locale={locale}
              active={!!shopActive}
              submenuLabel={t("nav.shopSubmenu")}
            />
          </ul>
          {showPortalToggle ? (
            <PortalToggle showPortalToggle className="ml-2 shrink-0" />
          ) : null}
        </div>
      </nav>

      <nav className="relative z-10 flex items-center justify-end gap-2">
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

export function DirtyWineHeader({
  menu,
  locale,
  initialLogos,
}: {
  menu: DirtyWineMenu;
  locale: AppLocale;
  initialLogos?: SiteLogos;
}) {
  const { context } = useTranslations();
  const pathLocale: AppLocale = context.locale === "en" ? "en" : "sv";
  const [liveMenu, setLiveMenu] = useState(menu);
  const [liveLocale, setLiveLocale] = useState(locale);

  useEffect(() => {
    setLiveMenu(menu);
    setLiveLocale(locale);
  }, [menu, locale]);

  useEffect(() => {
    if (pathLocale === liveLocale) return;
    let cancelled = false;
    fetch(`/api/dw/menu?locale=${pathLocale}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DirtyWineMenu | null) => {
        if (cancelled || !data || typeof data.total !== "number") return;
        setLiveMenu(data);
        setLiveLocale(pathLocale);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathLocale, liveLocale]);

  return (
    <B2BModeProvider isB2B>
      <DirtyWineHeaderBar
        menu={liveMenu}
        locale={liveLocale}
        initialLogos={initialLogos}
      />
    </B2BModeProvider>
  );
}

/** Cart, checkout, account: host is known on the client before paint. */
export function DirtyWineHeaderFromHost() {
  const { context } = useTranslations();
  const locale: AppLocale = context.locale === "en" ? "en" : "sv";
  const [menu, setMenu] = useState<DirtyWineMenu | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/dw/menu?locale=${locale}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DirtyWineMenu | null) => {
        if (!cancelled && data && typeof data.total === "number") setMenu(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locale]);

  return (
    <DirtyWineHeader menu={menu ?? emptyDirtyWineMenu()} locale={locale} />
  );
}
