import { unstable_cache } from "next/cache";

import { getCrowdvineProductByHandle } from "@/lib/crowdvine/product-by-handle-data";
import { PDP_REVALIDATE_SECONDS } from "@/lib/crowdvine/pdp-static-params";
import {
  PDP_PRODUCT_CACHE_TAG,
  pdpProductHandleTag,
} from "@/lib/crowdvine/revalidate-wine-storefront";
import type { AppLocale } from "@/lib/i18n/locale";
import type { Product } from "@/lib/shopify/types";

/** Thrown inside unstable_cache so a PDP miss is never stored as a cached null. */
export class PdpProductCacheMissError extends Error {
  constructor() {
    super("PDP_PRODUCT_CACHE_MISS");
    this.name = "PdpProductCacheMissError";
  }
}

export async function fetchCachedProductForLocale(
  handle: string,
  locale: AppLocale,
  isB2BSite: boolean,
): Promise<Product | null> {
  const fetchProduct = () =>
    getCrowdvineProductByHandle({ handle, locale, isB2BSite });

  // Dirty Wine stock must be live. B2C keeps the ISR read-through cache.
  if (isB2BSite || process.env.NODE_ENV === "development") {
    return fetchProduct();
  }

  const readThrough = unstable_cache(
    async (): Promise<Product> => {
      const product = await fetchProduct();
      if (!product) throw new PdpProductCacheMissError();
      return product;
    },
    ["pdp-product", "v2-full-pallet-shipping", handle, locale, "b2c"],
    {
      revalidate: PDP_REVALIDATE_SECONDS,
      tags: [PDP_PRODUCT_CACHE_TAG, pdpProductHandleTag(handle)],
    },
  );

  try {
    return await readThrough();
  } catch (error) {
    if (error instanceof PdpProductCacheMissError) return null;
    if (
      error instanceof Error &&
      error.message === "PDP_PRODUCT_CACHE_MISS"
    ) {
      return null;
    }
    throw error;
  }
}
