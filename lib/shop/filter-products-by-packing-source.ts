import {
  resolvePackingSourceId,
  type PackingSourceInput,
} from "@/lib/cart/packing-source";
import type { Product } from "@/lib/shopify/types";

/**
 * Filter PLP products to a single packing source id (`producer:…` / `wholesaler:…`).
 * Used by PDP six-pack source links (alternative A).
 */
export function filterProductsByPackingSource(
  products: Product[],
  packingSourceIds: string[],
): Product[] {
  if (!packingSourceIds.length) return products;
  const wanted = new Set(
    packingSourceIds.map((id) => id.trim().toLowerCase()).filter(Boolean),
  );
  if (wanted.size === 0) return products;

  return products.filter((product) => {
    const input: PackingSourceInput = {
      sourceType: product.sourceType,
      sourceName: product.sourceName,
      producerId: product.producerId,
    };
    const id = resolvePackingSourceId(input).toLowerCase();
    return wanted.has(id);
  });
}
