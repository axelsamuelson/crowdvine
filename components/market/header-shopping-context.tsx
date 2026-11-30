"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Globe } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslations } from "@/lib/hooks/use-translations";
import {
  countryLabel,
  SEEDED_COUNTRIES,
} from "@/lib/market/country-registry";
import {
  countryMenuLabel,
  displayCurrencyForCountry,
  formatDesktopPickerTrigger,
  formatMobileContextRow,
  type ShoppingContextLocale,
} from "@/lib/market/shopping-context-label";
import {
  PICKER_COUNTRIES_LEFT,
  PICKER_COUNTRIES_RIGHT,
} from "@/lib/nav/mobile-menu-v4";
import { alternateLanguagePath } from "@/lib/i18n/localized-paths";
import { translate } from "@/lib/i18n/messages";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import {
  readGeoCountryCookie,
  readShipToCookie,
} from "@/lib/market/ship-to-client";
import { cn } from "@/lib/utils";

export const WINE_ZONE_SETTINGS_PATH = "/settings/zone";

export type ShoppingContextMenuVariant = "header" | "footer";

export interface HeaderShoppingContextProps {
  className?: string;
  variant?: ShoppingContextMenuVariant;
  placement?: "header" | "drawer";
}

const RULE = "border-[#0A0A0A]";

function useSurfaceLocale(): ShoppingContextLocale {
  const pathname = usePathname();
  const { context } = useTranslations();
  return (
    localeFromShopPath(pathname || "") ??
    (context.locale === "en" ? "en" : "sv")
  );
}

function deliveryPhrase(locale: ShoppingContextLocale, countryCode: string): string {
  return translate(locale, "shopping.shipTo", {
    country: countryLabel(countryCode, locale),
  });
}

function chooseCountry(countryCode: string) {
  void fetch("/api/ship-to", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ countryCode }),
  }).then(() => window.location.reload());
}

function useShipGeo() {
  const [ship, setShip] = useState<string | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  useEffect(() => {
    setShip(readShipToCookie());
    setGeo(readGeoCountryCookie());
  }, []);
  return ship ?? geo ?? "SE";
}

/**
 * Desktop v4 picker: closed "Sverige · SEK ⌄" (gray, mixed case).
 * Open: ~460px panel under header, right-aligned — LEVERERA TILL | SPRÅK.
 */
function ShoppingContextPicker({ className }: { className?: string }) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** Fixed panel: top = header bottom edge; right aligned to trigger. */
  const [panelPos, setPanelPos] = useState({ top: 0, right: 0 });
  const { t } = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const appLocale = useSurfaceLocale();
  const code = useShipGeo();
  const currencyCode = displayCurrencyForCountry(code);

  useLayoutEffect(() => {
    if (!open) return;
    function syncPos() {
      const trigger = triggerRef.current;
      const header = document.querySelector("header");
      if (!trigger || !header) return;
      setPanelPos({
        top: header.getBoundingClientRect().bottom,
        right: window.innerWidth - trigger.getBoundingClientRect().right,
      });
    }
    syncPos();
    window.addEventListener("resize", syncPos);
    return () => window.removeEventListener("resize", syncPos);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const label = formatDesktopPickerTrigger({
    countryCode: code,
    currencyCode,
    locale: appLocale,
  });
  const ariaLabel = translate(appLocale, "shopping.ariaContext", {
    country: countryMenuLabel(code, appLocale),
    currency: currencyCode,
    language: appLocale === "en" ? t("shopping.english") : t("shopping.swedish"),
  });
  const footerCopy = translate(appLocale, "shopping.pricesShownForCountry", {
    currency: currencyCode,
    country: countryMenuLabel(code, appLocale),
  });

  function countryButton(countryCode: string) {
    const selected = countryCode === code;
    return (
      <button
        key={countryCode}
        type="button"
        className={cn(
          "flex h-10 w-full items-center justify-between border-b px-3 text-left text-[12px] font-semibold uppercase tracking-[0.02em]",
          RULE,
          selected
            ? "bg-foreground text-background"
            : "bg-background text-foreground hover:bg-foreground hover:text-background",
        )}
        aria-pressed={selected}
        onClick={() => {
          setOpen(false);
          triggerRef.current?.focus();
          if (countryCode !== code) chooseCountry(countryCode);
        }}
      >
        <span>{countryMenuLabel(countryCode, appLocale)}</span>
        {selected ? <span aria-hidden>✓</span> : null}
      </button>
    );
  }

  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      <button
        ref={triggerRef}
        type="button"
        data-testid="shopping-context-trigger"
        className={cn(
          "inline-flex items-center gap-1 text-sm tracking-[0.02em]",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/40",
          open
            ? "font-semibold text-foreground underline decoration-1 underline-offset-4"
            : "font-normal text-muted-foreground",
        )}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? t("nav.closeShoppingContext") : t("nav.openShoppingContext")}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{label}</span>
        <ChevronDown
          className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={ariaLabel}
          data-testid="shopping-context-panel"
          style={{ top: panelPos.top, right: panelPos.right }}
          className={cn(
            // Flush under header bottom (incl. 1px rule); top set from header rect.
            "fixed z-50 w-[460px] max-w-[min(100vw-2rem,460px)] border bg-background shadow-none",
            RULE,
          )}
        >
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)]">
            <section className={cn("border-r", RULE)}>
              <h2
                className={cn(
                  "flex h-9 items-center border-b px-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#555555]",
                  RULE,
                )}
              >
                {t("shopping.deliverTo")}
              </h2>
              <div className="grid grid-cols-2">
                <div className={cn("border-r", RULE)}>
                  {PICKER_COUNTRIES_LEFT.map(countryButton)}
                </div>
                <div>{PICKER_COUNTRIES_RIGHT.map(countryButton)}</div>
              </div>
            </section>
            <section>
              <h2
                className={cn(
                  "flex h-9 items-center border-b px-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#555555]",
                  RULE,
                )}
              >
                {t("shopping.language")}
              </h2>
              {(
                [
                  { loc: "sv" as const, label: "Svenska" },
                  { loc: "en" as const, label: "English" },
                ] as const
              ).map(({ loc, label: langLabel }) => {
                const selected = appLocale === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    className={cn(
                      "flex h-10 w-full items-center justify-between border-b px-3 text-left text-[12px] font-semibold uppercase tracking-[0.02em]",
                      RULE,
                      selected
                        ? "bg-foreground text-background"
                        : "bg-background text-foreground hover:bg-foreground hover:text-background",
                    )}
                    aria-pressed={selected}
                    onClick={() => {
                      setOpen(false);
                      triggerRef.current?.focus();
                      if (!selected) {
                        router.push(alternateLanguagePath(pathname || "/", loc));
                      }
                    }}
                  >
                    <span>{langLabel}</span>
                    {selected ? <span aria-hidden>✓</span> : null}
                  </button>
                );
              })}
            </section>
          </div>
          <p
            data-testid="shopping-context-footer"
            className={cn(
              "border-t px-3 py-2 text-[11px] leading-snug text-muted-foreground",
              RULE,
            )}
          >
            {footerCopy}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Mobile gray row that callers can use to open the land/språk panel. */
export function MobileShoppingContextRow({
  className,
  onOpen,
}: {
  className?: string;
  onOpen: () => void;
}) {
  const { t } = useTranslations();
  const appLocale = useSurfaceLocale();
  const code = useShipGeo();
  const currencyCode = displayCurrencyForCountry(code);
  const label = formatMobileContextRow({
    countryCode: code,
    currencyCode,
    languageLabel:
      appLocale === "en" ? t("shopping.english") : t("shopping.swedish"),
    locale: appLocale,
  });

  return (
    <button
      type="button"
      data-testid="mobile-shopping-context-row"
      onClick={onOpen}
      className={cn(
        "flex h-12 w-full items-center justify-between border-t border-b text-left text-[13px] font-medium text-[#555555]",
        RULE,
        className,
      )}
    >
      <span>{label}</span>
      <span aria-hidden>›</span>
    </button>
  );
}

function ZoneTriggerLabel({
  label,
  isFooter,
  showCurrency,
  currency,
  languageLabel,
}: {
  label: string;
  isFooter: boolean;
  showCurrency?: boolean;
  currency?: string;
  languageLabel?: string;
}) {
  const suffixClass = isFooter
    ? "text-background/50"
    : "text-muted-foreground tabular-nums";

  return (
    <>
      <Globe
        className={cn("shrink-0", isFooter ? "h-4 w-4" : "h-3.5 w-3.5")}
        strokeWidth={1.5}
        aria-hidden
      />
      <span>{label}</span>
      {showCurrency && currency ? (
        <span className={suffixClass}>· {currency}</span>
      ) : null}
      {languageLabel ? (
        <span className={suffixClass}>· {languageLabel}</span>
      ) : null}
    </>
  );
}

/** Footer keeps the existing soft popover (not the v4 header picker). */
function FooterZonePopover({
  label,
  className,
  currency,
}: {
  label: string;
  className?: string;
  currency?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const { context: shopping, t } = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const appLocale = useSurfaceLocale();
  const localeOptions = shopping.availableLocales;
  const activeLanguageLabel =
    appLocale === "en" ? t("shopping.english") : t("shopping.swedish");

  useEffect(() => {
    setReady(true);
  }, []);

  const triggerClass = cn(
    "inline-flex shrink-0 items-center gap-2 transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
    "text-sm text-background/70 hover:text-background focus-visible:ring-background/40",
    className,
  );

  const trigger = (
    <button
      type="button"
      className={triggerClass}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={label}
    >
      <ZoneTriggerLabel
        label={label}
        isFooter
        showCurrency
        currency={currency}
        languageLabel={activeLanguageLabel}
      />
    </button>
  );

  if (!ready) return trigger;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={10}
        className="w-[min(100vw-1.5rem,15rem)] rounded-2xl border-0 bg-popover p-4 shadow-xl ring-1 ring-border/40"
      >
        <div className="space-y-3">
          <div>
            <p className="mb-2 text-xs text-muted-foreground">
              {translate(appLocale, "shopping.shipTo", { country: "" }).trim()}
            </p>
            <div className="flex flex-wrap gap-1">
              {SEEDED_COUNTRIES.map((country) => (
                <button
                  key={country.countryCode}
                  type="button"
                  className="rounded-full border border-border px-2 py-0.5 text-xs"
                  onClick={() => {
                    setOpen(false);
                    chooseCountry(country.countryCode);
                  }}
                >
                  {countryLabel(
                    country.countryCode,
                    appLocale === "en" ? "en" : "sv",
                  )}
                </button>
              ))}
            </div>
          </div>
          {localeOptions.length > 1 ? (
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                {t("shopping.language")}
              </p>
              <div
                className="flex items-center gap-1 text-sm"
                role="group"
                aria-label={t("shopping.language")}
              >
                {localeOptions.map((loc, i) => (
                  <span key={loc} className="inline-flex items-center gap-1">
                    {i > 0 ? (
                      <span className="text-muted-foreground/40" aria-hidden>
                        /
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(alternateLanguagePath(pathname || "/", loc));
                      }}
                      className={cn(
                        "transition-colors",
                        appLocale === loc
                          ? "font-medium text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {loc === "en" ? "English" : "Svenska"}
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <Link
            href={WINE_ZONE_SETTINGS_PATH}
            prefetch={false}
            onClick={() => setOpen(false)}
            className="block text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("shopping.changeZone")}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function HeaderShoppingContext({
  className,
  variant = "header",
}: HeaderShoppingContextProps) {
  if (variant === "header") {
    return <ShoppingContextPicker className={className} />;
  }

  const { context: shopping } = useTranslations();
  const uiLocale = useSurfaceLocale();
  const code = useShipGeo();
  const label = deliveryPhrase(uiLocale, code);

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      <FooterZonePopover label={label} currency={shopping.currencyCode} />
    </div>
  );
}

export function FooterShoppingContext({
  className,
}: Pick<HeaderShoppingContextProps, "className">) {
  return <HeaderShoppingContext variant="footer" className={className} />;
}

export function HeaderShoppingContextMobile({
  className,
  onNavigate,
}: HeaderShoppingContextProps & { onNavigate?: () => void }) {
  const uiLocale = useSurfaceLocale();
  const { t } = useTranslations();
  const code = useShipGeo();
  const currencyCode = displayCurrencyForCountry(code);
  const label = formatMobileContextRow({
    countryCode: code,
    currencyCode,
    languageLabel:
      uiLocale === "en" ? t("shopping.english") : t("shopping.swedish"),
    locale: uiLocale,
  });

  return (
    <Link
      href={WINE_ZONE_SETTINGS_PATH}
      prefetch={false}
      onClick={onNavigate}
      className={cn(
        "inline-flex items-center font-medium tracking-[0.02em] text-[#555555]",
        className,
      )}
    >
      <span>{label}</span>
    </Link>
  );
}
