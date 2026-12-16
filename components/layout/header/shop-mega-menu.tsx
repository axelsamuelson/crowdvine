"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

import {
  MenuBGrapesAllView,
  MenuBProducersAllView,
} from "@/components/layout/header/menu-b-all-view";
import {
  ShopMegaColumns,
  ShopMegaImageColumn,
} from "@/components/layout/header/shop-mega-panel";
import type { MenuBDirectorySummary } from "@/lib/nav/menu-b-types";
import { useMenuDirectory } from "@/lib/hooks/use-menu-directory";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { cn } from "@/lib/utils";

const CLOSE_DELAY_MS = 200;

/**
 * Desktop shop trigger. Category anchors stay in the document while the
 * panel is closed. Visibility is CSS only.
 */
export function ShopMegaMenu({
  href,
  label,
  columns,
  imageTiles,
  active,
  submenuLabel,
}: {
  href: string;
  label: string;
  columns: readonly MegaMenuColumn[];
  imageTiles: readonly { href: string; label: string; src: string }[];
  active: boolean;
  submenuLabel: string;
  directory?: MenuBDirectorySummary | null;
}) {
  const menuId = useId();
  const pathname = usePathname();
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const locale = paths.locale === "en" ? "en" : "sv";
  const rootRef = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  const pinned = useRef(false);
  const pointerInside = useRef(false);
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [allView, setAllView] = useState<"producers" | "grapes" | null>(null);
  // Columns render only after the first open, and A–Ö lists load only when the
  // user asks for them, so neither is in the server HTML (link budget).
  const [everOpened, setEverOpened] = useState(false);
  useEffect(() => {
    if (open) setEverOpened(true);
  }, [open]);
  const { directory: lists, loading: listsLoading } = useMenuDirectory(allView != null);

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
    setAllView(null);
  }

  function syncOpen() {
    clearCloseTimer();
    if (pinned.current || pointerInside.current) {
      setOpen(true);
      return;
    }
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setAllView(null);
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
      if (allView) {
        setAllView(null);
        return;
      }
      closeNow();
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, allView]);

  useEffect(() => () => clearCloseTimer(), []);

  if (columns.length === 0) {
    return (
      <li>
        <a
          href={href}
          className={cn(
            "font-semibold text-base uppercase",
            active ? "text-foreground" : "text-foreground/50",
          )}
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

  const translate = (key: string, vars?: Record<string, string | number>) =>
    t(key, vars);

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
        pinned.current = false;
        closeNow();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (allView) {
          setAllView(null);
          return;
        }
        closeNow();
        buttonRef.current?.focus();
      }}
    >
      <a
        href={href}
        className={cn(
          "font-semibold text-base uppercase",
          active ? "text-foreground" : "text-foreground/50",
        )}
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
          pinned.current = !open;
          pointerInside.current = true;
          clearCloseTimer();
          setOpen(!open);
          if (open) setAllView(null);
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
          if (target?.closest("a[href]") && !target.closest("[data-jump]")) {
            closeNow();
          }
        }}
        className={cn(
          "fixed inset-x-0 top-[calc(var(--top-spacing)+1px)] z-40 border-y border-[#0A0A0A] bg-background",
          open ? "visible" : "invisible pointer-events-none",
        )}
      >
        {allView && !lists ? (
          <p className="px-sides py-10 text-sm text-muted-foreground" role="status">
            {listsLoading
              ? locale === "en"
                ? "Loading…"
                : "Laddar…"
              : null}
            <a
              href={
                allView === "producers"
                  ? paths.producers
                  : locale === "en"
                    ? "/wine/grapes"
                    : "/vin/druvor"
              }
              className="ml-2 underline underline-offset-4"
            >
              {allView === "producers"
                ? locale === "en"
                  ? "All producers"
                  : "Alla producenter"
                : locale === "en"
                  ? "All grapes"
                  : "Alla druvor"}
            </a>
          </p>
        ) : allView === "producers" && lists ? (
          <div id="menu-b-all-producers">
            <MenuBProducersAllView
              producers={lists.producers}
              locale={locale}
              variant="desktop"
              onClose={() => setAllView(null)}
              t={translate}
              producersPath={paths.producers}
            />
          </div>
        ) : allView === "grapes" && lists ? (
          <div id="menu-b-all-grapes">
            <MenuBGrapesAllView
              grapes={lists.grapes}
              locale={locale}
              variant="desktop"
              hasColorData={lists.hasGrapeColorData}
              onClose={() => setAllView(null)}
              t={translate}
              shopPath={paths.shop}
            />
          </div>
        ) : everOpened ? (
          <div
            className={cn(
              "grid",
              imageTiles.length > 0 && "grid-cols-[minmax(0,1fr)_16rem]",
            )}
          >
            <ShopMegaColumns
              columns={columns}
              layout="grid"
              onAllAction={(target) => setAllView(target)}
            />
            <ShopMegaImageColumn tiles={imageTiles} showImages={open} />
          </div>
        ) : null}
      </div>
    </li>
  );
}
