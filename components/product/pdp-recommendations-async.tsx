import { Suspense } from "react";

import { ProducerBand } from "@/components/product/producer-band";
import { PdpRecommendationsSection } from "@/components/product/pdp-recommendations-section";
import { fetchPdpRecommendationsForWine } from "@/lib/crowdvine/pdp-recommendations-data";
import type { AppLocale } from "@/lib/i18n/locale";
import { generateProducerSlug } from "@/lib/producer-handle";
import { producerDisplayName } from "@/lib/producer-display-name";
import { loadProducerBandMeta } from "@/lib/product/producer-band-meta";
import { selectProducerBandSiblings } from "@/lib/product/producer-band";
import type { PdpRecommendationsResult } from "@/lib/product/recommendations";
import type { Product } from "@/lib/shopify/types";

async function PdpRecommendationsBody({
  product,
  locale,
  isB2BSite,
  recommendationsPromise,
}: {
  product: Product;
  locale: AppLocale;
  isB2BSite: boolean;
  recommendationsPromise?: Promise<PdpRecommendationsResult | null>;
}) {
  const recommendations =
    (await (recommendationsPromise ??
      fetchPdpRecommendationsForWine(product, { isB2BSite }).catch(() => ({
        sameProducer: [],
        similar: [],
        items: [],
      })))) ?? {
      sameProducer: [],
      similar: [],
      items: [],
    };

  const shownProducerName = producerDisplayName({
    name: product.producerName,
    display_name: product.producerDisplayName,
  });

  const producerSlug =
    product.producerName?.trim() &&
    product.producerName.trim() !== "Unknown Producer"
      ? generateProducerSlug(product.producerName)
      : null;

  const siblingWines =
    product.productType === "wine" && recommendations.sameProducer.length
      ? selectProducerBandSiblings(
          product,
          recommendations.sameProducer.map((r) => r.product),
        )
      : [];

  const producerMeta =
    product.productType === "wine" && shownProducerName
      ? await loadProducerBandMeta(producerSlug, locale).catch(() => null)
      : null;

  return (
    <>
      {product.productType === "wine" && shownProducerName ? (
        <ProducerBand
          producerName={shownProducerName}
          producerSlug={producerSlug}
          locale={locale}
          siblingWines={siblingWines}
          intro={producerMeta?.intro ?? null}
          location={
            producerMeta?.location ?? {
              name: product.producerName,
              region: product.producerLocation?.region ?? null,
              subregion: product.producerLocation?.subregion ?? null,
            }
          }
          productId={product.id}
        />
      ) : null}

      {recommendations.sameProducer.length > 0 ||
      recommendations.similar.length > 0 ? (
        <PdpRecommendationsSection
          recommendations={recommendations}
          productId={product.id}
        />
      ) : null}
    </>
  );
}

/** Streams PDP recommendations (+ ProducerBand) without blocking above-the-fold HTML. */
export function PdpRecommendationsAsync({
  product,
  locale,
  isB2BSite = false,
  recommendationsPromise,
}: {
  product: Product;
  locale: AppLocale;
  isB2BSite?: boolean;
  /** Prefetched in parallel with competitor/pallet work. */
  recommendationsPromise?: Promise<PdpRecommendationsResult | null>;
}) {
  if (product.productType !== "wine") return null;

  return (
    <Suspense fallback={null}>
      <PdpRecommendationsBody
        product={product}
        locale={locale}
        isB2BSite={isB2BSite}
        recommendationsPromise={recommendationsPromise}
      />
    </Suspense>
  );
}
