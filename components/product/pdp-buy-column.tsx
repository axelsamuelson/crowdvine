"use client";

import { useCallback, type ReactNode } from "react";
import Link from "next/link";
import { PriceViewTracker } from "@/components/analytics/price-view-tracker";
import { VisibleOnceTracker } from "@/components/analytics/visible-once-tracker";
import { PeekTabAnchor } from "@/components/pdp/peek-tab-anchor";
import { usePalletZoneStatus } from "@/components/pdp/pallet-zone-status-provider";
import { PdpBuyRows } from "@/components/product/pdp-buy-rows";
import {
  TERMS_SECTION_SELLER_ID,
  TERMS_SECTION_WITHDRAWAL_ID,
  termsSectionHref,
} from "@/lib/commerce/terms-section-href";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { emitOnce } from "@/lib/analytics/emit-once";
import {
  trackPdpDeliveryInfoClick,
  trackPdpPriceClick,
} from "@/lib/analytics/pdp-click-events";
import {
  formatSixBottleBoxAmount,
  formatWholeKronorSekAmount,
  sixBottleBoxPriceSekFromProduct,
} from "@/lib/pdp/box-price";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { useTranslations } from "@/lib/hooks/use-translations";
import type { AppLocale } from "@/lib/i18n/locale";
import { producerPublicPath } from "@/lib/i18n/localized-routes";
import { translate } from "@/lib/i18n/messages";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import { producerDisplayName } from "@/lib/producer-display-name";
import type { PdpSixPackSourceResult } from "@/lib/pdp/six-pack-source";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

const UNKNOWN_PRODUCER_LABEL = "Unknown Producer";

/**
 * D5c PDP buy column: title+price, condition under price, case controls,
 * three accordion rows, seller line, then lead.
 */
export function PdpBuyColumn({
  product,
  locale = "sv",
  producerName,
  producerDisplayName: producerDisplayNameValue,
  producerSlug,
  leadText,
  price,
  compareAtPrice,
  topLeftBadges,
  addToCart,
  sixPackSource,
  showDirectDelivery = true,
  className,
}: {
  product: Product;
  locale?: AppLocale;
  producerName?: string | null;
  producerDisplayName?: string | null;
  producerSlug?: string | null;
  leadText?: string | null;
  /** Optional fallback price node (e.g. B2B / noscript). */
  price?: ReactNode;
  compareAtPrice?: ReactNode;
  topLeftBadges?: ReactNode;
  addToCart: ReactNode;
  sixPackSource: PdpSixPackSourceResult;
  showDirectDelivery?: boolean;
  className?: string;
}) {
  const { t } = useTranslations();
  const isB2B = useB2BPriceMode();
  const { data: palletData } = usePalletZoneStatus();
  const lead = leadText?.trim();
  const legalProducerName = producerName?.trim() ?? "";
  const shownProducerName = producerDisplayName({
    name: legalProducerName,
    display_name: producerDisplayNameValue,
  });
  const showLegalName =
    Boolean(legalProducerName) &&
    legalProducerName !== UNKNOWN_PRODUCER_LABEL &&
    shownProducerName.toLowerCase() !== legalProducerName.toLowerCase();
  const showProducerByline =
    Boolean(producerSlug?.trim()) &&
    Boolean(shownProducerName) &&
    shownProducerName !== UNKNOWN_PRODUCER_LABEL;

  const bottleSek = getProductListPriceSek(product);
  const bottleAmount =
    bottleSek != null ? formatWholeKronorSekAmount(bottleSek, locale) : null;
  const boxSek = sixBottleBoxPriceSekFromProduct(product);
  const boxAmount =
    boxSek != null ? formatSixBottleBoxAmount(boxSek, locale) : null;
  const listPriceForTracker =
    bottleSek ??
    (Number(product.priceRange.minVariantPrice.amount) || undefined);
  const palletBarPercent =
    palletData?.shipProgressPercent ?? palletData?.fillPercent ?? 0;

  const onBuyColumnVisible = useCallback(() => {
    if (isB2B) return;
    emitOnce(`pdp_price_line_viewed:${product.id}:${locale}`, () => {
      void AnalyticsTracker.trackEvent({
        eventType: "pdp_price_line_viewed",
        eventCategory: "engagement",
        metadata: { locale, productId: product.id },
      });
    });
    // Former PalletStatusBar visibility event (UI removed; same payload).
    emitOnce(
      `pallet_status_viewed:product:${product.id}:${palletData?.userZoneName ?? "anon"}:${Math.round(palletBarPercent)}`,
      () => {
        void AnalyticsTracker.trackPalletStatusViewed({
          source: "product",
          fill_percent: palletData ? palletBarPercent : undefined,
          bottles_remaining: palletData?.bottlesRemainingToShip,
          is_ready_to_ship: palletData?.isReadyToShip === true,
        });
      },
    );
    // Six-pack rule copy lives under mix accordion; fire when buy column is shown.
    emitOnce("six_pack_rule_viewed:pdp_info", () => {
      void AnalyticsTracker.trackEvent({
        eventType: "six_pack_rule_viewed",
        eventCategory: "engagement",
        metadata: { surface: "pdp_info", productId: product.id },
      });
    });
  }, [
    isB2B,
    locale,
    palletBarPercent,
    palletData,
    product.id,
  ]);

  return (
    <VisibleOnceTracker
      onceKey={`pdp_buy_column_viewed:${product.id}:${locale}`}
      onVisible={onBuyColumnVisible}
      threshold={0.5}
      className={cn(
        "relative overflow-visible",
        topLeftBadges && "mt-5",
        className,
      )}
    >
      <div data-testid="pdp-buy-column">
      {topLeftBadges ? (
        <PeekTabAnchor className="left-3 md:left-4">{topLeftBadges}</PeekTabAnchor>
      ) : null}

      <div className="relative z-10 rounded-md bg-popover px-3 py-3 md:px-4 md:py-4">
        {/* §3.2: two independent columns — left title+producer, right price+condition under price. */}
        <div className="flex items-start gap-x-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-balance text-[18px] font-medium leading-6 text-foreground md:text-[22px] md:leading-7">
              {product.title}
            </h1>
            {showProducerByline ? (
              <div className="mt-1">
                <Link
                  href={producerPublicPath(producerSlug!, locale)}
                  className="text-sm text-foreground/70 underline underline-offset-2 hover:text-foreground"
                >
                  {shownProducerName}
                </Link>
                {showLegalName ? (
                  <p className="mt-0.5 text-xs text-foreground/70">
                    {legalProducerName}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div
            className="shrink-0 text-right"
            onClick={() =>
              trackPdpPriceClick({
                element: "price",
                productId: product.id,
              })
            }
          >
            {bottleAmount && !isB2B ? (
              <PriceViewTracker
                productId={product.id}
                productName={product.title}
                source="product"
                listPrice={listPriceForTracker}
                currency={product.priceRange.minVariantPrice.currencyCode}
              >
                <div
                  className="flex flex-wrap items-baseline justify-end gap-x-0 whitespace-nowrap text-[18px] font-medium leading-6 text-foreground md:text-[22px] md:leading-7"
                  data-testid="pdp-bottle-price-row"
                >
                  <span className="tabular-nums" data-testid="pdp-bottle-price">
                    {bottleAmount}
                  </span>
                  {compareAtPrice}
                  <span className="text-sm font-normal leading-5 text-foreground/70">
                    {t("product.pdp.pricePerBottleUnit")}
                  </span>
                </div>
              </PriceViewTracker>
            ) : (
              <div
                className="flex flex-wrap items-baseline justify-end gap-x-0 whitespace-nowrap text-[18px] font-medium leading-6 text-foreground md:text-[22px] md:leading-7"
                data-testid="pdp-bottle-price-row"
              >
                {price}
                {compareAtPrice}
                <span className="text-sm font-normal leading-5 text-foreground/70">
                  {t("product.pdp.pricePerBottleUnit")}
                </span>
              </div>
            )}
            {!isB2B ? (
              <p
                className="mt-1 text-right text-xs font-normal leading-4 text-foreground/70"
                data-testid="pdp-price-condition"
              >
                {t("product.pdp.priceConditionSharedPallet")}
              </p>
            ) : null}
          </div>
        </div>

        {/* 32px from producer row to case selector (D5 spacing). */}
        <div className="mt-8 w-full min-w-0">{addToCart}</div>

        {!isB2B && boxAmount != null ? (
          <div className="mt-4">
            <PdpBuyRows
              product={product}
              locale={locale}
              boxRowLabel={t("product.pdp.rowBoxOfSix", { amount: boxAmount })}
              sixPackSource={sixPackSource}
              showDirectDelivery={showDirectDelivery}
            />
          </div>
        ) : null}

        {!isB2B ? (
          <p
            className="mt-3 text-xs font-normal leading-4 text-foreground/70"
            data-testid="pdp-seller-line"
          >
            <Link
              href={termsSectionHref(locale, TERMS_SECTION_SELLER_ID)}
              className="hover:text-foreground"
              onClick={() => {
                trackPdpDeliveryInfoClick({
                  element: "seller",
                  productId: product.id,
                });
              }}
            >
              {translate(locale, "commerce.sellerLine")}
            </Link>
            <span aria-hidden> · </span>
            <Link
              href={termsSectionHref(locale, TERMS_SECTION_WITHDRAWAL_ID)}
              className="hover:text-foreground"
              onClick={() => {
                trackPdpDeliveryInfoClick({
                  element: "withdrawal",
                  productId: product.id,
                });
              }}
            >
              {locale === "en" ? (
                <>
                  14-day right{" "}
                  <span className="whitespace-nowrap">of&nbsp;withdrawal</span>
                </>
              ) : (
                <>
                  14{" "}
                  <span className="whitespace-nowrap">
                    dagars&nbsp;ångerrätt
                  </span>
                </>
              )}
            </Link>
          </p>
        ) : null}

        {lead ? (
          <p
            className="mt-4 text-sm font-medium text-foreground"
            data-testid="pdp-ingress"
          >
            {lead}
          </p>
        ) : null}
      </div>
      </div>
    </VisibleOnceTracker>
  );
}
