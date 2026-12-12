"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { VisibleOnceTracker } from "@/components/analytics/visible-once-tracker";
import { PriceBreakdown } from "@/components/product/price-breakdown";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { emitOnce } from "@/lib/analytics/emit-once";
import { trackPdpPriceClick } from "@/lib/analytics/pdp-click-events";
import { faqPath } from "@/lib/pdp/faq-path";
import { priceBreakdownExampleParams } from "@/lib/pdp/price-breakdown-example";
import { useProductPrice } from "@/lib/hooks/use-product-price";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { useEffectiveCartSource } from "@/lib/hooks/use-effective-cart-source";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import type { AppLocale } from "@/lib/i18n/locale";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

const TAP_TARGET_AFTER =
  "relative after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:h-11 after:content-['']";

/**
 * Always-visible PDP price line + expandable customer explanation (Camille 22/11).
 * Collapsed by default. Member discount / margin omitted from consumer view.
 * Optional `children` render between the visible price line and the expanded panel.
 */
export function PdpPriceLine({
  product,
  locale = "sv",
  className,
  children,
}: {
  product: Product;
  locale?: AppLocale;
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslations();
  const isB2B = useB2BPriceMode();
  const [open, setOpen] = useState(false);
  const selectedSource = useEffectiveCartSource();
  const breakdown = useProductPrice(product, selectedSource);

  const onVisible = useCallback(() => {
    emitOnce(`pdp_price_line_viewed:${locale}`, () => {
      void AnalyticsTracker.trackEvent({
        eventType: "pdp_price_line_viewed",
        eventCategory: "engagement",
        metadata: { locale },
      });
    });
  }, [locale]);

  if (isB2B) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      trackPdpPriceClick({
        element: "price_info_icon",
        productId: product.id,
      });
      emitOnce(`pdp_section_opened:price_breakdown:${product.id}`, () => {
        void AnalyticsTracker.trackEvent({
          eventType: "pdp_section_opened",
          eventCategory: "engagement",
          metadata: { section: "price_breakdown" },
        });
      });
    }
  };

  const controlLabel = open
    ? t("product.pdp.priceLineControlOpen")
    : t("product.pdp.priceLineControl");
  const ariaLabel = t("product.pdp.priceLineControl")
    .replace(/[▸▾].*$/, "")
    .trim();

  const bottleSek =
    breakdown?.listTotalInclVat ??
    breakdown?.total ??
    getProductListPriceSek(product);
  const exampleParams =
    bottleSek != null
      ? priceBreakdownExampleParams(bottleSek, locale)
      : null;

  return (
    <VisibleOnceTracker
      onceKey={`pdp_price_line_viewed:${product.id}:${locale}`}
      onVisible={onVisible}
      threshold={0.5}
      className={cn("w-full min-w-0", className)}
    >
      <p className="text-sm text-muted-foreground lg:whitespace-nowrap">
        <span>{t("product.pdp.priceLineVisible")} </span>
        <button
          type="button"
          className={cn(
            "text-muted-foreground underline underline-offset-4 hover:text-foreground",
            TAP_TARGET_AFTER,
          )}
          aria-expanded={open}
          aria-controls={`pdp-price-breakdown-${product.id}`}
          aria-label={ariaLabel}
          onClick={toggle}
        >
          {controlLabel}
        </button>
      </p>

      {children}

      {open ? (
        <div
          id={`pdp-price-breakdown-${product.id}`}
          className="mt-2 space-y-3 text-sm text-muted-foreground"
          data-testid="pdp-price-breakdown"
        >
          <p>{t("product.pdp.priceBreakdownLead")}</p>

          <div>
            <p className="font-semibold text-foreground">
              {t("product.pdp.priceBreakdownSharedHeading")}
            </p>
            <p className="mt-1">{t("product.pdp.priceBreakdownSharedBody")}</p>
          </div>

          <div>
            <p className="font-semibold text-foreground">
              {t("product.pdp.priceBreakdownDirectHeading")}
            </p>
            <p className="mt-1">{t("product.pdp.priceBreakdownDirectBody")}</p>
          </div>

          {exampleParams ? (
            <div className="rounded-md bg-neutral-50 p-3 text-sm text-muted-foreground">
              {t("product.pdp.priceBreakdownExample", exampleParams)}
            </div>
          ) : null}

          <p>
            <Link
              href={faqPath(locale)}
              className={cn(
                "underline underline-offset-4 hover:text-foreground",
                TAP_TARGET_AFTER,
              )}
              onClick={() => {
                void AnalyticsTracker.trackEvent({
                  eventType: "faq_link_clicked",
                  eventCategory: "engagement",
                  metadata: { surface: "pdp", locale },
                });
              }}
            >
              {t("product.pdp.faqLink")}
            </Link>
          </p>

          {product.priceBreakdown && breakdown ? (
            <div className="border-t border-border pt-3">
              <PriceBreakdown
                costAmount={breakdown.cost}
                alcoholTax={breakdown.alcoholTax}
                margin={0}
                vat={breakdown.vat}
                // Bottle price actually shown in the view (pallet list unit today;
                // pass direct-delivery +5% here if that becomes the on-screen price).
                totalPrice={breakdown.listTotalInclVat ?? breakdown.total}
                marginPercentage={0}
                originalMarginPercentage={0}
                hasMemberDiscount={false}
                memberDiscountPercent={0}
                memberDiscountAmount={0}
                listTotalInclVat={breakdown.listTotalInclVat}
                roundMoney="ceil"
                variant="inline"
                omitLines={["margin", "memberDiscount", "shipping"]}
                balanceToDisplayedPrice
                hideIntro
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </VisibleOnceTracker>
  );
}
