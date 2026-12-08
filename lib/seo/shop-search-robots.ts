import type { Metadata } from "next";
import { PDP_PACKING_SOURCE_QUERY } from "@/lib/pdp/six-pack-source";

type ShopSearchParams = { [key: string]: string | string[] | undefined };

function paramValues(
  value: string | string[] | undefined,
): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .filter((entry) => entry != null)
      .map((entry) => String(entry).trim())
      .filter(Boolean);
  }
  const trimmed = String(value).trim();
  return trimmed ? [trimmed] : [];
}

function hasActiveShopQueryParams(searchParams: ShopSearchParams | undefined): boolean {
  if (!searchParams) return false;

  return Object.values(searchParams).some((value) => paramValues(value).length > 0);
}

/** True when ?fpack= is present (mixed-box PLP filter). */
export function hasShopFpackParam(
  searchParams: ShopSearchParams | undefined,
): boolean {
  if (!searchParams) return false;
  return paramValues(searchParams[PDP_PACKING_SOURCE_QUERY]).length > 0;
}

/**
 * Filter/sort/search URLs should not be indexed.
 * fpack (and other shop queries) → noindex,follow.
 * Bare PLP without query params → undefined (page default / indexable).
 */
export function shopSearchParamsRobots(
  searchParams: ShopSearchParams | undefined,
): NonNullable<Metadata["robots"]> | undefined {
  if (!hasActiveShopQueryParams(searchParams)) return undefined;
  return { index: false, follow: true };
}

/**
 * When fpack is active, do not emit a canonical pointing at the clean shop
 * root (/vin or /wine) — the filtered URL is not that page (Margaux).
 */
export function shopSearchParamsCanonical(
  searchParams: ShopSearchParams | undefined,
  cleanCanonical: string,
): string | undefined {
  if (hasShopFpackParam(searchParams)) return undefined;
  return cleanCanonical;
}
