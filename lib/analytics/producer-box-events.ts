/**
 * Analytics for /vin/naturvin-lada (producer boxes).
 * Uses the same event names as PDP/PLP: add_to_cart + product_list_viewed.
 * No PII in metadata.
 *
 * Important: analytics_sessions_clean / intent cart_lines / V2 product_ids_added
 * only read top-level productId + quantity + price (items[] is ignored). Emit
 * one add_to_cart per wine line so qty/value are not attributed to the first wine.
 * Session funnel metrics use BOOL_OR / distinct session_id, so N line events
 * still count as one session with cart.
 */
import { pricesFromCartAfterAdd } from "@/lib/analytics/cart-event-prices";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { PRODUCER_BOXES_PATH } from "@/lib/producer-boxes/config";
import type { Cart } from "@/lib/shopify/types";

/** GA4-style list id / SV collection slug for the box page. */
export const PRODUCER_BOX_LIST_ID = "naturvin-lada";

/** add_to_cart.source for the producer-box CTA. */
export const PRODUCER_BOX_ATC_SOURCE = "producer_box";

export const PRODUCER_BOX_PRICE_VERSION = "v1";

/**
 * Once-per-page-view guard for product_list_viewed on the box page.
 * Cleared on unmount (deferred) so client-side revisits fire again, while
 * React Strict Mode remount cancels the pending clear and does not double-fire.
 */
const listViewFired = new Set<string>();
const listViewPendingClear = new Map<string, ReturnType<typeof setTimeout>>();

export type ProducerBoxAnalyticsLine = {
  productId: string;
  productName: string;
  quantity: number;
  /** Catalog list price SEK / bottle (fallback before cart prices). */
  list_price: number;
  /** Pay-per-bottle SEK (fallback before cart prices). */
  unit_price: number;
};

/** One add_to_cart metadata object per wine line (aggregator-safe top level). */
export type ProducerBoxAddToCartLineMeta = {
  productId: string;
  productName: string;
  price: number;
  list_price: number;
  unit_price: number;
  quantity: number;
  source: typeof PRODUCER_BOX_ATC_SOURCE;
  list_id: string;
  box_id: string;
  value: number;
  total_value: number;
  price_version: typeof PRODUCER_BOX_PRICE_VERSION;
};

function roundSek(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Resolve list/unit prices from the cart after a successful batch-add,
 * falling back to the catalog amounts passed from the page.
 */
export function resolveProducerBoxLinesForAnalytics(
  lines: readonly ProducerBoxAnalyticsLine[],
  cart?: Cart | null,
): ProducerBoxAnalyticsLine[] {
  return lines.map((line) => {
    const fromCart = pricesFromCartAfterAdd(cart, line.productId);
    const list_price =
      fromCart.list_price > 0 ? fromCart.list_price : line.list_price;
    const unit_price =
      fromCart.unit_price > 0 ? fromCart.unit_price : line.unit_price;
    return {
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
      list_price: roundSek(list_price),
      unit_price: roundSek(unit_price),
    };
  });
}

/**
 * Build one add_to_cart metadata object per wine line.
 * Top-level productId / quantity / price match what V2 + intent sessions read
 * (same schema as PDP trackAddToCart); box_id / list_id / total_value are context.
 */
export function buildProducerBoxAddToCartLineMetadata(input: {
  boxId: string;
  lines: readonly ProducerBoxAnalyticsLine[];
  listId?: string;
}): ProducerBoxAddToCartLineMeta[] {
  if (!input.boxId.trim() || input.lines.length === 0) return [];

  const listId = input.listId?.trim() || PRODUCER_BOX_LIST_ID;
  const normalized = input.lines.map((line) => {
    const quantity = Math.max(0, Math.floor(line.quantity));
    const list_price = roundSek(line.list_price);
    const unit_price = roundSek(line.unit_price);
    return {
      productId: line.productId,
      productName: line.productName,
      quantity,
      list_price,
      unit_price,
      // Same as PDP ATC: value follows list/catalog price (metadata.price).
      value: roundSek(list_price * quantity),
    };
  });

  if (normalized.some((line) => !line.productId || line.quantity < 1)) {
    return [];
  }

  const total_value = roundSek(
    normalized.reduce((sum, line) => sum + line.value, 0),
  );

  return normalized.map((line) => ({
    productId: line.productId,
    productName: line.productName,
    // Intent / clean sessions use metadata.price × quantity for cart_value.
    price: line.list_price,
    list_price: line.list_price,
    unit_price: line.unit_price,
    quantity: line.quantity,
    source: PRODUCER_BOX_ATC_SOURCE,
    list_id: listId,
    box_id: input.boxId,
    value: line.value,
    total_value,
    price_version: PRODUCER_BOX_PRICE_VERSION,
  }));
}

export function buildProducerBoxListViewedMetadata(input: {
  productIds: readonly string[];
  producerIds?: readonly string[];
  boxCount?: number;
  listId?: string;
}): {
  productCount: number;
  totalProducts: number;
  hasFilters: false;
  collectionHandle: string;
  list_id: string;
  isCollectionPage: true;
  productIds: string[];
  producerIds: string[];
  boxCount: number;
  source: typeof PRODUCER_BOX_ATC_SOURCE;
} {
  const listId = input.listId?.trim() || PRODUCER_BOX_LIST_ID;
  const productIds = [...new Set(input.productIds.filter(Boolean))];
  const producerIds = [
    ...new Set((input.producerIds ?? []).filter(Boolean)),
  ];
  const boxCount =
    input.boxCount != null && Number.isFinite(input.boxCount)
      ? Math.max(0, Math.floor(input.boxCount))
      : 0;

  return {
    productCount: productIds.length,
    totalProducts: productIds.length,
    hasFilters: false,
    collectionHandle: listId,
    list_id: listId,
    isCollectionPage: true,
    productIds,
    producerIds,
    boxCount,
    source: PRODUCER_BOX_ATC_SOURCE,
  };
}

/**
 * Fire one add_to_cart per wine line after a successful producer-box batch-add.
 * Returns the number of events emitted.
 */
export function trackProducerBoxAddToCart(input: {
  boxId: string;
  lines: readonly ProducerBoxAnalyticsLine[];
  cart?: Cart | null;
  listId?: string;
  /** Card CTA vs sticky strip. */
  placement?: "card" | "sticky";
}): number {
  const priced = resolveProducerBoxLinesForAnalytics(input.lines, input.cart);
  const metas = buildProducerBoxAddToCartLineMetadata({
    boxId: input.boxId,
    lines: priced,
    listId: input.listId,
  });
  if (metas.length === 0) return 0;

  for (const metadata of metas) {
    void AnalyticsTracker.trackAddToCart(
      metadata.productId,
      metadata.productName,
      metadata.price,
      {
        quantity: metadata.quantity,
        source: metadata.source,
        list_price: metadata.list_price,
        unit_price: metadata.unit_price,
        price_version: metadata.price_version,
        list_id: metadata.list_id,
        box_id: metadata.box_id,
        value: metadata.value,
        total_value: metadata.total_value,
        ...(input.placement ? { placement: input.placement } : {}),
      },
    );
  }
  return metas.length;
}

/**
 * Wire batch-add HTTP outcome → analytics.
 * Success → one add_to_cart per line; failure/network → add_to_cart_failed only.
 */
export function trackProducerBoxBatchAddOutcome(input: {
  boxId: string;
  analyticsLines: readonly ProducerBoxAnalyticsLine[] | null | undefined;
  networkError?: boolean;
  responseOk: boolean;
  httpStatus?: number;
  cart?: Cart | null;
  listId?: string;
  placement?: "card" | "sticky";
}): "add_to_cart" | "add_to_cart_failed" {
  if (input.networkError) {
    trackProducerBoxAddToCartFailed({
      boxId: input.boxId,
      reason: "network_error",
    });
    return "add_to_cart_failed";
  }

  if (!input.responseOk || !input.cart) {
    trackProducerBoxAddToCartFailed({
      boxId: input.boxId,
      reason: "http_error",
      ...(input.httpStatus != null ? { http_status: input.httpStatus } : {}),
    });
    return "add_to_cart_failed";
  }

  if (input.analyticsLines?.length) {
    trackProducerBoxAddToCart({
      boxId: input.boxId,
      lines: input.analyticsLines,
      cart: input.cart,
      listId: input.listId,
      placement: input.placement,
    });
  }
  return "add_to_cart";
}

export function trackProducerBoxAddToCartFailed(input: {
  boxId?: string;
  reason: "http_error" | "network_error" | "empty_cart" | "unknown";
  http_status?: number;
}): void {
  void AnalyticsTracker.trackAddToCartFailed({
    reason: input.reason,
    source: PRODUCER_BOX_ATC_SOURCE,
    ...(input.boxId ? { productId: input.boxId } : {}),
    ...(input.http_status != null ? { http_status: input.http_status } : {}),
  });
}

/** Stable once-key for the box page list-view guard. */
export function producerBoxListViewPageKey(listId?: string): string {
  return `producer_boxes:${listId?.trim() || PRODUCER_BOX_LIST_ID}`;
}

/**
 * One product_list_viewed per page view for the producer-box collection.
 * Mirrors PLP list-view conventions (collectionHandle + productIds).
 * Call {@link releaseProducerBoxListViewOnUnmount} from the view tracker
 * cleanup so a later client navigation back can fire again.
 */
export function trackProducerBoxListViewed(input: {
  productIds: readonly string[];
  producerIds?: readonly string[];
  boxCount?: number;
  listId?: string;
  /** Override once-key (tests). */
  pageKey?: string;
}): boolean {
  const listId = input.listId?.trim() || PRODUCER_BOX_LIST_ID;
  const key = input.pageKey ?? producerBoxListViewPageKey(listId);

  // Strict Mode remount: cancel a pending unmount clear so we keep the lock.
  const pending = listViewPendingClear.get(key);
  if (pending != null) {
    clearTimeout(pending);
    listViewPendingClear.delete(key);
  }

  if (listViewFired.has(key)) return false;
  listViewFired.add(key);

  const metadata = buildProducerBoxListViewedMetadata({
    productIds: input.productIds,
    producerIds: input.producerIds,
    boxCount: input.boxCount,
    listId,
  });

  void AnalyticsTracker.trackEvent({
    eventType: "product_list_viewed",
    eventCategory: "navigation",
    metadata,
  });
  return true;
}

/**
 * Release the once-per-page-view lock after the tracker unmounts.
 * Deferred so React Strict Mode cleanup→remount does not double-fire;
 * a real navigate-away lets the clear land so the next visit fires again.
 */
export function releaseProducerBoxListViewOnUnmount(pageKey: string): void {
  const key = pageKey.trim();
  if (!key) return;
  const existing = listViewPendingClear.get(key);
  if (existing != null) clearTimeout(existing);
  listViewPendingClear.set(
    key,
    setTimeout(() => {
      listViewPendingClear.delete(key);
      listViewFired.delete(key);
    }, 0),
  );
}

export function resetProducerBoxListViewDedupeForTests(): void {
  for (const t of listViewPendingClear.values()) clearTimeout(t);
  listViewPendingClear.clear();
  listViewFired.clear();
}

/** Public path for the SV box page (list_id source of truth). */
export function producerBoxListPath(): string {
  return PRODUCER_BOXES_PATH.sv;
}
