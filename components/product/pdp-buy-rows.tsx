"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PriceBreakdown } from "@/components/product/price-breakdown";
import { PdpB2BLink } from "@/components/product/pdp-b2b-link";
import { PdpSixPackSourceLine } from "@/components/product/pdp-six-pack-source-line";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { emitOnce } from "@/lib/analytics/emit-once";
import { trackPdpDeliveryInfoClick } from "@/lib/analytics/pdp-click-events";
import { trackPdpPriceClick } from "@/lib/analytics/pdp-click-events";
import { homeDeliveryGuidePath } from "@/lib/guides/home-delivery-guide";
import { useProductPrice } from "@/lib/hooks/use-product-price";
import { useEffectiveCartSource } from "@/lib/hooks/use-effective-cart-source";
import { useTranslations } from "@/lib/hooks/use-translations";
import type { AppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { PdpSixPackSourceResult } from "@/lib/pdp/six-pack-source";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

type RowId = "box" | "delivery" | "mix";

const ROW_LABEL_CLASS =
  "text-[11px] font-medium uppercase leading-4 tracking-[0.12em] text-foreground/70";

const TAP =
  "relative after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:h-11 after:content-['']";

function RowButton({
  id,
  open,
  label,
  onToggle,
  controlsId,
}: {
  id: RowId;
  open: boolean;
  label: string;
  onToggle: () => void;
  controlsId: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-11 w-full items-center justify-between gap-3 py-3 text-left",
        ROW_LABEL_CLASS,
      )}
      aria-expanded={open}
      aria-controls={controlsId}
      data-testid={`pdp-buy-row-${id}`}
      onClick={onToggle}
    >
      <span>{label}</span>
      <span aria-hidden className="text-base font-normal leading-none">
        {open ? "×" : "+"}
      </span>
    </button>
  );
}

function DeliveryParagraphs({
  locale,
  kind,
}: {
  locale: AppLocale;
  kind: "shared" | "direct";
}) {
  const prefix =
    kind === "shared"
      ? "product.pdp.deliverySharedP"
      : "product.pdp.deliveryDirectP";
  const count = kind === "shared" ? 4 : 6;
  const paragraphs: ReactNode[] = [];
  for (let i = 1; i <= count; i++) {
    const key = `${prefix}${i}` as const;
    const raw = translate(locale, key);
    if (kind === "shared" && i === 4) {
      paragraphs.push(
        <p key={key} className="text-pretty text-sm leading-5 text-foreground">
          {locale === "en" ? (
            <>
              Delivery within 30 days after closing, normally{" "}
              <span className="whitespace-nowrap">2–3&nbsp;weeks</span>.
            </>
          ) : (
            <>
              Leverans inom 30 dagar efter stängningen, normalt{" "}
              <span className="whitespace-nowrap">2–3&nbsp;veckor</span>.
            </>
          )}
        </p>,
      );
      continue;
    }
    paragraphs.push(
      <p key={key} className="text-pretty text-sm leading-5 text-foreground">
        {raw}
      </p>,
    );
  }
  return <div className="space-y-2">{paragraphs}</div>;
}

/**
 * D5c three accordion rows under Köp: box price breakdown, delivery, mix.
 */
export function PdpBuyRows({
  product,
  locale = "sv",
  boxRowLabel,
  sixPackSource,
  showDirectDelivery = true,
  className,
}: {
  product: Product;
  locale?: AppLocale;
  boxRowLabel: string;
  sixPackSource: PdpSixPackSourceResult;
  showDirectDelivery?: boolean;
  className?: string;
}) {
  const { t } = useTranslations();
  const [open, setOpen] = useState<RowId | null>(null);
  const selectedSource = useEffectiveCartSource();
  const breakdown = useProductPrice(product, selectedSource);

  /** Stable analytics ids — UI labels stay localized (Låda om 6 / Leverans / Blanda viner). */
  const sectionForRow = (id: RowId): string => {
    if (id === "box") return "price_breakdown";
    if (id === "delivery") return "delivery";
    return "mix";
  };
  const rowIdForRow = (id: RowId): "box_of_6" | "delivery" | "mix" => {
    if (id === "box") return "box_of_6";
    if (id === "delivery") return "delivery";
    return "mix";
  };

  const toggle = (id: RowId) => {
    const next = open === id ? null : id;
    setOpen(next);
    if (!next) return;

    const section = sectionForRow(next);
    const row = rowIdForRow(next);
    emitOnce(`pdp_section_opened:${section}:${product.id}`, () => {
      void AnalyticsTracker.trackEvent({
        eventType: "pdp_section_opened",
        eventCategory: "engagement",
        metadata: {
          section,
          row,
          productId: product.id,
        },
      });
    });

    if (next === "box") {
      trackPdpPriceClick({
        element: "price_info_icon",
        productId: product.id,
      });
    }
    if (next === "delivery") {
      trackPdpDeliveryInfoClick({
        element: "shared_pallet",
        productId: product.id,
      });
    }
  };

  const boxPanelId = `pdp-buy-panel-box-${product.id}`;
  const deliveryPanelId = `pdp-buy-panel-delivery-${product.id}`;
  const mixPanelId = `pdp-buy-panel-mix-${product.id}`;

  return (
    <div
      className={cn("w-full min-w-0 overflow-clip", className)}
      data-testid="pdp-buy-rows"
    >
      <div className="border-t border-border">
        <RowButton
          id="box"
          open={open === "box"}
          label={boxRowLabel}
          onToggle={() => toggle("box")}
          controlsId={boxPanelId}
        />
        {open === "box" ? (
          <div
            id={boxPanelId}
            className="pb-3"
            data-testid="pdp-price-breakdown"
          >
            {product.priceBreakdown && breakdown ? (
              <PriceBreakdown
                costAmount={breakdown.cost}
                alcoholTax={breakdown.alcoholTax}
                margin={0}
                vat={breakdown.vat}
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
            ) : (
              <p className="text-sm text-foreground/70">
                {t("product.pdp.priceBreakdownLead")}
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="border-t border-border">
        <RowButton
          id="delivery"
          open={open === "delivery"}
          label={t("product.pdp.rowDelivery")}
          onToggle={() => toggle("delivery")}
          controlsId={deliveryPanelId}
        />
        {open === "delivery" ? (
          <div
            id={deliveryPanelId}
            className="space-y-8 pb-3"
            data-testid="pdp-delivery-panel"
          >
            <div>
              <p className={cn(ROW_LABEL_CLASS, "text-foreground")}>
                {t("product.pdp.deliverySharedHeading")}
              </p>
              <div className="mt-2">
                <DeliveryParagraphs locale={locale} kind="shared" />
              </div>
            </div>

            {showDirectDelivery ? (
              <div>
                <p className={cn(ROW_LABEL_CLASS, "text-foreground")}>
                  {t("product.pdp.deliveryDirectHeading")}
                </p>
                <div className="mt-2">
                  <DeliveryParagraphs locale={locale} kind="direct" />
                </div>
              </div>
            ) : null}

            <div className="flex min-h-11 items-center justify-between gap-3 border-t border-border pt-3 text-sm leading-5 text-foreground">
              <Link
                href={homeDeliveryGuidePath(locale)}
                className={cn(
                  "underline underline-offset-4 hover:text-foreground",
                  TAP,
                )}
                onClick={() => {
                  trackPdpDeliveryInfoClick({
                    element: "home_delivery_guide",
                    productId: product.id,
                  });
                }}
              >
                {t("product.pdp.homeDeliveryGuideLink")}
              </Link>
              <PdpB2BLink
                locale={locale}
                className="shrink-0 text-foreground hover:text-foreground [&_span]:no-underline"
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-b border-border">
        <RowButton
          id="mix"
          open={open === "mix"}
          label={t("product.pdp.rowMixWines")}
          onToggle={() => toggle("mix")}
          controlsId={mixPanelId}
        />
        {open === "mix" ? (
          <div
            id={mixPanelId}
            className="overflow-clip pb-3"
            data-testid="pdp-mix-panel"
          >
            <div className="space-y-3 overflow-clip text-sm leading-5">
              <PdpSixPackSourceLine
                locale={locale}
                source={sixPackSource}
                productId={product.id}
                className="text-sm leading-5 text-foreground"
              />
              <div>
                <p className="font-medium text-foreground">
                  {t("cart.caseHelpSameTitle")}
                </p>
                <p className="text-foreground/70">{t("cart.caseHelpSameBody")}</p>
              </div>
              <div>
                <p className="font-medium text-foreground">
                  {t("cart.caseHelpMixedTitle")}
                </p>
                <p className="text-foreground/70">
                  {t("cart.caseHelpMixedBody")}
                </p>
              </div>
              <div>
                <p className="font-medium text-foreground">
                  {t("cart.caseHelpSingleTitle")}
                </p>
                <p className="text-foreground/70">
                  {t("cart.caseHelpSingleBody")}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
