/**
 * Customer-facing packing-source slugs for PDP → shop links.
 * Never derived from wholesaler company names (Juliette).
 *
 * Format: `blandlada-{region}-{shortHash}` where shortHash is a stable opaque
 * token of packingSourceId (`wholesaler:normalized-name`). Region is for
 * readability; the hash selects the exact sender.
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
 * Opaque 8-char hex token of packingSourceId — never company name.
 * Isomorphic (no node:crypto) so PLP client filters can import this module.
 * FNV-1a 32-bit, hex-padded — stable across Node and browsers.
 */
export function packingSourceShortHash(packingSourceId: string): string {
  const input = String(packingSourceId ?? "");
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Public fpack value for a wholesaler / mixed box.
 * Stable across locales: `blandlada-{region}-{hash}` (region from wine, else france).
 * Never includes source_name / company name.
 */
export function wholesalerPublicPackSlug(
  region: string | null | undefined,
  packingSourceId: string,
): string {
  // Use EN region fallback ("France") so SV/EN share one slug.
  const regionLabel = wholesalerBoxRegionLabel(
    region?.trim() ? [region] : [],
    "en",
  );
  const regionSlug = slugifyPackLabel(regionLabel) || "france";
  const token = packingSourceShortHash(packingSourceId);
  return `blandlada-${regionSlug}-${token}`;
}

/**
 * Parse a public fpack slug into region slug + opaque sender token.
 * Returns null for legacy region-only slugs or malformed values.
 */
export function parseWholesalerPublicPackSlug(
  slug: string,
): { regionSlug: string; token: string } | null {
  const raw = String(slug ?? "")
    .trim()
    .toLowerCase();
  const match = /^blandlada-(.+)-([a-f0-9]{8})$/.exec(raw);
  if (!match) return null;
  return { regionSlug: match[1]!, token: match[2]! };
}

/**
 * Public slug for a catalog / product packing source.
 * Producers are not linked via fpack (they use /vin/{handle}).
 */
export function publicPackSlugForSource(args: {
  kind: PackingSourceKind;
  /** wines.region — wholesaler only. */
  region?: string | null;
  /** resolvePackingSource().id — required for opaque sender token. */
  packingSourceId: string;
  /** Unused for wholesaler slug (kept for API symmetry). */
  customerLabel?: string;
  locale?: AppLocale;
}): string | null {
  if (args.kind === "wholesaler") {
    return wholesalerPublicPackSlug(args.region, args.packingSourceId);
  }
  return null;
}
