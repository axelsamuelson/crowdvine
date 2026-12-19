import { NextRequest, NextResponse } from "next/server";

import {
  buildCitySummaries,
  MAX_STORE_QUERY_LENGTH,
  NO_STORE_CACHE_CONTROL,
  searchSystembolagetStores,
  STORE_STOCK_ROBOTS_HEADER,
  STORES_CACHE_CONTROL,
} from "@/lib/systembolaget/store-stock";

/**
 * GET /api/systembolaget/stores?q=...
 *
 * Optional `q` (trimmed, max 80). On empty `q`, also returns `cities`
 * (`{ city, storeCount }[]` sorted by storeCount desc) for "Vanliga städer".
 * Store objects keep `isAgent` so the UI can exclude ombud from city counts.
 */
export async function GET(request: NextRequest) {
  const rawQ = request.nextUrl.searchParams.get("q");
  const q = (rawQ ?? "").trim();
  if (q.length > MAX_STORE_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `q must be at most ${MAX_STORE_QUERY_LENGTH} characters` },
      {
        status: 400,
        headers: {
          "Cache-Control": NO_STORE_CACHE_CONTROL,
          "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
        },
      },
    );
  }

  try {
    const stores = await searchSystembolagetStores(q);
    const body: {
      stores: typeof stores;
      cities?: ReturnType<typeof buildCitySummaries>;
    } = { stores };

    if (!q) {
      body.cities = buildCitySummaries(stores);
    }

    return NextResponse.json(body, {
      status: 200,
      headers: {
        "Cache-Control": STORES_CACHE_CONTROL,
        "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
      },
    });
  } catch {
    return NextResponse.json(
      { stores: [], unavailable: true },
      {
        status: 503,
        headers: {
          "Cache-Control": NO_STORE_CACHE_CONTROL,
          "X-Robots-Tag": STORE_STOCK_ROBOTS_HEADER,
        },
      },
    );
  }
}
