"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  chunkProductNumbers,
  formatGuideStockLabel,
  isGuideWineInStock,
  PACT_SB_STOCK_STORAGE_KEY,
  parsePactSbStockStorage,
  serializePactSbStockStorage,
  type GuideStockLabelResult,
  type GuideStockLabelVariant,
  type GuideStoreStockItem,
  type PactSbStockStorage,
  type StoreStockSelection,
} from "@/lib/systembolaget/guide-store-stock-ui";
import type { AppLocale } from "@/lib/i18n/locale";

type StockFetchState =
  | { status: "idle" }
  | { status: "loading" }
  | {
      status: "ready";
      items: Record<string, GuideStoreStockItem | null>;
      fetchedAt: string;
      storeCount: number | null;
      mode: "store" | "city";
    }
  | { status: "error" };

type StoreStockContextValue = {
  locale: AppLocale;
  enabled: boolean;
  selection: StoreStockSelection | null;
  inStockOnly: boolean;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  stock: StockFetchState;
  /** Toggle the main switch. Opening ON without selection opens the picker. */
  setEnabled: (next: boolean) => void;
  setSelection: (selection: StoreStockSelection | null) => void;
  setInStockOnly: (next: boolean) => void;
  retry: () => void;
  /** Label for a wine when stock is ready; keyed by `product_id`. */
  getLabel: (
    productId: string | null | undefined,
    variant: GuideStockLabelVariant,
  ) => GuideStockLabelResult | null;
  /** In-stock check keyed by `product_id`. */
  isInStock: (productId: string | null | undefined) => boolean;
  placeName: string | null;
};

const StoreStockContext = createContext<StoreStockContextValue | null>(null);

function readStorage(): PactSbStockStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return parsePactSbStockStorage(
      window.localStorage.getItem(PACT_SB_STOCK_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

function writeStorage(value: PactSbStockStorage): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PACT_SB_STOCK_STORAGE_KEY,
      serializePactSbStockStorage(value),
    );
  } catch {
    // Quota / private mode — ignore.
  }
}

function selectionKey(selection: StoreStockSelection | null): string {
  if (!selection) return "";
  if (selection.type === "store") return `store:${selection.storeId}`;
  return `city:${selection.city}`;
}

async function fetchStockBatches(
  productIds: readonly string[],
  selection: StoreStockSelection,
  signal: AbortSignal,
): Promise<{
  items: Record<string, GuideStoreStockItem | null>;
  fetchedAt: string;
  storeCount: number | null;
  mode: "store" | "city";
}> {
  const chunks = chunkProductNumbers(productIds);
  if (chunks.length === 0) {
    return {
      items: {},
      fetchedAt: new Date().toISOString(),
      storeCount: selection.type === "city" ? selection.storeCount : null,
      mode: selection.type,
    };
  }

  const results = await Promise.all(
    chunks.map(async (chunk) => {
      const params = new URLSearchParams();
      // Must be systembolaget_products.product_id — not product_number.
      params.set("productIds", chunk.join(","));
      if (selection.type === "store") {
        params.set("storeId", selection.storeId);
      } else {
        params.set("city", selection.city);
      }

      const res = await fetch(`/api/systembolaget/stock?${params.toString()}`, {
        signal,
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        throw new Error("stock_unavailable");
      }

      const body = (await res.json()) as {
        mode?: "store" | "city" | "stores";
        fetchedAt?: string;
        storeCount?: number;
        items?: Record<string, GuideStoreStockItem | null>;
        unavailable?: boolean;
      };

      if (body.unavailable) {
        throw new Error("stock_unavailable");
      }

      return body;
    }),
  );

  const merged: Record<string, GuideStoreStockItem | null> = {};
  let fetchedAt = new Date().toISOString();
  let storeCount: number | null =
    selection.type === "city" ? selection.storeCount : null;
  let mode: "store" | "city" = selection.type;

  for (const body of results) {
    if (typeof body.fetchedAt === "string") fetchedAt = body.fetchedAt;
    if (typeof body.storeCount === "number") storeCount = body.storeCount;
    if (body.mode === "store" || body.mode === "city") mode = body.mode;
    if (body.items) {
      for (const [id, item] of Object.entries(body.items)) {
        merged[id] = item;
      }
    }
  }

  return { items: merged, fetchedAt, storeCount, mode };
}

export function SystembolagetStoreStockProvider({
  locale,
  productIds,
  children,
}: {
  locale: AppLocale;
  /** `systembolaget_products.product_id` values (not article numbers). */
  productIds: readonly string[];
  children: ReactNode;
}) {
  const [enabled, setEnabledState] = useState(false);
  const [selection, setSelectionState] = useState<StoreStockSelection | null>(
    null,
  );
  const [inStockOnly, setInStockOnly] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [stock, setStock] = useState<StockFetchState>({ status: "idle" });
  const [retryNonce, setRetryNonce] = useState(0);
  const productKey = productIds.join(",");

  // Hydrate from localStorage once; sync across tabs via storage events.
  useEffect(() => {
    const stored = readStorage();
    if (stored) {
      setEnabledState(stored.enabled && stored.selection != null);
      setSelectionState(stored.selection);
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== PACT_SB_STOCK_STORAGE_KEY) return;
      const next = parsePactSbStockStorage(event.newValue);
      if (!next) {
        setEnabledState(false);
        setSelectionState(null);
        setInStockOnly(false);
        setStock({ status: "idle" });
        return;
      }
      setEnabledState(next.enabled && next.selection != null);
      setSelectionState(next.selection);
      if (!next.enabled) {
        setInStockOnly(false);
        setStock({ status: "idle" });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback(
    (nextEnabled: boolean, nextSelection: StoreStockSelection | null) => {
      writeStorage({
        enabled: nextEnabled && nextSelection != null,
        selection: nextSelection,
      });
    },
    [],
  );

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!next) {
        setEnabledState(false);
        setInStockOnly(false);
        setPickerOpen(false);
        setStock({ status: "idle" });
        persist(false, selection);
        return;
      }
      if (!selection) {
        setEnabledState(true);
        setPickerOpen(true);
        persist(true, null);
        return;
      }
      setEnabledState(true);
      persist(true, selection);
    },
    [persist, selection],
  );

  const setSelection = useCallback(
    (next: StoreStockSelection | null) => {
      setSelectionState(next);
      if (next) {
        setEnabledState(true);
        setPickerOpen(false);
        persist(true, next);
      } else {
        setEnabledState(false);
        setInStockOnly(false);
        setStock({ status: "idle" });
        persist(false, null);
      }
    },
    [persist],
  );

  // When picker closes without a selection while "enabled", flip switch OFF.
  const handlePickerOpenChange = useCallback(
    (open: boolean) => {
      setPickerOpen(open);
      if (!open && enabled && !selection) {
        setEnabledState(false);
        persist(false, null);
      }
    },
    [enabled, persist, selection],
  );

  // Fetch stock only while ON with a selection. Silent when OFF.
  useEffect(() => {
    if (!enabled || !selection) {
      setStock({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setStock({ status: "loading" });

    fetchStockBatches(productIds, selection, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setStock({
          status: "ready",
          items: result.items,
          fetchedAt: result.fetchedAt,
          storeCount: result.storeCount,
          mode: result.mode,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setStock({ status: "error" });
      });

    return () => controller.abort();
    // productKey captures productIds identity without array ref churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, selectionKey(selection), productKey, retryNonce]);

  const retry = useCallback(() => {
    setRetryNonce((n) => n + 1);
  }, []);

  const getLabel = useCallback(
    (
      productId: string | null | undefined,
      variant: GuideStockLabelVariant,
    ): GuideStockLabelResult | null => {
      if (!enabled || !selection || stock.status !== "ready") return null;
      const id = productId?.trim();
      if (!id) return null;
      const item = stock.items[id];
      if (item == null) return null;
      return formatGuideStockLabel({
        locale,
        mode: stock.mode,
        variant,
        item,
        city: selection.type === "city" ? selection.city : undefined,
        storeCount:
          stock.storeCount ??
          (selection.type === "city" ? selection.storeCount : undefined),
      });
    },
    [enabled, locale, selection, stock],
  );

  const isInStock = useCallback(
    (productId: string | null | undefined): boolean => {
      if (!enabled || !selection || stock.status !== "ready") return true;
      const id = productId?.trim();
      if (!id) return false;
      return isGuideWineInStock(stock.mode, stock.items[id]);
    },
    [enabled, selection, stock],
  );

  const placeName = selection
    ? selection.type === "store"
      ? selection.name
      : selection.city
    : null;

  const value = useMemo<StoreStockContextValue>(
    () => ({
      locale,
      enabled,
      selection,
      inStockOnly,
      pickerOpen,
      setPickerOpen: handlePickerOpenChange,
      stock,
      setEnabled,
      setSelection,
      setInStockOnly,
      retry,
      getLabel,
      isInStock,
      placeName,
    }),
    [
      locale,
      enabled,
      selection,
      inStockOnly,
      pickerOpen,
      handlePickerOpenChange,
      stock,
      setEnabled,
      setSelection,
      retry,
      getLabel,
      isInStock,
      placeName,
    ],
  );

  return (
    <StoreStockContext.Provider value={value}>
      {children}
    </StoreStockContext.Provider>
  );
}

export function useSystembolagetStoreStock(): StoreStockContextValue {
  const ctx = useContext(StoreStockContext);
  if (!ctx) {
    throw new Error(
      "useSystembolagetStoreStock must be used within SystembolagetStoreStockProvider",
    );
  }
  return ctx;
}

export function useOptionalSystembolagetStoreStock(): StoreStockContextValue | null {
  return useContext(StoreStockContext);
}

/** Stock label for a card/row; null when stock UI is off or data missing. */
export function useGuideStockLabel(
  productId: string | null | undefined,
  variant: GuideStockLabelVariant,
): GuideStockLabelResult | null {
  const ctx = useOptionalSystembolagetStoreStock();
  if (!ctx) return null;
  return ctx.getLabel(productId, variant);
}
