import { Suspense, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { CartSourceProviderConditional } from "@/components/cart/cart-source-provider-conditional";
import { AddToCartConditional } from "@/components/cart/add-to-cart-conditional";
import { ServerListPrice } from "@/components/commerce/server-list-price";
import { PageLayoutServer } from "@/components/layout/page-layout-server";
import { isDirectBoxCheckoutEnabled } from "@/lib/commerce/fulfillment-channel";
import { PalletZoneStatusProvider } from "@/components/pdp/pallet-zone-status-provider";
import Prose from "@/components/prose";
import { ProductBreadcrumbs } from "@/components/product/product-breadcrumbs";
import { WineEnrichmentSpecs } from "@/components/product/wine-enrichment-specs";
import { WineStyleScale } from "@/components/product/wine-style-scale";
import { hasEnrichmentSpecs } from "@/lib/product/wine-enrichment";
import { WinePdpEnrichment } from "@/components/product/wine-pdp-enrichment";
import { WINE_ENRICHMENT_DROPDOWN_LIST_CLASS } from "@/components/product/wine-enrichment-collapsible";
import { PdpHeroBadges } from "@/components/pdp/pdp-hero-badges";
import { WinePdpHeroBox } from "@/components/product/wine-pdp-hero-box";
import { WinePdpColorCategoryLink } from "@/components/product/wine-pdp-color-category-link";
import {
  CompetitorOffersSection,
  type CompetitorOffer,
} from "@/components/product/competitor-offers-section";
import { MobileGallerySlider } from "@/app/product/[handle]/components/mobile-gallery-slider";
import { DesktopGallery } from "@/app/product/[handle]/components/desktop-gallery";
import { DesktopGalleryWrapper } from "@/app/product/[handle]/components/desktop-gallery-wrapper";
import { ProductHeroPrice } from "@/app/product/[handle]/components/product-hero-price";
import { ProducerBand } from "@/components/product/producer-band";
import { WineProducerMap } from "@/components/product/wine-producer-map";
import { CasePurchaseHelpTrigger } from "@/components/cart/case-purchase-help-trigger";
import { PdpBuyColumn } from "@/components/product/pdp-buy-column";
import { loadSixPackSourceCatalog } from "@/lib/pdp/load-six-pack-source-catalog";
import { resolvePdpSixPackSource } from "@/lib/pdp/six-pack-source";

// Below-fold carousel (framer-motion + ProductCard). Keep enrichment SSR'd in the
// buy column so deferred mount does not inflate desktop CLS.
const PdpRecommendationsSection = dynamic(
  () =>
    import("@/components/product/pdp-recommendations-section").then(
      (m) => m.PdpRecommendationsSection,
    ),
  { loading: () => null },
);
import type { PdpRecommendationsResult } from "@/lib/product/recommendations";
import { selectProducerBandSiblings } from "@/lib/product/producer-band";
import type { AppLocale } from "@/lib/i18n/locale";
import type { ZoneStatusPayload } from "@/lib/pallet/zone-status";
import { generateProducerSlug } from "@/lib/producer-handle";
import { producerDisplayName } from "@/lib/producer-display-name";
import type { Product } from "@/lib/shopify/types";

interface ProductPdpLayoutProps {
  product: Product;
  locale?: AppLocale;
  competitorOffers?: CompetitorOffer[];
  recommendations?: PdpRecommendationsResult | null;
  /**
   * Streamed below-fold recommendations (siblings + carousel).
   * When set, replaces the sync `recommendations` render path.
   */
  belowFold?: ReactNode;
  /** SSR pallet fill snapshot for no-JS / first paint. */
  initialPalletStatus?: ZoneStatusPayload | null;
  compareAtPrice?: ReactNode;
  /** e.g. WineBoxDiscountInfo for wine-box products */
  beforeSidebar?: ReactNode;
  /** Dev preview banner above the grid */
  devPreview?: ReactNode;
  /** Disable add-to-cart on dev preview pages */
  addToCartPreviewDisabled?: boolean;
}

export async function ProductPdpLayout({
  product,
  locale = "en",
  competitorOffers = [],
  recommendations = null,
  belowFold = null,
  initialPalletStatus = null,
  compareAtPrice,
  beforeSidebar,
  devPreview,
  addToCartPreviewDisabled = false,
}: ProductPdpLayoutProps) {
  const sixPackCatalog =
    product.productType === "wine"
      ? await loadSixPackSourceCatalog(locale)
      : [];
  const sixPackSource = resolvePdpSixPackSource({
    locale,
    sourceType: product.sourceType,
    sourceName: product.sourceName,
    producerId: product.producerId,
    region: product.region,
    legalProducerName: product.producerName,
    producerDisplayName: product.producerDisplayName,
    catalog: sixPackCatalog,
  });

  const showProducerMap =
    product.productType === "wine" &&
    Boolean(product.producerName) &&
    Boolean(
      product.producerLocation?.lat ||
        product.producerLocation?.lon ||
        product.producerLocation?.subregion ||
        product.producerLocation?.region,
    );

  const shownProducerName = producerDisplayName({
    name: product.producerName,
    display_name: product.producerDisplayName,
  });

  const producerMap = showProducerMap ? (
    <WineProducerMap
      producer={{
        name: shownProducerName || "Producent",
        lat: product.producerLocation?.lat,
        lon: product.producerLocation?.lon,
        subregion: product.producerLocation?.subregion,
        region: product.producerLocation?.region,
      }}
    />
  ) : null;

  // Slug from legal producers.name only — never display_name / shownProducerName.
  const producerSlug =
    product.producerName?.trim() &&
    product.producerName.trim() !== "Unknown Producer"
      ? generateProducerSlug(product.producerName)
      : null;

  const siblingWines =
    product.productType === "wine" && recommendations?.sameProducer?.length
      ? selectProducerBandSiblings(
          product,
          recommendations.sameProducer.map((r) => r.product),
        )
      : [];

  return (
    <CartSourceProviderConditional>
      <PageLayoutServer className="bg-muted" noPadding>
        {devPreview}

        <div className="flex min-h-max flex-col md:grid md:grid-cols-12 md:gap-sides">
          {/* Mobile gallery: full-bleed cream plate flush under header (§9b) */}
          <div className="col-span-full md:hidden" data-testid="pdp-mobile-gallery-slot">
            <Suspense fallback={null}>
              <MobileGallerySlider product={product} />
            </Suspense>
          </div>

          {/* Buy column scrolls normally — not sticky (§9b). Map lives here under fact boxes. */}
          <div className="col-span-5 flex min-h-max flex-col max-md:col-span-full max-md:px-sides max-md:pt-5 md:pl-sides md:pt-top-spacing 2xl:col-span-4" data-testid="pdp-buy-column-slot">
            <div className="col-span-full">
              <ProductBreadcrumbs
                title={product.title}
                producerName={product.producerName}
                producerDisplayName={product.producerDisplayName}
                productType={product.productType}
              />

              <PalletZoneStatusProvider
                productHandle={product.handle}
                initialData={initialPalletStatus}
              >
                <div className="col-span-full flex flex-col gap-4 max-md:order-2 md:mb-10">
                  {product.productType === "wine" ? (
                    <PdpBuyColumn
                      product={product}
                      locale={locale}
                      producerName={product.producerName}
                      producerDisplayName={product.producerDisplayName}
                      producerSlug={producerSlug}
                      leadText={product.summary || product.description}
                      topLeftBadges={
                        <PdpHeroBadges
                          b2bStock={product.b2bStock}
                          availableForSale={product.availableForSale}
                          b2bAvailability={product.b2bAvailability}
                          b2bIsNew={product.b2bIsNew}
                        />
                      }
                      price={
                        <>
                          <noscript>
                            <ServerListPrice
                              product={product}
                              locale={locale}
                              className="text-[18px] font-medium leading-6 md:text-[22px] md:leading-7"
                            />
                          </noscript>
                          <ProductHeroPrice
                            product={product}
                            className="text-[18px] font-medium leading-6 md:text-[22px] md:leading-7"
                          />
                        </>
                      }
                      compareAtPrice={compareAtPrice}
                      sixPackSource={sixPackSource}
                      showDirectDelivery={isDirectBoxCheckoutEnabled()}
                      addToCart={
                        <AddToCartConditional
                          product={product}
                          className="w-full"
                          previewDisabled={addToCartPreviewDisabled}
                          segmentsFirst
                          segmentsAside={
                            product.producerId ? (
                              <CasePurchaseHelpTrigger
                                variant="plain"
                                productId={product.id}
                              />
                            ) : null
                          }
                        />
                      }
                    />
                  ) : (
                    <WinePdpHeroBox
                      title={product.title}
                      leadText={product.summary || product.description}
                      producerName={product.producerName}
                      producerDisplayName={product.producerDisplayName}
                      producerSlug={producerSlug}
                      locale={locale}
                      topLeftBadges={
                        <PdpHeroBadges
                          b2bStock={product.b2bStock}
                          availableForSale={product.availableForSale}
                          b2bAvailability={product.b2bAvailability}
                          b2bIsNew={product.b2bIsNew}
                        />
                      }
                      productId={product.id}
                      price={
                        <>
                          <noscript>
                            <ServerListPrice
                              product={product}
                              locale={locale}
                              className="text-lg font-semibold lg:text-xl 2xl:text-2xl"
                            />
                          </noscript>
                          <ProductHeroPrice
                            product={product}
                            className="text-lg font-semibold lg:text-xl 2xl:text-2xl"
                          />
                        </>
                      }
                      compareAtPrice={compareAtPrice}
                    />
                  )}
                  <div className="w-full space-y-3">
                    {product.productType !== "wine" ? (
                      <AddToCartConditional
                        product={product}
                        className="w-full"
                        previewDisabled={addToCartPreviewDisabled}
                      />
                    ) : null}
                    {product.productType === "wine" &&
                    (
                      hasEnrichmentSpecs(
                        product.wineEnrichment,
                        undefined,
                        shownProducerName,
                      ) ||
                      (product.wineEnrichment?.taste_tags?.length ?? 0) > 0
                    ) ? (
                      <WineEnrichmentSpecs
                        enrichment={product.wineEnrichment}
                        producerName={shownProducerName}
                        producerSlug={producerSlug}
                      />
                    ) : null}
                    {product.wineEnrichment?.style_scale != null &&
                    product.wineEnrichment.style_scale >= 1 &&
                    product.wineEnrichment.style_scale <= 5 ? (
                      <WineStyleScale
                        value={product.wineEnrichment.style_scale}
                        locale={locale}
                      />
                    ) : null}
                  </div>

                  {/* Map under fact boxes (desktop + mobile) — Axel-approved §9b */}
                  {producerMap ? (
                    <div
                      className="w-full"
                      data-testid="pdp-producer-map-slot"
                    >
                      {producerMap}
                    </div>
                  ) : null}

                  {product.productType !== "wine" && product.descriptionHtml ? (
                    <Prose
                      className="col-span-full opacity-70 max-md:order-3"
                      html={product.descriptionHtml}
                    />
                  ) : null}

                  <div className={WINE_ENRICHMENT_DROPDOWN_LIST_CLASS}>
                    {product.productType === "wine" && product.wineEnrichment ? (
                      <WinePdpEnrichment enrichment={product.wineEnrichment} />
                    ) : null}

                    <CompetitorOffersSection offers={competitorOffers} />
                  </div>

                  {product.productType === "wine" ? (
                    <div className="pt-1">
                      <WinePdpColorCategoryLink
                        locale={locale}
                        color={product.wineEnrichment?.color}
                        farming={
                          product.farming ?? product.wineEnrichment?.farming
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </PalletZoneStatusProvider>
            </div>

            {beforeSidebar}
          </div>

          <DesktopGalleryWrapper>
            <Suspense fallback={null}>
              <DesktopGallery product={product} />
            </Suspense>
          </DesktopGalleryWrapper>
        </div>

        {belowFold}

        {!belowFold && product.productType === "wine" && shownProducerName ? (
          <ProducerBand
            producerName={shownProducerName}
            producerSlug={producerSlug}
            locale={locale}
            siblingWines={siblingWines}
            location={{
              name: product.producerName,
              region: product.producerLocation?.region ?? null,
              subregion: product.producerLocation?.subregion ?? null,
            }}
            productId={product.id}
          />
        ) : null}

        {!belowFold &&
        recommendations &&
        (recommendations.sameProducer.length > 0 ||
          recommendations.similar.length > 0) ? (
          <PdpRecommendationsSection
            recommendations={recommendations}
            productId={product.id}
          />
        ) : null}
      </PageLayoutServer>
    </CartSourceProviderConditional>
  );
}
