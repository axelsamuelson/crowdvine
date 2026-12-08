/**
 * Customer-facing packing-source slugs for PDP → shop links.
 * Never derived from wholesaler company names (Juliette).
 */

import type { AppLocale } from "@/lib/i18n/locale";
import { wholesalerBoxRegionLabel } from "@/lib/cart/packing-source-display";
import type { PackingSourceKind } from "@/lib/cart/packing-source";

/** Fold accents / Swedish letters for URL-safe slugs. */
export function slugifyPackLabel(raw: string): string {
  return String(raw ?? "")
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/å/g, "a")
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Public fpack value for a wholesaler / mixed box.
 * Stable across locales: `blandlada-{region}` (region from wine, else france).
 * Never includes source_name / company name.
 */
export function wholesalerPublicPackSlug(
  region: string | null | undefined,
): string {
  // Use EN region fallback ("France") so SV/EN share one slug.
  const regionLabel = wholesalerBoxRegionLabel(
    region?.trim() ? [region] : [],
    "en",
  );
  const regionSlug = slugifyPackLabel(regionLabel) || "france";
  return `blandlada-${regionSlug}`;
}

/**
 * Public slug for a catalog / product packing source.
 * Producers are not linked via fpack (they use /vin/{handle}).
 */
export function publicPackSlugForSource(args: {
  kind: PackingSourceKind;
  /** wines.region — wholesaler only. */
  region?: string | null;
  /** Unused for wholesaler slug (kept for API symmetry). */
  customerLabel?: string;
  locale?: AppLocale;
}): string | null {
  if (args.kind === "wholesaler") {
    return wholesalerPublicPackSlug(args.region);
  }
  return null;
}
