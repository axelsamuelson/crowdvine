import {
  resolvePackingSource,
  type PackingSourceInput,
} from "@/lib/cart/packing-source";
import { wholesalerPublicPackSlug } from "@/lib/pdp/public-pack-slug";
import type { Product } from "@/lib/shopify/types";

function productPackingInput(product: Product): PackingSourceInput {
  return {
    sourceType: product.sourceType,
    sourceName: product.sourceName,
    producerId: product.producerId,
    region: product.region,
  };
}

/**
 * Public fpack slug for a product (wholesaler only).
 * Encodes opaque packingSourceId token — never company name.
 */
export function publicPackSlugForProduct(product: Product): string | null {
  const source = resolvePackingSource(productPackingInput(product));
  if (source.kind !== "wholesaler") return null;
  return wholesalerPublicPackSlug(product.region, source.id);
}

/**
 * Filter PLP products by public fpack slug(s)
 * (`blandlada-languedoc-{hash}`).
 *
 * Exact slug match → exact packing source id (via the opaque hash token).
 * Region-only legacy slugs never match.
 */
export function filterProductsByPackingSource(
  products: Product[],
  publicSlugs: string[],
): Product[] {
  if (!publicSlugs.length) return products;
  const wanted = new Set(
    publicSlugs.map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
  if (wanted.size === 0) return products;

  return products.filter((product) => {
    const slug = publicPackSlugForProduct(product);
    return Boolean(slug && wanted.has(slug.toLowerCase()));
  });
}
