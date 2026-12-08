/**
 * PDP six-bottle rule — alternative A (dynamic source link) or B (static fallback).
 *
 * Juliette: A only when {källa} names exactly one sender with a unique
 * customer-facing label, and the href shows only that sender’s wines
 * (never a bare region when two wholesalers share it). Mixed-box label
 * matches the cart (never a hidden wholesaler company name — including
 * in URLs, analytics, and the DOM).
 */

import {
  formatPackingSourceCustomerLabel,
  formatPackingSourceMidSentenceLabel,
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
import { wholesalerPublicPackSlug } from "@/lib/pdp/public-pack-slug";

/** Shop query that filters PLP to one packing source via a public slug. */
export const PDP_PACKING_SOURCE_QUERY = "fpack";

export type SixPackSourceCatalogEntry = {
  /** resolvePackingSource().id — internal only, never in URLs. */
  packingSourceId: string;
  kind: PackingSourceKind;
  /** Customer-facing chip/title label (producer display name or Blandlåda från …). */
  customerLabel: string;
  /**
   * Mid-sentence link text for wholesalers (`blandlådan från …` /
   * `the … mixed box`). Same as customerLabel for producers.
   */
  linkLabel?: string;
  /** wines.region when wholesaler (for public slug). */
  region?: string | null;
  /**
   * Public fpack slug for wholesalers (`blandlada-languedoc-{hash}`).
   * Null for producers (they use collection paths).
   */
  publicSlug: string | null;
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
  /** Chip / title form (never wholesaler company name). */
  label: string;
  /** Mid-sentence link text (definite article / “the … mixed box”). */
  linkLabel: string;
  /** Shop href filtered to this sender only (public slug / producer path). */
  href: string;
  /**
   * Preposition for the sentence: producers use “från/from”,
   * mixed boxes use “i/in” (avoid “från Blandlåda från …”).
   */
  linkPreposition: "from" | "in";
};

export type PdpSixPackSourceFallback = {
  mode: "fallback";
  sourceType: PackingSourceKind | null;
  label: null;
  linkLabel: null;
  href: null;
  linkPreposition: null;
};

export type PdpSixPackSourceResult =
  | PdpSixPackSourceLinked
  | PdpSixPackSourceFallback;

function publicPackShopHref(publicSlug: string, locale: AppLocale): string {
  const base = shopPathForLocale(locale);
  const params = new URLSearchParams({
    [PDP_PACKING_SOURCE_QUERY]: publicSlug,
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
 *   exactly one packing source in `catalog`; href uses fpack=blandlada-…-{hash}
 *   (never the company name).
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
        linkLabel: null,
        href: null,
        linkPreposition: null,
      };
    }
    return {
      mode: "linked",
      sourceType: "producer",
      label: shown,
      linkLabel: shown,
      linkPreposition: "from",
      // Producer collection path shows only that producer’s wines.
      href: producerShopPathFromName(legal, locale),
    };
  }

  // Wholesaler / mixed box — cart chip label for uniqueness, mid-sentence for link.
  const label = formatPackingSourceCustomerLabel({
    kind: "wholesaler",
    regions: input.region ? [input.region] : [],
    locale,
  });
  const linkLabel = formatPackingSourceMidSentenceLabel({
    kind: "wholesaler",
    regions: input.region ? [input.region] : [],
    locale,
  });
  const catalog = input.catalog ?? [];
  const owners = countLabelOwners(catalog, label);
  // Must be exactly one sender with this customer-facing name.
  // Juliette: each packing source must have a unique customer-facing name.
  // If two wholesalers collapse to the same Blandlåda/Mixed-box label (e.g.
  // two Languedoc senders → "Blandlåda från Languedoc"), a shop link would be
  // ambiguous — fall back to B (no link) and warn so ops can rename sources.
  if (owners !== 1) {
    if (owners > 1) {
      console.warn(
        "[pdp] six-pack source label is not unique — using fallback B (no link)",
        {
          customerLabel: label,
          ownerCount: owners,
          region: input.region ?? null,
        },
      );
    }
    return {
      mode: "fallback",
      sourceType: "wholesaler",
      label: null,
      linkLabel: null,
      href: null,
      linkPreposition: null,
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
      linkLabel: null,
      href: null,
      linkPreposition: null,
    };
  }

  const publicSlug =
    self.publicSlug ??
    wholesalerPublicPackSlug(input.region, source.id);
  // Refuse if the public slug is shared by another packing source in catalog.
  const slugOwners = new Set(
    catalog
      .filter((row) => row.publicSlug === publicSlug)
      .map((row) => row.packingSourceId),
  );
  if (slugOwners.size !== 1 || !slugOwners.has(source.id)) {
    return {
      mode: "fallback",
      sourceType: "wholesaler",
      label: null,
      linkLabel: null,
      href: null,
      linkPreposition: null,
    };
  }

  return {
    mode: "linked",
    sourceType: "wholesaler",
    label,
    linkLabel,
    linkPreposition: "in",
    href: publicPackShopHref(publicSlug, locale),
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
      linkLabel: label || source.displayName,
      region: wine.region ?? null,
      publicSlug: null,
    };
  }
  const customerLabel = formatPackingSourceCustomerLabel({
    kind: "wholesaler",
    regions: wine.region ? [wine.region] : [],
    locale,
  });
  const linkLabel = formatPackingSourceMidSentenceLabel({
    kind: "wholesaler",
    regions: wine.region ? [wine.region] : [],
    locale,
  });
  return {
    packingSourceId: source.id,
    kind: "wholesaler",
    customerLabel,
    linkLabel,
    region: wine.region ?? null,
    publicSlug: wholesalerPublicPackSlug(wine.region, source.id),
  };
}

/** Region label helper re-export for tests. */
export { wholesalerBoxRegionLabel };
