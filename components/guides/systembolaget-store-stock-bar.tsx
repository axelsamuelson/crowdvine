"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useSystembolagetStoreStock } from "@/components/guides/systembolaget-store-stock-context";
import {
  formatLocalStockTime,
  guideStoreStockCopy,
  selectionPlaceName,
  type StoreStockSelection,
} from "@/lib/systembolaget/guide-store-stock-ui";
import type { AppLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

type ApiStore = {
  siteId: string;
  alias: string;
  displayName: string;
  streetAddress: string;
  city: string;
  isAgent: boolean;
};

type ApiCity = {
  city: string;
  storeCount: number;
};

function storeDisplayName(store: ApiStore): string {
  const alias = store.alias.trim();
  if (alias) return alias;
  const display = store.displayName.trim();
  if (display) return display;
  return [store.streetAddress, store.city].filter(Boolean).join(", ");
}

function shouldAutofocusSearch(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 768
  );
}

/**
 * Store/city picker: full-screen sheet below md with locked top bar;
 * centered opaque modal on md and up.
 */
function StorePickerDialog({
  locale,
  open,
  onClose,
  onSelect,
}: {
  locale: AppLocale;
  open: boolean;
  onClose: () => void;
  onSelect: (selection: StoreStockSelection) => void;
}) {
  const copy = guideStoreStockCopy[locale];
  const [query, setQuery] = useState("");
  const [stores, setStores] = useState<ApiStore[]>([]);
  const [cities, setCities] = useState<ApiCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (shouldAutofocusSearch()) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const trimmed = query.trim();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (trimmed) params.set("q", trimmed);
        const res = await fetch(
          `/api/systembolaget/stores${params.toString() ? `?${params}` : ""}`,
          { signal: controller.signal, headers: { Accept: "application/json" } },
        );
        if (!res.ok) {
          setUnavailable(true);
          setStores([]);
          setCities([]);
          return;
        }
        const body = (await res.json()) as {
          stores?: ApiStore[];
          cities?: ApiCity[];
          unavailable?: boolean;
        };
        if (body.unavailable) {
          setUnavailable(true);
          setStores([]);
          setCities([]);
          return;
        }
        setUnavailable(false);
        setStores(Array.isArray(body.stores) ? body.stores : []);
        setCities(
          !trimmed && Array.isArray(body.cities) ? body.cities : [],
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setUnavailable(true);
        setStores([]);
        setCities([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, trimmed ? 200 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const filteredStores = useMemo(() => {
    // Prefer physical stores in the list; keep agents if they match search.
    return stores.filter((s) => !s.isAgent || query.trim().length > 0);
  }, [stores, query]);

  if (!mounted || !open) return null;

  return createPortal(
    <>
      <button
        type="button"
        aria-label={copy.closePicker}
        className="fixed inset-0 z-50 cursor-default bg-foreground/45"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={copy.pickerHeading}
        className={cn(
          // Mobile: opaque full-screen sheet (locks title + search in view)
          "fixed inset-0 z-50 flex h-[100dvh] flex-col bg-background",
          // Desktop: centered opaque panel
          "md:inset-auto md:left-1/2 md:top-1/2 md:h-auto md:max-h-[min(70vh,520px)] md:w-full md:max-w-[460px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-md md:border md:border-border md:shadow-md",
        )}
      >
        <div className="shrink-0 border-b border-border px-4 pb-3 pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="min-w-0 text-base font-semibold text-foreground">
              {copy.pickerHeading}
            </h2>
            <button
              type="button"
              aria-label={copy.closePicker}
              className="shrink-0 rounded-md px-2 py-1 text-xl leading-none text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              onClick={onClose}
            >
              ×
            </button>
          </div>

          <div className="relative">
            <label className="sr-only" htmlFor={searchId}>
              {copy.searchPlaceholder}
            </label>
            <input
              ref={inputRef}
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              autoComplete="off"
              enterKeyHint="search"
              className={cn(
                // text-base (16px) prevents iOS Safari auto-zoom on focus
                "h-11 w-full rounded-md border border-border bg-background px-3 text-base text-foreground placeholder:text-muted-foreground",
                "[&::-webkit-search-cancel-button]:appearance-none",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
                query ? "pr-10" : null,
              )}
            />
            {query ? (
              <button
                type="button"
                aria-label={copy.clearSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-lg leading-none text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                ×
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[env(safe-area-inset-bottom)] pt-3">
          {unavailable ? (
            <p className="px-1 text-sm text-muted-foreground">
              {copy.errorRetry}
            </p>
          ) : null}

          {!query.trim() && cities.length > 0 ? (
            <div className="mb-5">
              <p className="px-1 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                {copy.popularCities}
              </p>
              <ul className="mt-2 list-none space-y-0.5 p-0">
                {cities.slice(0, 12).map((city) => (
                  <li key={city.city}>
                    <button
                      type="button"
                      className="flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-2.5 text-left text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                      onClick={() =>
                        onSelect({
                          type: "city",
                          city: city.city,
                          storeCount: city.storeCount,
                        })
                      }
                    >
                      <span className="min-w-0 overflow-clip font-medium">
                        {city.city}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                        {copy.allStores(city.storeCount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {loading && filteredStores.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">
              {locale === "sv" ? "Hämtar…" : "Loading…"}
            </p>
          ) : null}

          {filteredStores.length > 0 ? (
            <ul className="list-none space-y-0.5 p-0">
              {filteredStores.slice(0, 40).map((store) => {
                const name = storeDisplayName(store);
                const secondary = [store.streetAddress, store.city]
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li key={store.siteId}>
                    <button
                      type="button"
                      className="flex w-full min-w-0 flex-col gap-0.5 rounded-md px-2 py-2.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                      onClick={() =>
                        onSelect({
                          type: "store",
                          storeId: store.siteId,
                          name,
                        })
                      }
                    >
                      <span className="min-w-0 overflow-clip text-sm font-medium text-foreground">
                        {name}
                      </span>
                      {secondary ? (
                        <span className="min-w-0 overflow-clip text-xs text-muted-foreground">
                          {secondary}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {!loading &&
          !unavailable &&
          query.trim() &&
          filteredStores.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">
              {locale === "sv" ? "Inga träffar." : "No matches."}
            </p>
          ) : null}
        </div>
      </div>
    </>,
    document.body,
  );
}

/**
 * Toggle bar for "Visa lager i butik" (Inès §12.4–12.5, §12.8).
 * OFF: switch + label only. ON: selection chip, change link, updated time,
 * in-stock filter, and error row on failure.
 */
export function SystembolagetStoreStockBar({ className }: { className?: string }) {
  const {
    locale,
    enabled,
    selection,
    inStockOnly,
    pickerOpen,
    setPickerOpen,
    stock,
    setEnabled,
    setSelection,
    setInStockOnly,
    retry,
  } = useSystembolagetStoreStock();
  const copy = guideStoreStockCopy[locale];
  const switchId = useId();
  const filterId = useId();

  const updatedLabel =
    stock.status === "ready"
      ? copy.stockUpdated(formatLocalStockTime(stock.fetchedAt, locale))
      : null;

  const onState = enabled && selection != null;

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "relative rounded-md border border-border bg-card px-3",
          onState ? "py-3" : "flex h-14 items-center",
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <button
              id={switchId}
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={copy.switchLabel}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
                enabled ? "bg-foreground" : "bg-muted",
              )}
              onClick={() => setEnabled(!enabled)}
            >
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none block size-5 rounded-full bg-background shadow-sm transition-transform",
                  enabled ? "translate-x-[22px]" : "translate-x-0.5",
                )}
              />
            </button>
            <label
              htmlFor={switchId}
              className="cursor-pointer text-sm font-medium text-foreground"
              onClick={(e) => {
                e.preventDefault();
                setEnabled(!enabled);
              }}
            >
              {copy.switchLabel}
            </label>
          </div>

          {onState ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span className="min-w-0 font-medium text-foreground">
                {selectionPlaceName(selection)}
              </span>
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                onClick={() => setPickerOpen(true)}
              >
                {copy.change}
              </button>
              {updatedLabel ? (
                <>
                  <span aria-hidden className="text-muted-foreground">
                    ·
                  </span>
                  <span>{updatedLabel}</span>
                </>
              ) : stock.status === "loading" ? (
                <>
                  <span aria-hidden className="text-muted-foreground">
                    ·
                  </span>
                  <span>{locale === "sv" ? "Hämtar lager…" : "Loading stock…"}</span>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        {onState ? (
          <div className="mt-3 flex items-center gap-3 border-t border-border pt-3">
            <button
              id={filterId}
              type="button"
              role="switch"
              aria-checked={inStockOnly}
              aria-label={copy.inStockOnly}
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
                inStockOnly ? "bg-foreground" : "bg-muted",
              )}
              onClick={() => setInStockOnly(!inStockOnly)}
            >
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform",
                  inStockOnly ? "translate-x-[16px]" : "translate-x-0.5",
                )}
              />
            </button>
            <label
              htmlFor={filterId}
              className="cursor-pointer text-sm text-foreground"
              onClick={(e) => {
                e.preventDefault();
                setInStockOnly(!inStockOnly);
              }}
            >
              {copy.inStockOnly}
            </label>
          </div>
        ) : null}
      </div>

      {onState && stock.status === "error" ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {locale === "sv" ? (
            <>
              Lagret kunde inte hämtas just nu.{" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                onClick={retry}
              >
                Försök igen
              </button>
              .
            </>
          ) : (
            <>
              Store stock couldn&apos;t be loaded right now.{" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                onClick={retry}
              >
                Try again
              </button>
              .
            </>
          )}
        </p>
      ) : null}

      <StorePickerDialog
        locale={locale}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(next) => setSelection(next)}
      />
    </div>
  );
}
