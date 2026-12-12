import type { AppLocale } from "@/lib/i18n/locale";
import { producerPublicHrefFromSlug } from "@/lib/i18n/localized-routes";
import { translate } from "@/lib/i18n/messages";
import {
  formatProducerCertification,
  formatProducerLapsedOrganicFarming,
  formatWineColorSpec,
} from "@/lib/product/wine-enrichment";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import { formatMoney } from "@/lib/shopping-context/format";
import type { Product } from "@/lib/shopify/types";
import { isSeedLapsedOrganicProducer } from "@/lib/shop/verified-organic-producers";

export const PRODUCER_BAND_MAX_WINES = 4;

type ColorGroupKey =
  | "red"
  | "white"
  | "rose"
  | "orange"
  | "sparkling"
  | "other";

const COLOR_GROUP_ORDER: ColorGroupKey[] = [
  "red",
  "white",
  "rose",
  "orange",
  "sparkling",
  "other",
];

function colorGroupKey(color: string | null | undefined): ColorGroupKey {
  const c = (color ?? "").toLowerCase();
  if (c.includes("sparkling") || c.includes("mousserande")) return "sparkling";
  if (c.includes("orange")) return "orange";
  if (c.includes("rose") || c.includes("rosé")) return "rose";
  if (c.includes("white") || c.includes("vit")) return "white";
  if (c.includes("red") || c.includes("röd") || c.includes("rott")) return "red";
  return "other";
}

function productColor(product: Product): string | null {
  return (
    product.wineEnrichment?.color ??
    product.tags?.find((t) =>
      /red|white|orange|rosé|rose|sparkling|rött|vitt|mousserande/i.test(t),
    ) ??
    null
  );
}

function productListPriceSek(product: Product): number {
  const list = getProductListPriceSek(product);
  if (list != null) return list;
  const amount = Number(product.priceRange?.minVariantPrice?.amount);
  return Number.isFinite(amount) ? amount : 0;
}

/**
 * Same order as the public producer page wine list:
 * color groups (red → white → rosé → orange → sparkling → other), then price, then name.
 */
export function orderWinesLikeProducerPage(wines: Product[]): Product[] {
  const buckets = new Map<ColorGroupKey, Product[]>();
  for (const wine of wines) {
    const key = colorGroupKey(productColor(wine));
    const list = buckets.get(key) ?? [];
    list.push(wine);
    buckets.set(key, list);
  }
  for (const list of buckets.values()) {
    list.sort(
      (a, b) =>
        productListPriceSek(a) - productListPriceSek(b) ||
        a.title.localeCompare(b.title, "sv"),
    );
  }
  return COLOR_GROUP_ORDER.flatMap((key) => buckets.get(key) ?? []);
}

/**
 * Sibling wines for ProducerBand: published/in-stock same-producer wines,
 * excluding the current PDP wine, in producer-page order. Uncapped.
 */
export function selectProducerBandSiblings(
  current: Pick<Product, "id" | "handle">,
  sameProducerWines: Product[],
): Product[] {
  const siblings = sameProducerWines.filter(
    (w) =>
      w.id !== current.id &&
      w.handle !== current.handle &&
      w.productType === "wine",
  );
  return orderWinesLikeProducerPage(siblings);
}

/** Display at most 4 sibling cards. */
export function sliceProducerBandWines(
  siblings: Product[],
  limit = PRODUCER_BAND_MAX_WINES,
): Product[] {
  return siblings.slice(0, limit);
}

/**
 * `{n}` for Link 2: total published in-stock wines from the producer,
 * including the current PDP wine.
 */
export function producerBandCatalogTotal(siblingCount: number): number {
  return Math.max(0, siblingCount) + 1;
}

export function producerBandShowSeeAllLink(siblingCount: number): boolean {
  return siblingCount > PRODUCER_BAND_MAX_WINES;
}

/** Desktop (≥lg) card width class — narrows for 0/1 siblings so no empty white field. */
export function producerBandCardWidthClass(siblingCount: number): string {
  if (siblingCount <= 0) {
    // 2 columns of a 4-col grid: 2*col + 1*gap, col = (100% - 82px) / 4
    // (82px = card padding 32 + borders 2 + three 16px gaps.)
    return "w-full lg:w-[calc(2*((100%-82px)/4)+16px)]";
  }
  if (siblingCount === 1) {
    // 3 columns: 3*col + 2*gap
    return "w-full lg:w-[calc(3*((100%-82px)/4)+32px)]";
  }
  return "w-full";
}

/** Desktop text block column span inside the 4-col (or 3-col for 1 sibling) grid. */
export function producerBandTextColSpanClass(siblingCount: number): string {
  if (siblingCount <= 0) return "col-span-full";
  if (siblingCount === 1) return "col-span-full lg:col-span-2";
  if (siblingCount === 2) return "col-span-full lg:col-span-2";
  if (siblingCount === 3) return "col-span-full lg:col-span-1";
  // 4+: text on its own full-width row above the wines
  return "col-span-full";
}

export function producerBandGridClass(siblingCount: number): string {
  // Mobile 2-col; tablet 3-col; desktop 4-col (3-col only when exactly 1 sibling).
  if (siblingCount === 1) {
    return "grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-x-4 md:gap-y-6 lg:grid-cols-3 lg:gap-x-4 lg:gap-y-6";
  }
  return "grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-x-4 md:gap-y-6 lg:grid-cols-4 lg:gap-x-4 lg:gap-y-6";
}

export function splitWineTitle(title: string): {
  name: string;
  vintage: string | null;
} {
  const trimmed = title.trim();
  const vintageMatch = trimmed.match(/\s((?:19|20)\d{2})$/);
  if (!vintageMatch || vintageMatch.index == null) {
    return { name: trimmed, vintage: null };
  }
  return {
    name: trimmed.slice(0, vintageMatch.index).trim() || trimmed,
    vintage: vintageMatch[1] ?? null,
  };
}

export function producerBandWineMetaLine(
  product: Product,
  locale: AppLocale,
): string | null {
  const { vintage } = splitWineTitle(product.title);
  const color = formatWineColorSpec(productColor(product), locale);
  const parts = [color, vintage].filter(
    (p): p is string => Boolean(p && String(p).trim()),
  );
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function producerBandWinePriceLabel(
  product: Product,
  locale: AppLocale,
): string {
  const listPriceSek = getProductListPriceSek(product);
  const parsedAmount = Number(product.priceRange?.minVariantPrice?.amount);
  const amount =
    listPriceSek ?? (Number.isFinite(parsedAmount) ? parsedAmount : 0);
  const currency =
    product.priceRange?.minVariantPrice?.currencyCode || "SEK";
  return formatMoney(amount, currency, locale, { round: "round" });
}

export type ProducerBandLocationInput = {
  name?: string | null;
  region?: string | null;
  subregion?: string | null;
  certification?: string | null;
  certificationVerifiedUrl?: string | null;
  certificationInConversion?: boolean;
  certificationLapsed?: boolean;
};

/** `{region} · {subregion} · {farming/cert}` — omit empty segments. */
export function buildProducerBandLocationLine(
  producer: ProducerBandLocationInput,
  locale: AppLocale,
): string | null {
  const parts: string[] = [];
  const region = producer.region?.trim();
  const subregion = producer.subregion?.trim();
  if (region) parts.push(region);
  if (subregion) parts.push(subregion);

  const lapsed =
    producer.certificationLapsed === true ||
    isSeedLapsedOrganicProducer(producer.name);
  if (lapsed) {
    parts.push(formatProducerLapsedOrganicFarming(locale));
  } else {
    const cert = formatProducerCertification(
      producer.certification,
      locale,
      {
        certificationVerifiedUrl: producer.certificationVerifiedUrl,
        certificationInConversion: producer.certificationInConversion,
        certificationLapsed: false,
      },
    );
    if (cert) parts.push(cert);
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function producerBandHref(
  producerSlug: string | null | undefined,
  locale: AppLocale,
): string | null {
  return producerPublicHrefFromSlug(producerSlug, locale);
}

export function producerBandCopy(
  locale: AppLocale,
  producerName: string,
  catalogTotal: number,
) {
  return {
    kicker: translate(locale, "product.pdp.producerBandKicker"),
    empty: translate(locale, "product.pdp.producerBandEmpty", {
      producer: producerName,
    }),
    moreAbout: translate(locale, "product.pdp.producerBandMoreAbout", {
      producer: producerName,
    }),
    seeAll: translate(locale, "product.pdp.producerBandSeeAll", {
      n: catalogTotal,
      producer: producerName,
    }),
  };
}
