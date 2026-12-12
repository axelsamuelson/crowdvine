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
import type { AppLocale } from "@/lib/i18n/locale";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import { producerDisplayName } from "@/lib/producer-display-name";
import type {
  PdpRecommendation,
  PdpRecommendationsResult,
} from "@/lib/product/recommendations";
import { formatMoney } from "@/lib/shopping-context/format";
import { cn } from "@/lib/utils";

interface PdpRecommendationsSectionProps {
  recommendations: PdpRecommendationsResult;
  /** Current PDP product id (same as product_viewed.productId). */
  productId?: string;
  className?: string;
}

/**
 * Prototyp C reco card: image 4:5 on warm plate, name/price/producer.
 * Hover: 1px ink ring only (no lift / scale).
 *
 * Mobile: name → producer → price (semibold).
 * Desktop: name left, price right; producer under (col-span-full).
 */
function PdpRecoCard({
  recommendation,
  productHref,
  locale,
  onClick,
}: {
  recommendation: PdpRecommendation;
  productHref: string;
  locale: AppLocale;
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
  // formatMoney (not formatPrice): EN+SEK → "150 SEK"; SV → "150 kr".
  // formatPrice only takes intlLocale + narrowSymbol and cannot emit "SEK" for EN.
  const priceLabel = formatMoney(amount, currency, locale, { round: "round" });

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
      {/* Prototyp C plate: warm #faf5ee, full bottle via object-contain */}
      <div className="relative aspect-[4/5] w-full bg-[#faf5ee]">
        <Image
          src={imageUrl}
          alt={image?.altText || product.title}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-contain"
          quality={80}
        />
      </div>
      <div className="grid grid-cols-1 gap-x-3 gap-y-0.5 px-3 pb-3 pt-2.5 md:grid-cols-[1fr_auto] md:px-3.5 md:pb-3.5 md:pt-3">
        <span className="text-sm font-semibold leading-snug text-foreground">
          {product.title}
        </span>
        {/* Desktop: price top-right. Mobile: order after producer. */}
        <span className="order-3 text-sm font-semibold leading-snug text-foreground md:order-none md:justify-self-end md:font-medium">
          {priceLabel}
        </span>
        {shownProducer ? (
          <span className="order-2 col-span-full text-[13px] leading-snug text-foreground/70 md:order-none">
            {shownProducer}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * PDP “Rekommenderade viner” / “Liknande vin” — prototyp C grid (max 4).
 * Analytics: section=similar, surface=carousel (same props as PR348).
 * position is 0-based within the displayed grid.
 */
export function PdpRecommendationsSection({
  recommendations,
  productId,
  className,
}: PdpRecommendationsSectionProps) {
  const { t, context } = useTranslations();
  const locale = context.locale;
  const paths = useLocalizedPaths();
  const displayedSimilar = recommendations.similar.slice(0, 4);

  const onVisible = useCallback(() => {
    if (!productId || displayedSimilar.length === 0) return;
    trackPdpRecoView({
      section: "similar",
      surface: "carousel",
      itemCount: displayedSimilar.length,
      productId,
    });
  }, [productId, displayedSimilar.length]);

  if (displayedSimilar.length === 0) return null;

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
        {displayedSimilar.map((recommendation, index) => (
          <PdpRecoCard
            key={recommendation.product.id}
            recommendation={recommendation}
            productHref={paths.product(recommendation.product.handle)}
            locale={locale}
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
