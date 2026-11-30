import type { AppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import {
  DIRECT_BOX_DELIVERY_MESSAGE_KEY,
  isProducerSourcedWine,
} from "@/lib/commerce/direct-box-delivery";
import { isDirectBoxCheckoutEnabled } from "@/lib/commerce/fulfillment-channel";
import { PdpTrackDeliveryClick } from "@/components/analytics/pdp-track-click";
import { cn } from "@/lib/utils";

/**
 * Customer-facing B2C delivery promise: direct box from producer.
 * Hidden unless DIRECT_BOX_CHECKOUT_ENABLED (same gate as checkout direct row).
 * No pallet fill / capacity. Window copy comes from locale messages only.
 */
export function DirectBoxDeliveryPromise({
  locale = "sv",
  className,
  compact = false,
  sourceType,
  enabled,
  sourceProductId,
}: {
  locale?: AppLocale;
  className?: string;
  compact?: boolean;
  sourceType?: string | null;
  /** Override; defaults to DIRECT_BOX_CHECKOUT_ENABLED. */
  enabled?: boolean;
  /** When set (PDP), fire pdp_delivery_info_click on row click. */
  sourceProductId?: string;
}) {
  const show =
    enabled !== undefined ? enabled : isDirectBoxCheckoutEnabled();
  if (!show) return null;
  if (!isProducerSourcedWine(sourceType)) return null;

  const promise = translate(locale, DIRECT_BOX_DELIVERY_MESSAGE_KEY);
  const textClass = cn(
    "text-muted-foreground",
    compact ? "text-[10px] leading-tight md:text-xs" : "text-sm",
  );

  const text = sourceProductId ? (
    <PdpTrackDeliveryClick
      as="p"
      className={textClass}
      element="direct_box"
      sourceProductId={sourceProductId}
    >
      {promise}
    </PdpTrackDeliveryClick>
  ) : (
    <p className={textClass}>{promise}</p>
  );

  return <div className={cn("min-w-0", className)}>{text}</div>;
}
