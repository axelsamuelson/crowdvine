import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import {
  buildCitySummaries,
  clearSystembolagetApiKeyCache,
  getSystembolagetMultiStoreStockBatch,
  getSystembolagetStoreStock,
  getSystembolagetStoreStockBatch,
  isValidProductId,
  isValidStoreId,
  MAX_STOCK_PRODUCT_IDS,
  MAX_STOCK_STORE_IDS,
  parseProductIdsParam,
  parseStoreIdsParam,
  resolveSystembolagetApiKey,
  searchSystembolagetStores,
  type SystembolagetStore,
} from "@/lib/systembolaget/store-stock";

type FetchCall = [input: RequestInfo | URL, init?: RequestInit];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status });
}

describe("systembolaget store-stock client", () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env.SYSTEMBOLAGET_API_KEY;

  beforeEach(() => {
    clearSystembolagetApiKeyCache();
    delete process.env.SYSTEMBOLAGET_API_KEY;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    clearSystembolagetApiKeyCache();
    if (originalEnv === undefined) {
      delete process.env.SYSTEMBOLAGET_API_KEY;
    } else {
      process.env.SYSTEMBOLAGET_API_KEY = originalEnv;
    }
    vi.restoreAllMocks();
  });

  describe("resolveSystembolagetApiKey", () => {
    it("prefers SYSTEMBOLAGET_API_KEY env (trimmed) over chunk discovery", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "  env-key-abc  ";
      const fetchMock = vi.fn();
      global.fetch = fetchMock as unknown as typeof fetch;

      await expect(resolveSystembolagetApiKey()).resolves.toBe("env-key-abc");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("discovers the key from frontend chunks and caches it", async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "https://www.systembolaget.se") {
          return textResponse(
            `<html><script src="/_next/static/chunks/app.js"></script></html>`,
          );
        }
        if (url.includes("/_next/static/chunks/app.js")) {
          return textResponse(`var x=NEXT_PUBLIC_API_KEY_APIM:"chunk-secret-key";`);
        }
        return textResponse("nope", 404);
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      await expect(resolveSystembolagetApiKey()).resolves.toBe("chunk-secret-key");
      await expect(resolveSystembolagetApiKey()).resolves.toBe("chunk-secret-key");

      const htmlCalls = fetchMock.mock.calls.filter(
        (c: FetchCall) => String(c[0]) === "https://www.systembolaget.se",
      );
      expect(htmlCalls).toHaveLength(1);
    });

    it("refreshes the discovered key once on upstream 401", async () => {
      let keyGeneration = 0;
      const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          if (url === "https://www.systembolaget.se") {
            keyGeneration += 1;
            return textResponse(
              `<script src="/_next/static/chunks/k${keyGeneration}.js"></script>`,
            );
          }
          if (url.includes("/_next/static/chunks/")) {
            const gen = /k(\d+)\.js/.exec(url)?.[1] ?? "0";
            return textResponse(
              `NEXT_PUBLIC_API_KEY_APIM:"key-gen-${gen}"`,
            );
          }
          if (url.includes("/sitesearch/site")) {
            const headers = new Headers(init?.headers);
            const key = headers.get("Ocp-Apim-Subscription-Key");
            if (key === "key-gen-1") {
              return new Response("unauthorized", { status: 401 });
            }
            return jsonResponse({
              siteSearchResults: [
                {
                  siteId: "0102",
                  alias: "fältöversten",
                  displayName: "Stockholm",
                  streetAddress: "Karlavägen 58",
                  city: "Stockholm",
                  county: "Stockholms län",
                  isAgent: false,
                  isBlocked: false,
                  isOpen: true,
                  position: { latitude: 59.34, longitude: 18.09 },
                },
              ],
            });
          }
          return textResponse("nope", 404);
        },
      );
      global.fetch = fetchMock as unknown as typeof fetch;

      const stores = await searchSystembolagetStores("stockholm");
      expect(stores).toHaveLength(1);
      expect(stores[0]?.siteId).toBe("0102");

      const keysUsed = fetchMock.mock.calls
        .filter((c: FetchCall) => String(c[0]).includes("/sitesearch/site"))
        .map((c: FetchCall) =>
          new Headers(c[1]?.headers).get("Ocp-Apim-Subscription-Key"),
        );
      expect(keysUsed).toEqual(["key-gen-1", "key-gen-2"]);
    });
  });

  describe("searchSystembolagetStores", () => {
    it("parses stores, drops blocked, keeps isAgent for UI filtering", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        expect(url).toContain("/sitesearch/site");
        expect(url).toContain("includePredictions=true");
        expect(url).toContain("q=g%C3%B6teborg");
        return jsonResponse({
          siteSearchResults: [
            {
              siteId: "1401",
              alias: "nordstan",
              displayName: "Göteborg",
              streetAddress: "Postgatan",
              city: "Göteborg",
              county: "Västra Götalands län",
              isAgent: false,
              isBlocked: false,
              isOpen: true,
              position: { latitude: 57.71, longitude: 11.97 },
            },
            {
              siteId: "9999",
              alias: "blocked",
              displayName: "Blocked",
              streetAddress: "X",
              city: "Göteborg",
              county: "Västra Götalands län",
              isAgent: false,
              isBlocked: true,
              isOpen: false,
            },
            {
              siteId: "1488",
              alias: "ombud",
              displayName: "Ombud",
              streetAddress: "Y",
              city: "Göteborg",
              county: "Västra Götalands län",
              isAgent: true,
              isBlocked: false,
              isOpen: true,
            },
          ],
        });
      }) as unknown as typeof fetch;

      const stores = await searchSystembolagetStores("göteborg");
      expect(stores.map((s) => s.siteId)).toEqual(["1401", "1488"]);
      expect(stores.find((s) => s.siteId === "1488")?.isAgent).toBe(true);
      expect(stores.find((s) => s.siteId === "1401")?.position).toEqual({
        latitude: 57.71,
        longitude: 11.97,
      });
    });

    it("omits q when the query is empty", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        expect(url).toContain("includePredictions=true");
        expect(url).not.toMatch(/[?&]q=/);
        return jsonResponse({ siteSearchResults: [] });
      }) as unknown as typeof fetch;

      await searchSystembolagetStores("");
      await searchSystembolagetStores("   ");
    });
  });

  describe("buildCitySummaries", () => {
    it("counts only physical non-agent stores and sorts by storeCount desc", () => {
      const stores: SystembolagetStore[] = [
        {
          siteId: "1",
          alias: "a",
          displayName: "A",
          streetAddress: "",
          city: "Malmö",
          county: "",
          isAgent: false,
          isOpen: true,
          position: null,
        },
        {
          siteId: "2",
          alias: "b",
          displayName: "B",
          streetAddress: "",
          city: "Stockholm",
          county: "",
          isAgent: false,
          isOpen: true,
          position: null,
        },
        {
          siteId: "3",
          alias: "c",
          displayName: "C",
          streetAddress: "",
          city: "Stockholm",
          county: "",
          isAgent: false,
          isOpen: false,
          position: null,
        },
        {
          siteId: "4",
          alias: "ombud",
          displayName: "O",
          streetAddress: "",
          city: "Stockholm",
          county: "",
          isAgent: true,
          isOpen: true,
          position: null,
        },
        {
          siteId: "5",
          alias: "g",
          displayName: "G",
          streetAddress: "",
          city: "Göteborg",
          county: "",
          isAgent: false,
          isOpen: true,
          position: null,
        },
      ];

      expect(buildCitySummaries(stores)).toEqual([
        { city: "Stockholm", storeCount: 2 },
        { city: "Göteborg", storeCount: 1 },
        { city: "Malmö", storeCount: 1 },
      ]);
    });
  });

  describe("input validation", () => {
    it("rejects path traversal and non-numeric product ids", () => {
      expect(isValidStoreId("../etc")).toBe(false);
      expect(isValidStoreId("0102/../x")).toBe(false);
      expect(isValidStoreId("0102")).toBe(true);
      expect(isValidProductId("507849")).toBe(true);
      expect(isValidProductId("../1")).toBe(false);
      expect(isValidProductId("12ab")).toBe(false);
    });

    it("parseProductIdsParam enforces uniqueness and the 25-id cap", () => {
      expect(parseProductIdsParam(null, null).ok).toBe(false);
      expect(parseProductIdsParam("1,1,2", null)).toEqual({
        ok: true,
        productIds: ["1", "2"],
      });
      expect(parseProductIdsParam(null, "99")).toEqual({
        ok: true,
        productIds: ["99"],
      });

      const tooMany = Array.from({ length: MAX_STOCK_PRODUCT_IDS + 1 }, (_, i) =>
        String(i + 1),
      ).join(",");
      const parsed = parseProductIdsParam(tooMany, null);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error).toMatch(/At most 25/);
      }
    });

    it("parseStoreIdsParam rejects invalid and >25 store ids", () => {
      expect(parseStoreIdsParam("../x").ok).toBe(false);
      expect(parseStoreIdsParam("0102,0102,1401")).toEqual({
        ok: true,
        storeIds: ["0102", "1401"],
      });
      const tooMany = Array.from({ length: MAX_STOCK_STORE_IDS + 1 }, (_, i) =>
        String(1000 + i),
      ).join(",");
      expect(parseStoreIdsParam(tooMany).ok).toBe(false);
    });
  });

  describe("stock batching", () => {
    it("returns null on upstream failure without throwing", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      global.fetch = vi.fn(async () => {
        throw new Error("network down");
      }) as unknown as typeof fetch;

      await expect(
        getSystembolagetStoreStock("0102", "507849"),
      ).resolves.toBeNull();
    });

    it("batches with a concurrency cap of 5 and supports partial failure", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      let inflight = 0;
      let maxInflight = 0;

      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        inflight += 1;
        maxInflight = Math.max(maxInflight, inflight);
        await new Promise((r) => setTimeout(r, 20));
        inflight -= 1;

        if (url.includes("/507841/")) {
          throw new Error("timeout");
        }
        if (url.includes("/507842/")) {
          return new Response("fail", { status: 500 });
        }
        const productId = /\/(\d+)\/?$/.exec(url)?.[1] ?? "";
        return jsonResponse({
          productId,
          storeId: "0102",
          stock: 3,
          shelf: "A1",
          isInStoreAssortment: true,
        });
      }) as unknown as typeof fetch;

      const productIds = ["507840", "507841", "507842", "507843", "507844", "507845"];
      const result = await getSystembolagetStoreStockBatch("0102", productIds, {
        concurrency: 5,
      });

      expect(maxInflight).toBeLessThanOrEqual(5);
      expect(result.items["507840"]).toEqual({
        stock: 3,
        shelf: "A1",
        isInStoreAssortment: true,
      });
      expect(result.items["507841"]).toBeNull();
      expect(result.items["507842"]).toBeNull();
      expect(result.partial).toBe(true);
      expect(result.allFailed).toBe(false);
    });

    it("aggregates multi-store stock for city mode", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/0102/507849/")) {
          return jsonResponse({
            productId: "507849",
            storeId: "0102",
            stock: 2,
            shelf: "A",
            isInStoreAssortment: true,
          });
        }
        if (url.includes("/0104/507849/")) {
          return jsonResponse({
            productId: "507849",
            storeId: "0104",
            stock: 5,
            shelf: "B",
            isInStoreAssortment: true,
          });
        }
        if (url.includes("/0102/111/")) {
          return jsonResponse({
            productId: "111",
            storeId: "0102",
            stock: 0,
            shelf: "",
            isInStoreAssortment: false,
          });
        }
        if (url.includes("/0104/111/")) {
          throw new Error("boom");
        }
        return new Response("nope", { status: 404 });
      }) as unknown as typeof fetch;

      const result = await getSystembolagetMultiStoreStockBatch(
        ["0102", "0104"],
        ["507849", "111"],
      );

      expect(result.items["507849"]).toEqual({
        stock: 7,
        shelf: null,
        isInStoreAssortment: true,
        storesWithStock: 2,
      });
      expect(result.items["111"]).toEqual({
        stock: 0,
        shelf: null,
        isInStoreAssortment: false,
        storesWithStock: 0,
      });
      expect(result.partial).toBe(false);
    });

    it("rejects unvalidated ids before interpolating URLs", async () => {
      process.env.SYSTEMBOLAGET_API_KEY = "test-key";
      const fetchMock = vi.fn();
      global.fetch = fetchMock as unknown as typeof fetch;

      await expect(
        getSystembolagetStoreStockBatch("../x", ["1"]),
      ).rejects.toThrow(/Invalid storeId/);
      await expect(
        getSystembolagetStoreStockBatch("0102", ["../1"]),
      ).rejects.toThrow(/Invalid productId/);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe("GET /api/systembolaget/stores", () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env.SYSTEMBOLAGET_API_KEY;

  beforeEach(() => {
    clearSystembolagetApiKeyCache();
    process.env.SYSTEMBOLAGET_API_KEY = "test-key";
    vi.resetModules();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    clearSystembolagetApiKeyCache();
    if (originalEnv === undefined) {
      delete process.env.SYSTEMBOLAGET_API_KEY;
    } else {
      process.env.SYSTEMBOLAGET_API_KEY = originalEnv;
    }
    vi.restoreAllMocks();
  });

  async function get(q?: string) {
    const { GET } = await import("@/app/api/systembolaget/stores/route");
    const url = new URL("http://localhost/api/systembolaget/stores");
    if (q !== undefined) url.searchParams.set("q", q);
    return GET(new NextRequest(url));
  }

  it("returns stores + cities on empty q with cache and noindex headers", async () => {
    global.fetch = vi.fn(async () =>
      jsonResponse({
        siteSearchResults: [
          {
            siteId: "0102",
            alias: "a",
            displayName: "A",
            streetAddress: "S",
            city: "Stockholm",
            county: "C",
            isAgent: false,
            isBlocked: false,
            isOpen: true,
          },
          {
            siteId: "0103",
            alias: "b",
            displayName: "B",
            streetAddress: "S",
            city: "Stockholm",
            county: "C",
            isAgent: false,
            isBlocked: false,
            isOpen: true,
          },
          {
            siteId: "1401",
            alias: "c",
            displayName: "C",
            streetAddress: "S",
            city: "Göteborg",
            county: "C",
            isAgent: false,
            isBlocked: false,
            isOpen: true,
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=86400, stale-while-revalidate=3600",
    );
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const body = await res.json();
    expect(body.stores).toHaveLength(3);
    expect(body.cities).toEqual([
      { city: "Stockholm", storeCount: 2 },
      { city: "Göteborg", storeCount: 1 },
    ]);
  });

  it("omits cities when q is set and returns 503 unavailable on upstream failure", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("upstream down");
    }) as unknown as typeof fetch;

    const res = await get("malmö");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    await expect(res.json()).resolves.toEqual({
      stores: [],
      unavailable: true,
    });
  });

  it("rejects oversized q with 400", async () => {
    const res = await get("x".repeat(81));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("GET /api/systembolaget/stock", () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env.SYSTEMBOLAGET_API_KEY;

  beforeEach(() => {
    clearSystembolagetApiKeyCache();
    process.env.SYSTEMBOLAGET_API_KEY = "test-key";
    vi.resetModules();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    clearSystembolagetApiKeyCache();
    if (originalEnv === undefined) {
      delete process.env.SYSTEMBOLAGET_API_KEY;
    } else {
      process.env.SYSTEMBOLAGET_API_KEY = originalEnv;
    }
    vi.restoreAllMocks();
  });

  async function get(query: string) {
    const { GET } = await import("@/app/api/systembolaget/stock/route");
    return GET(
      new NextRequest(`http://localhost/api/systembolaget/stock?${query}`),
    );
  }

  it("returns store mode with fetchedAt and cache headers", async () => {
    global.fetch = vi.fn(async () =>
      jsonResponse({
        productId: "507849",
        storeId: "0102",
        stock: 4,
        shelf: "Hylla 12",
        isInStoreAssortment: true,
      }),
    ) as unknown as typeof fetch;

    const res = await get("storeId=0102&productIds=507849");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=900, stale-while-revalidate=300",
    );
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const body = await res.json();
    expect(body.mode).toBe("store");
    expect(body.storeId).toBe("0102");
    expect(typeof body.fetchedAt).toBe("string");
    expect(Number.isNaN(Date.parse(body.fetchedAt))).toBe(false);
    expect(body.items["507849"]).toEqual({
      stock: 4,
      shelf: "Hylla 12",
      isInStoreAssortment: true,
    });
  });

  it("rejects missing mode, mutual exclusivity, and invalid ids", async () => {
    expect((await get("productIds=1")).status).toBe(400);
    expect(
      (await get("storeId=0102&city=Stockholm&productIds=1")).status,
    ).toBe(400);
    expect((await get("storeId=../x&productIds=1")).status).toBe(400);
    expect((await get("storeId=0102&productIds=abc")).status).toBe(400);

    const tooMany = Array.from({ length: 26 }, (_, i) => String(i + 1)).join(
      ",",
    );
    expect((await get(`storeId=0102&productIds=${tooMany}`)).status).toBe(400);
  });

  it("supports city mode aggregation", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/sitesearch/site")) {
        return jsonResponse({
          siteSearchResults: [
            {
              siteId: "0102",
              alias: "a",
              displayName: "A",
              streetAddress: "S",
              city: "Stockholm",
              county: "C",
              isAgent: false,
              isBlocked: false,
              isOpen: true,
            },
            {
              siteId: "0104",
              alias: "b",
              displayName: "B",
              streetAddress: "S",
              city: "Stockholm",
              county: "C",
              isAgent: false,
              isBlocked: false,
              isOpen: true,
            },
            {
              siteId: "0199",
              alias: "ombud",
              displayName: "O",
              streetAddress: "S",
              city: "Stockholm",
              county: "C",
              isAgent: true,
              isBlocked: false,
              isOpen: true,
            },
          ],
        });
      }
      if (url.includes("/stockbalance/store/")) {
        const storeId = /store\/([^/]+)\//.exec(url)?.[1];
        return jsonResponse({
          productId: "507849",
          storeId,
          stock: storeId === "0102" ? 1 : 2,
          shelf: "X",
          isInStoreAssortment: true,
        });
      }
      return new Response("nope", { status: 404 });
    }) as unknown as typeof fetch;

    const res = await get("city=Stockholm&productIds=507849");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("city");
    expect(body.city).toBe("Stockholm");
    expect(body.storeIds).toEqual(["0102", "0104"]);
    expect(body.storeCount).toBe(2);
    expect(body.items["507849"]).toEqual({
      stock: 3,
      shelf: null,
      isInStoreAssortment: true,
      storesWithStock: 2,
    });
    expect(typeof body.fetchedAt).toBe("string");
  });

  it("supports storeIds mode and returns 503 when all upstream calls fail", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;

    const res = await get("storeIds=0102,0104&productId=507849");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.unavailable).toBe(true);
    expect(body.mode).toBe("stores");
    expect(body.items).toEqual({});
    expect(typeof body.fetchedAt).toBe("string");
  });
});
