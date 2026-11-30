/**
 * PDP click measurement for the upcoming design refresh (before/after).
 *
 * Fires first-party `/api/e` events via AnalyticsTracker. Navigation clicks use
 * keepalive/sendBeacon so the insert survives page unload. Never throws.
 * Metadata is PII-free (ids / codes only).
 */
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";

export type PdpRecoSection = "more_from_producer" | "similar";

export type PdpDeliveryInfoElement =
  | "seller"
  | "withdrawal"
  | "shared_pallet"
  | "direct_box"
  | "home_delivery_guide"
  | "min_six"
  | "case_same"
  | "case_mixed";

export type PdpPriceClickElement = "price" | "price_info_icon";

/** Same-gesture dedupe so React Strict Mode / double handlers do not double-fire. */
const recentKeys = new Map<string, number>();
const DEDUPE_MS = 400;

function claimGesture(key: string): boolean {
  const now = Date.now();
  const prev = recentKeys.get(key);
  if (prev != null && now - prev < DEDUPE_MS) return false;
  recentKeys.set(key, now);
  if (recentKeys.size > 200) {
    for (const [k, t] of recentKeys) {
      if (now - t > DEDUPE_MS * 4) recentKeys.delete(k);
    }
  }
  return true;
}

/** Test-only: clear gesture dedupe. */
export function resetPdpClickDedupeForTests(): void {
  recentKeys.clear();
}

function safeId(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

/**
 * Recommendation card / sibling-row click.
 * Keepalive so navigation away from PDP still records the event.
 */
export function trackPdpRecoClick(opts: {
  section: PdpRecoSection;
  clickedProductId: string;
  position: number;
  sourceProductId: string;
}): void {
  try {
    const section = opts.section;
    const clicked_product_id = safeId(opts.clickedProductId);
    const source_product_id = safeId(opts.sourceProductId);
    const position = Number.isFinite(opts.position)
      ? Math.max(0, Math.floor(opts.position))
      : 0;
    if (!clicked_product_id || !source_product_id) return;
    const key = `pdp_reco_click:${section}:${clicked_product_id}:${position}:${source_product_id}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_reco_click",
      eventCategory: "navigation",
      metadata: {
        section,
        clicked_product_id,
        position,
        source_product_id,
      },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpRecoClick:", e);
  }
}

export function trackPdpDeliveryInfoClick(opts: {
  element: PdpDeliveryInfoElement;
  sourceProductId: string;
}): void {
  try {
    const element = opts.element;
    const source_product_id = safeId(opts.sourceProductId);
    if (!source_product_id) return;
    const key = `pdp_delivery_info_click:${element}:${source_product_id}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_delivery_info_click",
      eventCategory: "engagement",
      metadata: { element, source_product_id },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpDeliveryInfoClick:", e);
  }
}

export function trackPdpBoxesHowtoClick(opts: {
  sourceProductId: string;
}): void {
  try {
    const source_product_id = safeId(opts.sourceProductId);
    if (!source_product_id) return;
    const key = `pdp_boxes_howto_click:${source_product_id}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_boxes_howto_click",
      eventCategory: "engagement",
      metadata: { element: "boxes_howto", source_product_id },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpBoxesHowtoClick:", e);
  }
}

export function trackPdpPriceClick(opts: {
  element: PdpPriceClickElement;
  sourceProductId: string;
}): void {
  try {
    const element = opts.element;
    const source_product_id = safeId(opts.sourceProductId);
    if (!source_product_id) return;
    const key = `pdp_price_click:${element}:${source_product_id}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_price_click",
      eventCategory: "engagement",
      metadata: { element, source_product_id },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpPriceClick:", e);
  }
}
