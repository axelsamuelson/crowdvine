import {
  resolvePackingSource,
  resolvePackingSourceId,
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
 * Never derived from source_name / company name.
 */
export function publicPackSlugForProduct(product: Product): string | null {
  const source = resolvePackingSource(productPackingInput(product));
  if (source.kind !== "wholesaler") return null;
  return wholesalerPublicPackSlug(product.region);
}

/**
 * Filter PLP products by public fpack slug(s) (`blandlada-languedoc`).
 *
 * Resolves each slug to a packing source only when exactly one sender in the
 * product set owns that slug — so the PLP never mixes two wholesalers that
 * share a region label, and never exposes company names in the URL.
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

  /** slug → set of internal packingSourceIds present among products. */
  const slugToIds = new Map<string, Set<string>>();
  for (const product of products) {
    const slug = publicPackSlugForProduct(product);
    if (!slug || !wanted.has(slug.toLowerCase())) continue;
    const id = resolvePackingSourceId(productPackingInput(product));
    const set = slugToIds.get(slug.toLowerCase()) ?? new Set<string>();
    set.add(id);
    slugToIds.set(slug.toLowerCase(), set);
  }

  const allowedIds = new Set<string>();
  for (const slug of wanted) {
    const ids = slugToIds.get(slug);
    // Only when the slug maps to exactly one sender.
    if (ids && ids.size === 1) {
      allowedIds.add([...ids][0]!);
    }
  }
  if (allowedIds.size === 0) return [];

  return products.filter((product) =>
    allowedIds.has(resolvePackingSourceId(productPackingInput(product))),
  );
}
