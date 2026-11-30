"use client";

import { useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { VisibleOnceTracker } from "@/components/analytics/visible-once-tracker";
import {
  trackPdpRecoClick,
  trackPdpRecoView,
} from "@/lib/analytics/pdp-click-events";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { useTranslations } from "@/lib/hooks/use-translations";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import { producerDisplayName } from "@/lib/producer-display-name";
import type {
  PdpRecommendation,
  PdpRecommendationsResult,
} from "@/lib/product/recommendations";
import { formatPrice } from "@/lib/shopify/utils";
import { cn } from "@/lib/utils";

interface PdpRecommendationsSectionProps {
  recommendations: PdpRecommendationsResult;
  /** Current PDP product id (same as product_viewed.productId). */
  productId?: string;
  className?: string;
}

/**
 * Prototyp C reco card: image 4:5, name + price row, producer under.
 * Hover: 1px ink ring only (no lift / scale).
 */
function PdpRecoCard({
  recommendation,
  productHref,
  onClick,
}: {
  recommendation: PdpRecommendation;
  productHref: string;
  onClick?: () => void;
}) {
  const { product } = recommendation;
  const shownProducer = producerDisplayName({
    name: product.producerName,
    display_name: product.producerDisplayName,
  });
  const listPriceSek = getProductListPriceSek(product);
  const parsedAmount = Number(product.priceRange.minVariantPrice.amount);
  const amount =
    listPriceSek ?? (Number.isFinite(parsedAmount) ? parsedAmount : 0);
  const currency = product.priceRange.minVariantPrice.currencyCode || "SEK";
  const priceLabel = formatPrice(amount, currency);

  const image =
    product.featuredImage ||
    (product.images && product.images.length > 0 ? product.images[0] : null);
  const imageUrl =
    !image?.url || /(?:^|\/)default-wine\.png$/i.test(image.url)
      ? DEFAULT_WINE_IMAGE_PATH
      : image.url;

  return (
    <Link
      href={productHref}
      prefetch={false}
      onClick={onClick}
      className={cn(
        "block overflow-hidden rounded-[6px] bg-white transition-[box-shadow] duration-150",
        "hover:shadow-[0_0_0_1px_#0a0a0a]",
      )}
    >
      {/* Same plate as PLP / ProductCard image area: bg-muted */}
      <div className="relative aspect-[4/5] w-full bg-muted">
        <Image
          src={imageUrl}
          alt={image?.altText || product.title}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover"
          quality={80}
        />
      </div>
      <div className="grid grid-cols-1 gap-x-3 gap-y-0.5 px-3 pb-3 pt-2.5 md:grid-cols-[1fr_auto] md:px-3.5 md:pb-3.5 md:pt-3">
        <span className="text-sm font-semibold leading-snug text-foreground">
          {product.title}
        </span>
        <span className="text-sm font-medium leading-snug text-foreground md:justify-self-end">
          {priceLabel}
        </span>
        {shownProducer ? (
          <span className="col-span-full text-[13px] leading-snug text-[#5c5c5c]">
            {shownProducer}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * PDP “Rekommenderade viner” / “Liknande vin” — prototyp C grid.
 * Replaces the previous dual-carousel ProductCard layout for this section only.
 * Analytics: section=similar, surface=carousel (same props as PR348).
 * position is 0-based within the grid.
 */
export function PdpRecommendationsSection({
  recommendations,
  productId,
  className,
}: PdpRecommendationsSectionProps) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const similar = recommendations.similar;

  const onVisible = useCallback(() => {
    if (!productId || similar.length === 0) return;
    trackPdpRecoView({
      section: "similar",
      surface: "carousel",
      itemCount: similar.length,
      productId,
    });
  }, [productId, similar.length]);

  if (similar.length === 0) return null;

  const title = t("product.pdp.recommendationsTitle");
  const subtitle = t("product.pdp.reasonSimilar");

  const body = (
    <>
      <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">
        {title}
      </h2>
      <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-foreground/70">
        {subtitle}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {similar.map((recommendation, index) => (
          <PdpRecoCard
            key={recommendation.product.id}
            recommendation={recommendation}
            productHref={paths.product(recommendation.product.handle)}
            onClick={
              productId
                ? () => {
                    trackPdpRecoClick({
                      section: "similar",
                      surface: "carousel",
                      clickedProductId: recommendation.product.id,
                      // 0-based index within the similar grid.
                      position: index,
                      productId,
                    });
                  }
                : undefined
            }
          />
        ))}
      </div>
    </>
  );

  return (
    <section
      className={cn(
        "col-span-full w-full bg-muted px-sides py-12 md:pb-[72px] md:pt-16",
        className,
      )}
      aria-label={title}
    >
      {productId ? (
        <VisibleOnceTracker
          onceKey={`pdp_reco_view:similar:carousel:${productId}`}
          onVisible={onVisible}
          threshold={0.5}
        >
          {body}
        </VisibleOnceTracker>
      ) : (
        body
      )}
    </section>
  );
}
