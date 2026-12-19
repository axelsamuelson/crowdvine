/**
 * Client-safe helpers for Systembolaget guide "Visa lager i butik" UI.
 * Pure formatting, batching, filtering — no fetch, no React.
 */

export const PACT_SB_STOCK_STORAGE_KEY = "pact.sb.stock";

/** Matches the stock route's product ID cap. */
export const GUIDE_STOCK_BATCH_SIZE = 25;

export type StoreStockSelection =
  | {
      type: "store";
      storeId: string;
      /** Display name shown in the bar (alias / displayName). */
      name: string;
    }
  | {
      type: "city";
      city: string;
      /** Physical store count from the stores API city summary. */
      storeCount: number;
    };

export type PactSbStockStorage = {
  enabled: boolean;
  selection: StoreStockSelection | null;
};

export type GuideStockLevel = "full" | "half" | "hollow";

export type GuideStoreStockItem = {
  stock: number;
  shelf: string | null;
  isInStoreAssortment: boolean;
  /** Present in city / multi-store mode. */
  storesWithStock?: number;
};

export type GuideStockLabelVariant = "card" | "table";

export type FormatGuideStockLabelArgs = {
  locale: "sv" | "en";
  mode: "store" | "city";
  variant: GuideStockLabelVariant;
  item: GuideStoreStockItem | null | undefined;
  /** City name for city-mode copy. */
  city?: string;
  /** Total stores queried / in city (y in "x av y"). */
  storeCount?: number;
};

export type GuideStockLabelResult = {
  text: string;
  level: GuideStockLevel;
};

export const guideStoreStockCopy = {
  sv: {
    switchLabel: "Visa lager i butik",
    choosePlace: "Välj stad eller butik",
    change: "Ändra",
    pickerHeading: "Välj stad eller butik",
    searchPlaceholder: "Sök stad eller butik",
    clearSearch: "Rensa sökning",
    closePicker: "Stäng",
    popularCities: "Vanliga städer",
    allStores: (n: number) => `Alla ${n} butiker`,
    stockUpdated: (hhmm: string) => `Lager uppdaterat ${hhmm}`,
    inStockOnly: "Bara viner i lager",
    filterStatus: (place: string, x: number, y: number) =>
      `Bara viner i lager i ${place} · Visar ${x} av ${y} viner`,
    filterEmpty: (place: string) =>
      `Inget av vinerna i guiden finns i lager i ${place} just nu.`,
    showAllWines: "Visa alla viner",
    errorRetry: "Lagret kunde inte hämtas just nu. Försök igen.",
    tryAgain: "Försök igen",
  },
  en: {
    switchLabel: "Show store stock",
    choosePlace: "Choose city or store",
    change: "Change",
    pickerHeading: "Choose city or store",
    searchPlaceholder: "Search city or store",
    clearSearch: "Clear search",
    closePicker: "Close",
    popularCities: "Popular cities",
    allStores: (n: number) => `All ${n} stores`,
    stockUpdated: (hhmm: string) => `Stock updated ${hhmm}`,
    inStockOnly: "In stock only",
    filterStatus: (place: string, x: number, y: number) =>
      `In stock in ${place} · Showing ${x} of ${y} wines`,
    filterEmpty: (place: string) =>
      `None of the wines in this guide are in stock in ${place} right now.`,
    showAllWines: "Show all wines",
    errorRetry: "Store stock couldn't be loaded right now. Try again.",
    tryAgain: "Try again",
  },
} as const;

/**
 * Collect stockbalance ids for guide wines.
 * Uses `product_id` only — `product_number` returns false zeros upstream.
 */
export function stockProductIdsForGuideWines(
  wines: ReadonlyArray<{ product_id?: string | null }>,
): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const wine of wines) {
    const id = wine.product_id?.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  return unique;
}

/** Split stock API product ids into batches (max 25). */
export function chunkProductNumbers(
  productIds: readonly string[],
  batchSize: number = GUIDE_STOCK_BATCH_SIZE,
): string[][] {
  if (batchSize < 1) {
    throw new Error("batchSize must be at least 1");
  }
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of productIds) {
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += batchSize) {
    chunks.push(unique.slice(i, i + batchSize));
  }
  return chunks;
}

/**
 * Build the `productIds` query value the stock client should send for a guide.
 * Prefer this over joining `product_number`s.
 */
export function buildStockProductIdsQueryParam(
  wines: ReadonlyArray<{ product_id?: string | null; product_number?: string }>,
): string {
  return stockProductIdsForGuideWines(wines).join(",");
}

export function storeStockLevel(stock: number): GuideStockLevel {
  if (stock >= 4) return "full";
  if (stock >= 1) return "half";
  return "hollow";
}

export function cityStockLevel(storesWithStock: number): GuideStockLevel {
  if (storesWithStock >= 3) return "full";
  if (storesWithStock >= 1) return "half";
  return "hollow";
}

/**
 * Whether a wine counts as "in stock" for the "Bara viner i lager" filter.
 * Missing / null items are treated as not in stock (hidden when filter is on).
 */
export function isGuideWineInStock(
  mode: "store" | "city",
  item: GuideStoreStockItem | null | undefined,
): boolean {
  if (!item) return false;
  if (mode === "city") {
    return (item.storesWithStock ?? 0) > 0;
  }
  return item.stock > 0;
}

/**
 * Filter wines for the in-stock-only toggle while preserving each wine's
 * original rank (caller supplies rank separately; this only drops rows).
 */
export function filterWinesInStockOnly<T>(
  wines: readonly T[],
  options: {
    mode: "store" | "city";
    getProductNumber: (wine: T) => string;
    items: Readonly<Record<string, GuideStoreStockItem | null | undefined>>;
  },
): T[] {
  return wines.filter((wine) =>
    isGuideWineInStock(options.mode, options.items[options.getProductNumber(wine)]),
  );
}

export function formatLocalStockTime(
  fetchedAt: string | Date,
  locale: "sv" | "en",
): string {
  const date =
    typeof fetchedAt === "string" ? new Date(fetchedAt) : fetchedAt;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatGuideStockLabel(
  args: FormatGuideStockLabelArgs,
): GuideStockLabelResult | null {
  const { locale, mode, variant, item } = args;
  if (!item) return null;

  if (mode === "city") {
    return formatCityLabel(args);
  }
  return formatStoreLabel(locale, item);
}

function formatStoreLabel(
  locale: "sv" | "en",
  item: GuideStoreStockItem,
): GuideStockLabelResult {
  const stock = item.stock;
  const level = storeStockLevel(stock);

  if (item.isInStoreAssortment === false && stock <= 0) {
    return {
      level: "hollow",
      text: locale === "sv" ? "Beställ till butik" : "Order to store",
    };
  }

  if (stock >= 4) {
    return {
      level,
      text:
        locale === "sv" ? `I lager · ${stock} st` : `In stock · ${stock}`,
    };
  }

  if (stock >= 1) {
    return {
      level,
      text:
        locale === "sv" ? `Få kvar · ${stock} st` : `Low stock · ${stock}`,
    };
  }

  // stock === 0, still in assortment (or assortment unknown)
  if (item.isInStoreAssortment === false) {
    return {
      level: "hollow",
      text: locale === "sv" ? "Beställ till butik" : "Order to store",
    };
  }

  return {
    level: "hollow",
    text:
      locale === "sv"
        ? "Ej i butik · Beställ till butik"
        : "Not in store · Order to store",
  };
}

function formatCityLabel(
  args: FormatGuideStockLabelArgs,
): GuideStockLabelResult {
  const { locale, variant, item, city, storeCount } = args;
  if (!item) {
    return { level: "hollow", text: "" };
  }
  const x = item.storesWithStock ?? 0;
  const y = storeCount ?? 0;
  const place = city?.trim() || (locale === "sv" ? "staden" : "the city");
  const level = cityStockLevel(x);

  if (x > 0) {
    if (variant === "card") {
      return {
        level,
        text:
          locale === "sv"
            ? `I lager i ${x} av ${y} butiker i ${place}`
            : `In stock in ${x} of ${y} stores in ${place}`,
      };
    }
    return {
      level,
      text:
        locale === "sv"
          ? `I lager i ${x} av ${y} butiker`
          : `In stock in ${x} of ${y} stores`,
    };
  }

  return {
    level: "hollow",
    text:
      locale === "sv"
        ? `Ej i lager i ${place} · Beställ till butik`
        : `Not in stock in ${place} · Order to store`,
  };
}

export function parsePactSbStockStorage(raw: string | null): PactSbStockStorage | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    const enabled = obj.enabled === true;
    const selection = parseSelection(obj.selection);
    return { enabled, selection };
  } catch {
    return null;
  }
}

function parseSelection(value: unknown): StoreStockSelection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  if (obj.type === "store") {
    const storeId = typeof obj.storeId === "string" ? obj.storeId.trim() : "";
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!storeId || !name) return null;
    return { type: "store", storeId, name };
  }
  if (obj.type === "city") {
    const city = typeof obj.city === "string" ? obj.city.trim() : "";
    const storeCount =
      typeof obj.storeCount === "number" && Number.isFinite(obj.storeCount)
        ? Math.max(0, Math.trunc(obj.storeCount))
        : 0;
    if (!city) return null;
    return { type: "city", city, storeCount };
  }
  return null;
}

export function serializePactSbStockStorage(value: PactSbStockStorage): string {
  return JSON.stringify(value);
}

export function selectionPlaceName(selection: StoreStockSelection): string {
  return selection.type === "store" ? selection.name : selection.city;
}
