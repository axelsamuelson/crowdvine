import { generateProducerSlug } from "@/lib/producer-handle";

/**
 * Producers whose wines must never show as organically certified on PDP,
 * wine cards, shop organic filter, or Product JSON-LD Farming property.
 * Grape-growing registry links may still appear on the producer profile.
 */
export const ORGANIC_WINE_LABEL_EXCLUDED_PRODUCER_SLUGS = new Set([
  "clos-fantine",
  "la-graine-sauvage",
]);

/**
 * Individual wines outside a producer’s Ecocert coverage (Juliette 2026-11-22).
 * Mangourass 2022 is not on Thomas Chany’s current annex.
 */
export const ORGANIC_WINE_LABEL_EXCLUDED_HANDLES = new Set([
  "mangourass-2022",
]);

export type OrganicLabelExclusionContext = {
  wineHandle?: string | null;
  producerName?: string | null;
  producerSlug?: string | null;
};

function normalizeHandle(handle: string | null | undefined): string | null {
  const trimmed = handle?.trim().toLowerCase();
  return trimmed || null;
}

function resolveProducerSlug(
  context: OrganicLabelExclusionContext,
): string | null {
  const fromSlug = context.producerSlug?.trim().toLowerCase();
  if (fromSlug) return fromSlug;
  const fromName = context.producerName?.trim();
  if (!fromName) return null;
  return generateProducerSlug(fromName);
}

/** True when this wine must not be labelled organic / organic_certified. */
export function wineExcludesOrganicLabel(
  context: OrganicLabelExclusionContext,
): boolean {
  const handle = normalizeHandle(context.wineHandle);
  if (handle && ORGANIC_WINE_LABEL_EXCLUDED_HANDLES.has(handle)) {
    return true;
  }
  const slug = resolveProducerSlug(context);
  return Boolean(slug && ORGANIC_WINE_LABEL_EXCLUDED_PRODUCER_SLUGS.has(slug));
}

/**
 * Farming value for public PDP / JSON-LD / shop filter.
 * Strips `organic_certified` when the wine is on the exclusion list.
 */
export function publicFarmingValueForDisplay(
  farming: string | null | undefined,
  context: OrganicLabelExclusionContext,
): string | null {
  const trimmed = farming?.trim() || null;
  if (!trimmed) return null;
  if (
    trimmed === "organic_certified" &&
    wineExcludesOrganicLabel(context)
  ) {
    return null;
  }
  return trimmed;
}
