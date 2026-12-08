"use client";

import Link from "next/link";
import { useCallback } from "react";
import { VisibleOnceTracker } from "@/components/analytics/visible-once-tracker";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { trackPdpDeliveryInfoClick } from "@/lib/analytics/pdp-click-events";
import {
  TERMS_SECTION_SELLER_ID,
  TERMS_SECTION_WITHDRAWAL_ID,
  termsSectionHref,
} from "@/lib/commerce/terms-section-href";
import { isDirectBoxCheckoutEnabled } from "@/lib/commerce/fulfillment-channel";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import { homeDeliveryGuidePath } from "@/lib/guides/home-delivery-guide";
import { useTranslations } from "@/lib/hooks/use-translations";
import { faqPath } from "@/lib/pdp/faq-path";
import type { AppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { PdpSixPackSourceResult } from "@/lib/pdp/six-pack-source";
import { usePalletZoneStatus } from "@/components/pdp/pallet-zone-status-provider";
import { PdpSixPackSourceLine } from "@/components/product/pdp-six-pack-source-line";
import { cn } from "@/lib/utils";

/**
 * PDP delivery block under Köp (Camille §3 / Inès):
 * shared pallet → direct → six-pack → FAQ+guide → seller·withdrawal.
 */
export function PdpCommerceInfoBlock({
  locale = "sv",
  productId,
  sixPackSource,
  showDirectDelivery = isDirectBoxCheckoutEnabled(),
  className,
}: {
  locale?: AppLocale;
  productId?: string;
  sixPackSource: PdpSixPackSourceResult;
  showDirectDelivery?: boolean;
  className?: string;
}) {
  const { t, context } = useTranslations();
  const isDirtywine = useB2BModeServerHint();
  const { data } = usePalletZoneStatus();
  const barPercent = data?.shipProgressPercent ?? data?.fillPercent ?? 0;

  const onPalletVisible = useCallback(() => {
    void AnalyticsTracker.trackPalletStatusViewed({
      source: "product",
      fill_percent: data ? barPercent : undefined,
      bottles_remaining: data?.bottlesRemainingToShip,
      is_ready_to_ship: data?.isReadyToShip === true,
    });
  }, [barPercent, data]);

  if (isDirtywine) return null;

  const muted = "text-sm text-muted-foreground";
  const linkClass =
    "relative underline underline-offset-4 hover:text-foreground text-muted-foreground after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:h-11 after:content-['']";

  const trackFaq = () => {
    void AnalyticsTracker.trackEvent({
      eventType: "faq_link_clicked",
      eventCategory: "engagement",
      metadata: { surface: "pdp", locale: context.locale },
    });
  };

  return (
    <VisibleOnceTracker
      onceKey={`pallet_status_viewed:pdp_commerce:${data?.userZoneName ?? "anon"}:${Math.round(barPercent)}`}
      onVisible={onPalletVisible}
      className={cn("w-full min-w-0 space-y-2", className)}
    >
      <p
        className={muted}
        data-testid="pact-shared-pallet-line"
        onClick={() => {
          if (!productId) return;
          trackPdpDeliveryInfoClick({
            element: "shared_pallet",
            productId,
          });
        }}
      >
        {translate(locale, "commerce.pdpSharedPalletLine")}
      </p>

      {showDirectDelivery ? (
        <p
          className={muted}
          data-testid="pact-direct-delivery-line"
          onClick={() => {
            if (!productId) return;
            trackPdpDeliveryInfoClick({
              element: "direct_box",
              productId,
            });
          }}
        >
          {translate(locale, "commerce.pdpDirectDeliveryLine")}
        </p>
      ) : null}

      <PdpSixPackSourceLine
        locale={locale}
        source={sixPackSource}
        productId={productId}
      />

      <p className={cn(muted, "flex flex-wrap gap-x-2 gap-y-1")}>
        <Link
          href={faqPath(context.locale)}
          className={linkClass}
          onClick={trackFaq}
        >
          {t("product.pdp.faqLink")}
        </Link>
        <span aria-hidden className="text-muted-foreground/50">
          ·
        </span>
        <Link
          href={homeDeliveryGuidePath(context.locale)}
          className={linkClass}
          onClick={() => {
            if (!productId) return;
            trackPdpDeliveryInfoClick({
              element: "home_delivery_guide",
              productId,
            });
          }}
        >
          {t("product.pdp.homeDeliveryGuideLink")}
        </Link>
      </p>

      <p className="text-xs text-muted-foreground">
        <Link
          href={termsSectionHref(locale, TERMS_SECTION_SELLER_ID)}
          className="underline underline-offset-4 hover:text-foreground"
          data-testid="pact-seller-line"
          onClick={() => {
            if (!productId) return;
            trackPdpDeliveryInfoClick({ element: "seller", productId });
          }}
        >
          {translate(locale, "commerce.sellerLine")}
        </Link>
        <span aria-hidden> · </span>
        <Link
          href={termsSectionHref(locale, TERMS_SECTION_WITHDRAWAL_ID)}
          className="underline underline-offset-4 hover:text-foreground"
          data-testid="pact-withdrawal-line"
          onClick={() => {
            if (!productId) return;
            trackPdpDeliveryInfoClick({ element: "withdrawal", productId });
          }}
        >
          {translate(locale, "commerce.withdrawalLine")}
        </Link>
      </p>
    </VisibleOnceTracker>
  );
}
