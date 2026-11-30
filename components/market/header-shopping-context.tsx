"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Globe } from "lucide-react";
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
  displayCurrencyForCountry,
  formatShoppingContextLabel,
  type ShoppingContextLocale,
} from "@/lib/market/shopping-context-label";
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
  /** Drawer placement opens the panel upward so it stays on-screen. */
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

function optionClass(selected: boolean) {
  return cn(
    "flex h-11 w-full items-center border-b px-4 text-left text-[13px] font-semibold uppercase tracking-[0.02em]",
    RULE,
    selected
      ? "bg-foreground text-background"
      : "bg-background text-foreground hover:bg-foreground hover:text-background",
  );
}

/**
 * Del B picker: closed "SE · SEK · SV" (no pill / globe).
 * Open panel: LAND / VALUTA / SPRÅK with black 1px rules; selected = black fill.
 * Currency is display-only via resolveDisplayCurrencyCode (today always SEK).
 */
function ShoppingContextPicker({
  className,
  placement = "header",
}: {
  className?: string;
  placement?: "header" | "drawer";
}) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [ship, setShip] = useState<string | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  const { t } = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const appLocale = useSurfaceLocale();

  useEffect(() => {
    setShip(readShipToCookie());
    setGeo(readGeoCountryCookie());
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    // Desktop: click-outside closes the absolute panel.
    // Drawer: panel is inline in the scroll flow — only Escape / toggle closes.
    if (placement !== "drawer") {
      function onPointerDown(event: PointerEvent) {
        const target = event.target as Node | null;
        if (!target) return;
        if (panelRef.current?.contains(target)) return;
        if (triggerRef.current?.contains(target)) return;
        setOpen(false);
      }
      document.addEventListener("pointerdown", onPointerDown);
      return () => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointerDown);
      };
    }
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open, placement]);

  const code = ship ?? geo ?? "SE";
  const currencyCode = displayCurrencyForCountry(code);
  const label = formatShoppingContextLabel({
    countryCode: code,
    currencyCode,
    locale: appLocale,
  });
  const ariaLabel = translate(appLocale, "shopping.ariaContext", {
    country: countryLabel(code, appLocale),
    currency: currencyCode,
    language: appLocale === "en" ? t("shopping.english") : t("shopping.swedish"),
  });

  const isDrawer = placement === "drawer";

  useEffect(() => {
    if (!open || !isDrawer) return;
    // Keep the expanded inline panel fully in the drawer scroll viewport.
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, isDrawer]);

  return (
    <div
      className={cn(
        isDrawer ? "flex w-full flex-col" : "relative inline-flex shrink-0",
        className,
      )}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid="shopping-context-trigger"
        className={cn(
          "inline-flex items-center font-semibold uppercase tracking-[0.02em] text-foreground",
          "text-sm md:text-base",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/40",
          open && "underline decoration-1 underline-offset-4",
        )}
        aria-haspopup={isDrawer ? "true" : "dialog"}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={ariaLabel}
          data-testid="shopping-context-panel"
          className={cn(
            "border bg-background shadow-none",
            RULE,
            isDrawer
              ? // Inline in the drawer scroll flow — full width, never absolute.
                "relative mt-3 w-full"
              : "absolute right-0 top-full z-50 mt-2 w-[min(100vw-2rem,16rem)]",
          )}
        >
          <section>
            <h2
              className={cn(
                "flex h-10 items-center border-b bg-background px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground",
                RULE,
              )}
            >
              {t("shopping.country")}
            </h2>
            <ul>
              {SEEDED_COUNTRIES.map((country) => {
                const selected = country.countryCode === code;
                return (
                  <li key={country.countryCode}>
                    <button
                      type="button"
                      className={optionClass(selected)}
                      aria-pressed={selected}
                      onClick={() => {
                        setOpen(false);
                        triggerRef.current?.focus();
                        if (country.countryCode !== code) {
                          chooseCountry(country.countryCode);
                        }
                      }}
                    >
                      {countryLabel(
                        country.countryCode,
                        appLocale === "en" ? "en" : "sv",
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h2
              className={cn(
                "flex h-10 items-center border-b bg-background px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground",
                RULE,
              )}
            >
              {t("shopping.currency")}
            </h2>
            {/* Currency is derived from country — not separately choosable. */}
            <div
              className={cn(
                "flex h-11 w-full items-center border-b px-4 text-[13px] font-semibold uppercase tracking-[0.02em]",
                RULE,
                "cursor-default bg-foreground text-background",
              )}
              aria-live="polite"
              data-testid="shopping-context-currency"
            >
              {currencyCode}
            </div>
          </section>

          <section>
            <h2
              className={cn(
                "flex h-10 items-center border-b bg-background px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground",
                RULE,
              )}
            >
              {t("shopping.language")}
            </h2>
            <ul>
              {(
                [
                  { loc: "sv" as const, label: "Svenska" },
                  { loc: "en" as const, label: "English" },
                ] as const
              ).map(({ loc, label: langLabel }) => {
                const selected = appLocale === loc;
                return (
                  <li key={loc}>
                    <button
                      type="button"
                      className={optionClass(selected)}
                      aria-pressed={selected}
                      onClick={() => {
                        setOpen(false);
                        triggerRef.current?.focus();
                        if (!selected) {
                          router.push(
                            alternateLanguagePath(pathname || "/", loc),
                          );
                        }
                      }}
                    >
                      {langLabel}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          {/* No "Byt land" row — LAND already switches ship-to; /settings/zone is a separate address page. */}
        </div>
      ) : null}
    </div>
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

/** Footer keeps the existing soft popover (not the Del B header picker). */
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
  placement = "header",
}: HeaderShoppingContextProps) {
  if (variant === "header") {
    return (
      <ShoppingContextPicker className={className} placement={placement} />
    );
  }

  const { context: shopping } = useTranslations();
  const uiLocale = useSurfaceLocale();
  const [ship, setShip] = useState<string | null>(null);
  const [geo, setGeo] = useState<string | null>(null);

  useEffect(() => {
    setShip(readShipToCookie());
    setGeo(readGeoCountryCookie());
  }, []);

  const code = ship ?? geo ?? "SE";
  const label = deliveryPhrase(uiLocale, code);

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      <FooterZonePopover
        label={label}
        currency={shopping.currencyCode}
      />
    </div>
  );
}

/** Localization control for the site footer (all breakpoints). */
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
  const [ship, setShip] = useState<string | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  useEffect(() => {
    setShip(readShipToCookie());
    setGeo(readGeoCountryCookie());
  }, []);
  const code = ship ?? geo ?? "SE";
  const currencyCode = displayCurrencyForCountry(code);
  const label = formatShoppingContextLabel({
    countryCode: code,
    currencyCode,
    locale: uiLocale,
  });

  return (
    <Link
      href={WINE_ZONE_SETTINGS_PATH}
      prefetch={false}
      onClick={onNavigate}
      className={cn(
        "inline-flex items-center font-semibold uppercase tracking-[0.02em] text-foreground",
        className,
      )}
    >
      <span>{label}</span>
    </Link>
  );
}
