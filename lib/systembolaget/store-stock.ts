/**
 * Server-side Systembolaget store search + per-store stock client.
 *
 * Models upstream calls on https://github.com/AlexGustafsson/systembolaget-api
 * (`credentials.go`, `stores.go`, `stock.go`). Never import this from client
 * components — keys stay on the server.
 *
 * ## Product identifiers
 *
 * `systembolaget_products` stores **both**:
 * - `product_number` (text PK) — public article number from search
 *   (`raw.productNumber`); used in guides, URLs, and curation.
 * - `product_id` (text, nullable) — separate internal id from search
 *   (`raw.productId`).
 *
 * The stockbalance URL segment is named `productId` by Systembolaget and
 * callers must pass **`product_id`** values (e.g. `"57787451"`), **not**
 * `product_number` (e.g. `"9502301"`). Passing article numbers returns
 * `stock: 0` / `isInStoreAssortment: false` for every store.
 * There is no city-level stock endpoint; city mode aggregates per-store
 * stockbalance calls with bounded concurrency.
 */

const SB_ORIGIN = "https://www.systembolaget.se";
const SB_API_HOST = "https://api-extern.systembolaget.se";
const SB_STORE_SEARCH =
  `${SB_API_HOST}/sb-api-ecommerce/v1/sitesearch/site`;
const SB_STOCK_BALANCE =
  `${SB_API_HOST}/sb-api-ecommerce/v1/stockbalance/store`;

const API_KEY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 5_000;
const DEFAULT_CONCURRENCY = 5;

/** Max product IDs per stock request. */
export const MAX_STOCK_PRODUCT_IDS = 25;
/** Max stores queried in city / multi-store stock mode. */
export const MAX_STOCK_STORE_IDS = 25;
/** Max length for store search `q`. */
export const MAX_STORE_QUERY_LENGTH = 80;
/** Max length for city name. */
export const MAX_CITY_LENGTH = 80;

export const STORE_ID_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;
export const PRODUCT_ID_PATTERN = /^\d{1,16}$/;

export type SystembolagetStorePosition = {
  latitude: number;
  longitude: number;
};

export type SystembolagetStore = {
  siteId: string;
  alias: string;
  displayName: string;
  streetAddress: string;
  city: string;
  county: string;
  /** Ombud / agent outlets — UI should exclude these from city store counts. */
  isAgent: boolean;
  isOpen: boolean;
  position: SystembolagetStorePosition | null;
};

export type SystembolagetCitySummary = {
  city: string;
  /** Count of physical (non-agent, non-blocked) stores in the city. */
  storeCount: number;
};

export type SystembolagetStoreStock = {
  stock: number;
  shelf: string | null;
  isInStoreAssortment: boolean;
};

export type SystembolagetCityProductStock = {
  /** Sum of bottle counts across queried stores. */
  stock: number;
  shelf: null;
  isInStoreAssortment: boolean;
  /** Number of queried stores with stock > 0. */
  storesWithStock: number;
};

type CachedApiKey = {
  key: string;
  fetchedAt: number;
};

let cachedApiKey: CachedApiKey | null = null;
let discoveryInFlight: Promise<string> | null = null;

/** Test helper — clears the in-memory API key cache. */
export function clearSystembolagetApiKeyCache(): void {
  cachedApiKey = null;
  discoveryInFlight = null;
}

function trimEnvKey(): string | null {
  const raw = process.env.SYSTEMBOLAGET_API_KEY;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isCacheFresh(entry: CachedApiKey, now = Date.now()): boolean {
  return now - entry.fetchedAt < API_KEY_CACHE_TTL_MS;
}

async function discoverApiKeyFromFrontend(): Promise<string> {
  const htmlRes = await fetch(SB_ORIGIN, {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers: { Accept: "text/html" },
  });
  if (!htmlRes.ok) {
    throw new Error(`Systembolaget HTML fetch failed: ${htmlRes.status}`);
  }
  const html = await htmlRes.text();
  const chunkPathRe = /\/_next\/static\/chunks\/[^"]+\.js/g;
  const paths = [...html.matchAll(chunkPathRe)].map((m) => m[0]);
  if (paths.length === 0) {
    throw new Error("No Next.js chunk paths found on systembolaget.se");
  }

  const keyRe = /NEXT_PUBLIC_API_KEY_APIM:"([^"]+)"/;
  for (const path of paths) {
    const url = path.startsWith("http") ? path : `${SB_ORIGIN}${path}`;
    try {
      const chunkRes = await fetch(url, {
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!chunkRes.ok) continue;
      const source = await chunkRes.text();
      const match = keyRe.exec(source);
      if (match?.[1]) {
        return match[1];
      }
    } catch {
      // Try the next chunk.
    }
  }
  throw new Error("NEXT_PUBLIC_API_KEY_APIM not found in frontend chunks");
}

/**
 * Resolve the APIM subscription key (server-side only).
 * Prefers `SYSTEMBOLAGET_API_KEY`, else scrapes the public frontend chunks
 * and caches the result for 6h.
 */
export async function resolveSystembolagetApiKey(
  options: { forceRefresh?: boolean } = {},
): Promise<string> {
  const envKey = trimEnvKey();
  if (envKey) return envKey;

  if (!options.forceRefresh && cachedApiKey && isCacheFresh(cachedApiKey)) {
    return cachedApiKey.key;
  }

  if (!options.forceRefresh && discoveryInFlight) {
    return discoveryInFlight;
  }

  discoveryInFlight = (async () => {
    const key = await discoverApiKeyFromFrontend();
    cachedApiKey = { key, fetchedAt: Date.now() };
    return key;
  })();

  try {
    return await discoveryInFlight;
  } finally {
    discoveryInFlight = null;
  }
}

function buildUpstreamHeaders(apiKey: string): HeadersInit {
  return {
    Accept: "application/json",
    Origin: SB_ORIGIN,
    "Ocp-Apim-Subscription-Key": apiKey,
  };
}

function isAuthFailure(status: number): boolean {
  return status === 401 || status === 403;
}

async function fetchWithApiKey(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  let apiKey = await resolveSystembolagetApiKey();
  let res = await fetch(url, {
    ...init,
    headers: {
      ...buildUpstreamHeaders(apiKey),
      ...(init.headers ?? {}),
    },
    signal: init.signal ?? AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (isAuthFailure(res.status) && !trimEnvKey()) {
    apiKey = await resolveSystembolagetApiKey({ forceRefresh: true });
    res = await fetch(url, {
      ...init,
      headers: {
        ...buildUpstreamHeaders(apiKey),
        ...(init.headers ?? {}),
      },
      signal: init.signal ?? AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  }

  return res;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function parsePosition(raw: unknown): SystembolagetStorePosition | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  const latitude = Number(obj.latitude);
  const longitude = Number(obj.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

function normalizeStore(raw: unknown): SystembolagetStore | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  if (asBoolean(obj.isBlocked)) return null;

  const siteId = asString(obj.siteId).trim();
  if (!siteId) return null;

  return {
    siteId,
    alias: asString(obj.alias),
    displayName: asString(obj.displayName),
    streetAddress: asString(obj.streetAddress),
    city: asString(obj.city),
    county: asString(obj.county),
    isAgent: asBoolean(obj.isAgent),
    isOpen: asBoolean(obj.isOpen),
    position: parsePosition(obj.position),
  };
}

export function buildCitySummaries(
  stores: readonly SystembolagetStore[],
): SystembolagetCitySummary[] {
  const counts = new Map<string, number>();
  for (const store of stores) {
    if (store.isAgent) continue;
    const city = store.city.trim();
    if (!city) continue;
    counts.set(city, (counts.get(city) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([city, storeCount]) => ({ city, storeCount }))
    .sort((a, b) => {
      if (b.storeCount !== a.storeCount) return b.storeCount - a.storeCount;
      return a.city.localeCompare(b.city, "sv");
    });
}

export function isValidStoreId(value: string): boolean {
  return STORE_ID_PATTERN.test(value);
}

export function isValidProductId(value: string): boolean {
  return PRODUCT_ID_PATTERN.test(value);
}

export function parseProductIdsParam(
  productIdsRaw: string | null,
  productIdRaw: string | null,
): { ok: true; productIds: string[] } | { ok: false; error: string } {
  const chunks: string[] = [];
  if (productIdsRaw !== null && productIdsRaw.trim() !== "") {
    for (const part of productIdsRaw.split(",")) {
      const id = part.trim();
      if (id) chunks.push(id);
    }
  }
  if (productIdRaw !== null && productIdRaw.trim() !== "") {
    chunks.push(productIdRaw.trim());
  }

  if (chunks.length === 0) {
    return {
      ok: false,
      error: "productIds or productId is required (1–25 numeric ids)",
    };
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const id of chunks) {
    if (!isValidProductId(id)) {
      return {
        ok: false,
        error: `Invalid productId "${id}" (expected 1–16 digits)`,
      };
    }
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }

  if (unique.length > MAX_STOCK_PRODUCT_IDS) {
    return {
      ok: false,
      error: `At most ${MAX_STOCK_PRODUCT_IDS} unique productIds allowed`,
    };
  }

  return { ok: true, productIds: unique };
}

export function parseStoreIdsParam(
  storeIdsRaw: string | null,
): { ok: true; storeIds: string[] } | { ok: false; error: string } {
  if (storeIdsRaw === null || storeIdsRaw.trim() === "") {
    return { ok: false, error: "storeIds is required" };
  }
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const part of storeIdsRaw.split(",")) {
    const id = part.trim();
    if (!id) continue;
    if (!isValidStoreId(id)) {
      return {
        ok: false,
        error: `Invalid storeId "${id}" (expected 1–16 alphanumerics, _ or -)`,
      };
    }
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  if (unique.length === 0) {
    return { ok: false, error: "storeIds must contain at least one store id" };
  }
  if (unique.length > MAX_STOCK_STORE_IDS) {
    return {
      ok: false,
      error: `At most ${MAX_STOCK_STORE_IDS} unique storeIds allowed`,
    };
  }
  return { ok: true, storeIds: unique };
}

async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(items.length, 1)) },
    async () => {
      while (true) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        results[index] = await mapper(items[index]!, index);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

/**
 * Search Systembolaget stores. Omits `q` when empty (returns the full site list
 * upstream uses for predictions). Filters out `isBlocked` stores; keeps
 * `isAgent` so the UI can exclude ombud from city counts.
 */
export async function searchSystembolagetStores(
  query = "",
): Promise<SystembolagetStore[]> {
  const params = new URLSearchParams({ includePredictions: "true" });
  const trimmed = query.trim();
  if (trimmed) params.set("q", trimmed);

  const res = await fetchWithApiKey(`${SB_STORE_SEARCH}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Store search failed: ${res.status}`);
  }

  const body = (await res.json()) as unknown;
  const root = asRecord(body);
  const rawList = Array.isArray(root?.siteSearchResults)
    ? root.siteSearchResults
    : [];

  const stores: SystembolagetStore[] = [];
  for (const raw of rawList) {
    const store = normalizeStore(raw);
    if (store) stores.push(store);
  }
  return stores;
}

function stockBalanceUrl(storeId: string, productId: string): string {
  if (!isValidStoreId(storeId)) {
    throw new Error(`Invalid storeId: ${storeId}`);
  }
  if (!isValidProductId(productId)) {
    throw new Error(`Invalid productId: ${productId}`);
  }
  return `${SB_STOCK_BALANCE}/${storeId}/${productId}/`;
}

function parseStockBody(body: unknown): SystembolagetStoreStock | null {
  const obj = asRecord(body);
  if (!obj) return null;

  // Upstream returns empty defaults for unknown store/product; treat as miss.
  const productId = asString(obj.productId).trim();
  const storeId = asString(obj.storeId).trim();
  if (!productId && !storeId && obj.stock === 0) {
    return null;
  }

  const stockNum = Number(obj.stock);
  const stock = Number.isFinite(stockNum) ? Math.max(0, Math.trunc(stockNum)) : 0;
  const shelfRaw = asString(obj.shelf).trim();
  return {
    stock,
    shelf: shelfRaw.length > 0 ? shelfRaw : null,
    isInStoreAssortment: asBoolean(obj.isInStoreAssortment),
  };
}

/**
 * Fetch stock for one store + product. Returns `null` on timeout/error/miss
 * (never throws for upstream failures).
 */
export async function getSystembolagetStoreStock(
  storeId: string,
  productId: string,
): Promise<SystembolagetStoreStock | null> {
  if (!isValidStoreId(storeId) || !isValidProductId(productId)) {
    return null;
  }
  try {
    const res = await fetchWithApiKey(stockBalanceUrl(storeId, productId));
    if (!res.ok) return null;
    return parseStockBody(await res.json());
  } catch {
    return null;
  }
}

export type StoreStockBatchResult = {
  items: Record<string, SystembolagetStoreStock | null>;
  /** True when at least one upstream call failed or returned null unexpectedly
   * while others succeeded — or when some ids failed. */
  partial: boolean;
  /** True when every product lookup failed (auth/network/etc.). */
  allFailed: boolean;
};

/**
 * Batch stock lookup for one store. Bounded concurrency (default 5).
 * Invalid product IDs are rejected by the caller before invoking this.
 */
export async function getSystembolagetStoreStockBatch(
  storeId: string,
  productIds: readonly string[],
  options: { concurrency?: number } = {},
): Promise<StoreStockBatchResult> {
  if (!isValidStoreId(storeId)) {
    throw new Error(`Invalid storeId: ${storeId}`);
  }
  for (const id of productIds) {
    if (!isValidProductId(id)) {
      throw new Error(`Invalid productId: ${id}`);
    }
  }

  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const results = await mapPool(productIds, concurrency, async (productId) => {
    const stock = await getSystembolagetStoreStock(storeId, productId);
    return { productId, stock };
  });

  const items: Record<string, SystembolagetStoreStock | null> = {};
  let successCount = 0;
  for (const row of results) {
    items[row.productId] = row.stock;
    if (row.stock !== null) successCount += 1;
  }

  const allFailed = productIds.length > 0 && successCount === 0;
  const partial = successCount > 0 && successCount < productIds.length;

  return { items, partial, allFailed };
}

export type MultiStoreStockBatchResult = {
  items: Record<string, SystembolagetCityProductStock | null>;
  storeIds: string[];
  partial: boolean;
  allFailed: boolean;
};

type StoreProductPair = { storeId: string; productId: string };

/**
 * Aggregate stock across multiple stores (city / storeIds mode).
 * Caps applied by the route before calling. Uses the same concurrency pool
 * over store×product pairs; failed cells are skipped (graceful).
 */
export async function getSystembolagetMultiStoreStockBatch(
  storeIds: readonly string[],
  productIds: readonly string[],
  options: { concurrency?: number } = {},
): Promise<MultiStoreStockBatchResult> {
  for (const storeId of storeIds) {
    if (!isValidStoreId(storeId)) {
      throw new Error(`Invalid storeId: ${storeId}`);
    }
  }
  for (const productId of productIds) {
    if (!isValidProductId(productId)) {
      throw new Error(`Invalid productId: ${productId}`);
    }
  }

  const pairs: StoreProductPair[] = [];
  for (const storeId of storeIds) {
    for (const productId of productIds) {
      pairs.push({ storeId, productId });
    }
  }

  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const pairResults = await mapPool(pairs, concurrency, async (pair) => {
    const stock = await getSystembolagetStoreStock(pair.storeId, pair.productId);
    return { ...pair, stock };
  });

  const byProduct = new Map<
    string,
    {
      stock: number;
      storesWithStock: number;
      isInStoreAssortment: boolean;
      anySuccess: boolean;
    }
  >();

  for (const productId of productIds) {
    byProduct.set(productId, {
      stock: 0,
      storesWithStock: 0,
      isInStoreAssortment: false,
      anySuccess: false,
    });
  }

  for (const row of pairResults) {
    const agg = byProduct.get(row.productId);
    if (!agg) continue;
    if (row.stock === null) continue;
    agg.anySuccess = true;
    agg.stock += row.stock.stock;
    if (row.stock.stock > 0) agg.storesWithStock += 1;
    if (row.stock.isInStoreAssortment) agg.isInStoreAssortment = true;
  }

  const items: Record<string, SystembolagetCityProductStock | null> = {};
  let successCount = 0;
  for (const productId of productIds) {
    const agg = byProduct.get(productId)!;
    if (!agg.anySuccess) {
      items[productId] = null;
      continue;
    }
    successCount += 1;
    items[productId] = {
      stock: agg.stock,
      shelf: null,
      isInStoreAssortment: agg.isInStoreAssortment,
      storesWithStock: agg.storesWithStock,
    };
  }

  const allFailed = productIds.length > 0 && successCount === 0;
  const partial = successCount > 0 && successCount < productIds.length;

  return {
    items,
    storeIds: [...storeIds],
    partial,
    allFailed,
  };
}

/**
 * Resolve physical (non-agent) store IDs for a city name.
 * Matches `city` case-insensitively after trimming; caps at MAX_STOCK_STORE_IDS.
 */
export async function resolveStoreIdsForCity(
  city: string,
): Promise<{ city: string; storeIds: string[]; storeCount: number }> {
  const needle = city.trim();
  if (!needle) {
    throw new Error("city is required");
  }

  const stores = await searchSystembolagetStores(needle);
  const physical = stores.filter(
    (s) =>
      !s.isAgent &&
      s.city.trim().toLocaleLowerCase("sv") ===
        needle.toLocaleLowerCase("sv"),
  );

  // Prefer open stores, then stable siteId order, then cap.
  physical.sort((a, b) => {
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    return a.siteId.localeCompare(b.siteId);
  });

  const capped = physical.slice(0, MAX_STOCK_STORE_IDS);
  return {
    city: physical[0]?.city.trim() || needle,
    storeIds: capped.map((s) => s.siteId),
    storeCount: physical.length,
  };
}

export const STORE_STOCK_ROBOTS_HEADER = "noindex" as const;
export const STORES_CACHE_CONTROL =
  "public, s-maxage=86400, stale-while-revalidate=3600" as const;
export const STOCK_CACHE_CONTROL =
  "public, s-maxage=900, stale-while-revalidate=300" as const;
export const NO_STORE_CACHE_CONTROL = "no-store" as const;
