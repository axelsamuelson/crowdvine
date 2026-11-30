/**
 * PDP click / exposure measurement for the upcoming design refresh (before/after).
 *
 * Fires first-party `/api/e` events via AnalyticsTracker. Navigation clicks use
 * keepalive/sendBeacon so the insert survives page unload. Never throws.
 * Metadata is PII-free (ids / codes only).
 *
 * productId = source PDP wine (same UUID as product_viewed.event_metadata.productId).
 * clickedProductId = destination wine on reco clicks.
 * position is 0-based (first card / row = 0).
 */
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";

export type PdpRecoSection = "more_from_producer" | "similar";

/** Where the reco UI lives on the PDP. */
export type PdpRecoSurface = "sibling_list" | "carousel";

export type PdpDeliveryInfoElement =
  | "seller"
  | "withdrawal"
  | "shared_pallet"
  | "direct_box"
  | "home_delivery_guide"
  | "min_six"
  | "case_same"
  | "case_mixed"
  | "boxes_howto";

export type PdpPriceClickElement = "price" | "price_info_icon";

/** Same-gesture dedupe so React Strict Mode / double handlers do not double-fire. */
const recentKeys = new Map<string, number>();
const DEDUPE_MS = 400;

/** Once-per-page-view keys for pdp_reco_view (section + surface). */
const recoViewFired = new Set<string>();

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

/** Test-only: clear gesture + view dedupe. */
export function resetPdpClickDedupeForTests(): void {
  recentKeys.clear();
  recoViewFired.clear();
}

function safeId(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

/**
 * Reco section became ≥50% visible. Once per section+surface per PDP page view.
 */
export function trackPdpRecoView(opts: {
  section: PdpRecoSection;
  surface: PdpRecoSurface;
  itemCount: number;
  productId: string;
}): void {
  try {
    const section = opts.section;
    const surface = opts.surface;
    const productId = safeId(opts.productId);
    const item_count = Number.isFinite(opts.itemCount)
      ? Math.max(0, Math.floor(opts.itemCount))
      : 0;
    if (!productId) return;
    const key = `pdp_reco_view:${section}:${surface}:${productId}`;
    if (recoViewFired.has(key)) return;
    recoViewFired.add(key);
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_reco_view",
      eventCategory: "navigation",
      metadata: {
        section,
        surface,
        item_count,
        productId,
      },
    });
  } catch (e) {
    console.error("trackPdpRecoView:", e);
  }
}

/**
 * Recommendation card / sibling-row click.
 * Keepalive so navigation away from PDP still records the event.
 * position is 0-based.
 */
export function trackPdpRecoClick(opts: {
  section: PdpRecoSection;
  surface: PdpRecoSurface;
  clickedProductId: string;
  /** 0-based index within the section surface. */
  position: number;
  productId: string;
}): void {
  try {
    const section = opts.section;
    const surface = opts.surface;
    const clickedProductId = safeId(opts.clickedProductId);
    const productId = safeId(opts.productId);
    // 0-based card/row index within this surface.
    const position = Number.isFinite(opts.position)
      ? Math.max(0, Math.floor(opts.position))
      : 0;
    if (!clickedProductId || !productId) return;
    const key = `pdp_reco_click:${section}:${surface}:${clickedProductId}:${position}:${productId}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_reco_click",
      eventCategory: "navigation",
      metadata: {
        section,
        surface,
        clickedProductId,
        position,
        productId,
      },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpRecoClick:", e);
  }
}

export function trackPdpDeliveryInfoClick(opts: {
  element: PdpDeliveryInfoElement;
  productId: string;
}): void {
  try {
    const element = opts.element;
    const productId = safeId(opts.productId);
    if (!productId) return;
    const key = `pdp_delivery_info_click:${element}:${productId}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_delivery_info_click",
      eventCategory: "engagement",
      metadata: { element, productId },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpDeliveryInfoClick:", e);
  }
}

export function trackPdpPriceClick(opts: {
  element: PdpPriceClickElement;
  productId: string;
}): void {
  try {
    const element = opts.element;
    const productId = safeId(opts.productId);
    if (!productId) return;
    const key = `pdp_price_click:${element}:${productId}`;
    if (!claimGesture(key)) return;
    void AnalyticsTracker.trackEvent({
      eventType: "pdp_price_click",
      eventCategory: "engagement",
      metadata: { element, productId },
      keepalive: true,
    });
  } catch (e) {
    console.error("trackPdpPriceClick:", e);
  }
}
