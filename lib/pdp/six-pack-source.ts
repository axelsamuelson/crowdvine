/**
 * PDP six-bottle rule — alternative A (dynamic source link) or B (static fallback).
 *
 * Juliette: A only when {källa} names exactly one sender with a unique
 * customer-facing label, and the href shows only that sender’s wines
 * (never a bare region when two wholesalers share it). Mixed-box label
 * matches the cart (never a hidden wholesaler company name).
 */

import {
  formatPackingSourceCustomerLabel,
  wholesalerBoxRegionLabel,
} from "@/lib/cart/packing-source-display";
import {
  resolvePackingSource,
  type PackingSourceInput,
  type PackingSourceKind,
} from "@/lib/cart/packing-source";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  producerShopPathFromName,
  shopPathForLocale,
} from "@/lib/i18n/localized-routes";
import { producerDisplayName } from "@/lib/producer-display-name";

/** Shop query that filters PLP to one packing source (`producer:…` / `wholesaler:…`). */
export const PDP_PACKING_SOURCE_QUERY = "fpack";

export type SixPackSourceCatalogEntry = {
  /** resolvePackingSource().id */
  packingSourceId: string;
  kind: PackingSourceKind;
  /** Customer-facing label (producer display name or Blandlåda från …). */
  customerLabel: string;
};

export type ResolvePdpSixPackSourceInput = PackingSourceInput & {
  locale: AppLocale;
  /** Legal producers.name — used for producer shop path (never display_name alone). */
  legalProducerName?: string | null;
  /** producers.display_name for customer label. */
  producerDisplayName?: string | null;
  /**
   * Other live packing sources’ customer labels (same kind of uniqueness set).
   * Required for wholesaler A; producers are unique by producer_id.
   */
  catalog?: ReadonlyArray<SixPackSourceCatalogEntry>;
};

export type PdpSixPackSourceLinked = {
  mode: "linked";
  sourceType: PackingSourceKind;
  /** Customer-facing {källa} text (never wholesaler company name). */
  label: string;
  /** Shop href filtered to this sender only. */
  href: string;
};

export type PdpSixPackSourceFallback = {
  mode: "fallback";
  sourceType: PackingSourceKind | null;
  label: null;
  href: null;
};

export type PdpSixPackSourceResult =
  | PdpSixPackSourceLinked
  | PdpSixPackSourceFallback;

function packingSourceShopHref(
  packingSourceId: string,
  locale: AppLocale,
): string {
  const base = shopPathForLocale(locale);
  const params = new URLSearchParams({
    [PDP_PACKING_SOURCE_QUERY]: packingSourceId,
  });
  return `${base}?${params.toString()}`;
}

function countLabelOwners(
  catalog: ReadonlyArray<SixPackSourceCatalogEntry>,
  label: string,
): number {
  const key = label.trim().toLowerCase();
  if (!key) return 0;
  const owners = new Set<string>();
  for (const row of catalog) {
    if (row.customerLabel.trim().toLowerCase() === key) {
      owners.add(row.packingSourceId);
    }
  }
  return owners.size;
}

/**
 * Resolve alternative A vs B for the PDP six-bottle line.
 *
 * - Producer: A when producer_id + customer name exist → producer shop collection.
 * - Wholesaler (mixed box): A only when the cart-style Blandlåda label maps to
 *   exactly one packing source in `catalog`; href uses fpack=wholesaler:… so the
 *   PLP shows only that sender (not region-only).
 * - Otherwise B (static fallback, no link).
 */
export function resolvePdpSixPackSource(
  input: ResolvePdpSixPackSourceInput,
): PdpSixPackSourceResult {
  const locale = input.locale;
  const source = resolvePackingSource(input);

  if (source.kind === "producer") {
    const legal = String(input.legalProducerName ?? "").trim();
    const shown = producerDisplayName({
      name: legal || null,
      display_name: input.producerDisplayName,
    });
    const producerId = String(input.producerId ?? "").trim();
    if (
      !producerId ||
      producerId === "unknown-producer" ||
      !shown ||
      shown === "Unknown Producer" ||
      !legal ||
      legal === "Unknown Producer"
    ) {
      return {
        mode: "fallback",
        sourceType: "producer",
        label: null,
        href: null,
      };
    }
    return {
      mode: "linked",
      sourceType: "producer",
      label: shown,
      // Producer collection path shows only that producer’s wines.
      href: producerShopPathFromName(legal, locale),
    };
  }

  // Wholesaler / mixed box — cart label, never company name.
  const label = formatPackingSourceCustomerLabel({
    kind: "wholesaler",
    regions: input.region ? [input.region] : [],
    locale,
  });
  const catalog = input.catalog ?? [];
  const owners = countLabelOwners(catalog, label);
  // Must be exactly one sender with this customer-facing name.
  if (owners !== 1) {
    return {
      mode: "fallback",
      sourceType: "wholesaler",
      label: null,
      href: null,
    };
  }
  // Catalog must include this source id under that unique label.
  const self = catalog.find(
    (row) =>
      row.packingSourceId === source.id &&
      row.customerLabel.trim().toLowerCase() === label.trim().toLowerCase(),
  );
  if (!self || source.key === "unknown-wholesaler") {
    return {
      mode: "fallback",
      sourceType: "wholesaler",
      label: null,
      href: null,
    };
  }

  return {
    mode: "linked",
    sourceType: "wholesaler",
    label,
    href: packingSourceShopHref(source.id, locale),
  };
}

/** Build a catalog row from wine packing fields (for uniqueness checks). */
export function sixPackSourceCatalogEntryFromWine(
  wine: PackingSourceInput & {
    legalProducerName?: string | null;
    producerDisplayName?: string | null;
  },
  locale: AppLocale,
): SixPackSourceCatalogEntry {
  const source = resolvePackingSource(wine);
  if (source.kind === "producer") {
    const legal = String(wine.legalProducerName ?? "").trim();
    const label = producerDisplayName({
      name: legal || null,
      display_name: wine.producerDisplayName,
    });
    return {
      packingSourceId: source.id,
      kind: "producer",
      customerLabel: label || source.displayName,
    };
  }
  return {
    packingSourceId: source.id,
    kind: "wholesaler",
    customerLabel: formatPackingSourceCustomerLabel({
      kind: "wholesaler",
      regions: wine.region ? [wine.region] : [],
      locale,
    }),
  };
}

/** Region label helper re-export for tests. */
export { wholesalerBoxRegionLabel };
