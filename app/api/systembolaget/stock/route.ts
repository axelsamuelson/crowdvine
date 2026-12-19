import { NextRequest, NextResponse } from "next/server";

import {
  getSystembolagetMultiStoreStockBatch,
  getSystembolagetStoreStockBatch,
  isValidStoreId,
  MAX_CITY_LENGTH,
  NO_STORE_CACHE_CONTROL,
  parseProductIdsParam,
  parseStoreIdsParam,
  resolveStoreIdsForCity,
  STOCK_CACHE_CONTROL,
  STORE_STOCK_ROBOTS_HEADER,
} from "@/lib/systembolaget/store-stock";

/** City mode can fan out store×product upstream calls. */
export const maxDuration = 60;

type ErrorBody = { error: string };

function errorResponse(status: number, error: string) {
  return NextResponse.json(
    { error } satisfies ErrorBody,
    {
      status,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
        "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
      },
    },
  );
}

function unavailableStore(storeId: string) {
  return NextResponse.json(
    {
      mode: "store" as const,
      storeId,
      fetchedAt: new Date().toISOString(),
      items: {},
      unavailable: true,
    },
    {
      status: 503,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
        "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
      },
    },
  );
}

function unavailableCity(payload: {
  mode: "city" | "stores";
  city?: string;
  storeIds?: string[];
}) {
  return NextResponse.json(
    {
      ...payload,
      fetchedAt: new Date().toISOString(),
      items: {},
      unavailable: true,
    },
    {
      status: 503,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
        "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
      },
    },
  );
}

/**
 * GET /api/systembolaget/stock
 *
 * Modes (mutually exclusive):
 * - Single store: `?storeId=...&productIds=123,456` (or `productId=123`)
 * - City: `?city=Stockholm&productIds=...` (aggregates physical stores, capped)
 * - Explicit stores: `?storeIds=0102,0104&productIds=...` (max 25)
 *
 * `productIds` must be Systembolaget **`product_id`** values (digits from
 * `systembolaget_products.product_id`), **not** `product_number` (article
 * number). Wrong ids return zero stock for every store.
 *
 * Always includes `fetchedAt` (ISO) for "Lager uppdaterat {HH:MM}".
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const storeIdRaw = params.get("storeId")?.trim() ?? "";
  const cityRaw = params.get("city")?.trim() ?? "";
  const storeIdsRaw = params.get("storeIds");

  const modeCount =
    (storeIdRaw ? 1 : 0) + (cityRaw ? 1 : 0) + (storeIdsRaw ? 1 : 0);
  if (modeCount === 0) {
    return errorResponse(
      400,
      "Provide exactly one of storeId, city, or storeIds",
    );
  }
  if (modeCount > 1) {
    return errorResponse(
      400,
      "storeId, city, and storeIds are mutually exclusive",
    );
  }

  const parsedProducts = parseProductIdsParam(
    params.get("productIds"),
    params.get("productId"),
  );
  if (!parsedProducts.ok) {
    return errorResponse(400, parsedProducts.error);
  }
  const { productIds } = parsedProducts;
  const fetchedAt = new Date().toISOString();

  if (storeIdRaw) {
    if (!isValidStoreId(storeIdRaw)) {
      return errorResponse(
        400,
        `Invalid storeId "${storeIdRaw}" (expected 1–16 alphanumerics, _ or -)`,
      );
    }

    try {
      const result = await getSystembolagetStoreStockBatch(
        storeIdRaw,
        productIds,
      );
      if (result.allFailed) {
        return unavailableStore(storeIdRaw);
      }
      return NextResponse.json(
        {
          mode: "store" as const,
          storeId: storeIdRaw,
          fetchedAt,
          items: result.items,
          ...(result.partial ? { partial: true } : {}),
        },
        {
          status: 200,
          headers: {
            "Cache-Control": STOCK_CACHE_CONTROL,
            "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
          },
        },
      );
    } catch {
      return unavailableStore(storeIdRaw);
    }
  }

  if (cityRaw) {
    if (cityRaw.length > MAX_CITY_LENGTH) {
      return errorResponse(
        400,
        `city must be at most ${MAX_CITY_LENGTH} characters`,
      );
    }
    // Reject path-ish / control characters without treating normal Swedish
    // letters as invalid (validation is length + no slash / null bytes).
    if (/[/\0]/.test(cityRaw)) {
      return errorResponse(400, "Invalid city");
    }

    try {
      const resolved = await resolveStoreIdsForCity(cityRaw);
      if (resolved.storeIds.length === 0) {
        return NextResponse.json(
          {
            mode: "city" as const,
            city: resolved.city,
            storeIds: [],
            storeCount: 0,
            fetchedAt,
            items: Object.fromEntries(productIds.map((id) => [id, null])),
          },
          {
            status: 200,
            headers: {
              "Cache-Control": STOCK_CACHE_CONTROL,
              "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
            },
          },
        );
      }

      const result = await getSystembolagetMultiStoreStockBatch(
        resolved.storeIds,
        productIds,
      );
      if (result.allFailed) {
        return unavailableCity({
          mode: "city",
          city: resolved.city,
          storeIds: resolved.storeIds,
        });
      }

      return NextResponse.json(
        {
          mode: "city" as const,
          city: resolved.city,
          storeIds: result.storeIds,
          storeCount: resolved.storeCount,
          fetchedAt,
          items: result.items,
          ...(result.partial ? { partial: true } : {}),
        },
        {
          status: 200,
          headers: {
            "Cache-Control": STOCK_CACHE_CONTROL,
            "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
          },
        },
      );
    } catch {
      return unavailableCity({ mode: "city", city: cityRaw });
    }
  }

  const parsedStores = parseStoreIdsParam(storeIdsRaw);
  if (!parsedStores.ok) {
    return errorResponse(400, parsedStores.error);
  }

  try {
    const result = await getSystembolagetMultiStoreStockBatch(
      parsedStores.storeIds,
      productIds,
    );
    if (result.allFailed) {
      return unavailableCity({
        mode: "stores",
        storeIds: parsedStores.storeIds,
      });
    }
    return NextResponse.json(
      {
        mode: "stores" as const,
        storeIds: result.storeIds,
        fetchedAt,
        items: result.items,
        ...(result.partial ? { partial: true } : {}),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": STOCK_CACHE_CONTROL,
          "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
        },
      },
    );
  } catch {
    return unavailableCity({
      mode: "stores",
      storeIds: parsedStores.storeIds,
    });
  }
}
