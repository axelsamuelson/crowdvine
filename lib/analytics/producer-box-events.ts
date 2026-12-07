/**
 * Analytics for /vin/naturvin-lada (producer boxes).
 * Uses the same event names as PDP/PLP: add_to_cart + product_list_viewed.
 * No PII in metadata.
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

/** Once-per-page-view guard for product_list_viewed on the box page. */
const listViewFired = new Set<string>();

export type ProducerBoxAnalyticsLine = {
  productId: string;
  productName: string;
  quantity: number;
  /** Catalog list price SEK / bottle (fallback before cart prices). */
  list_price: number;
  /** Pay-per-bottle SEK (fallback before cart prices). */
  unit_price: number;
};

export type ProducerBoxCartItemMeta = {
  productId: string;
  productName: string;
  quantity: number;
  list_price: number;
  unit_price: number;
  value: number;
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
 * Build one add_to_cart metadata payload for a producer box.
 * Keeps the PDP field names (productId, productName, price, list_price,
 * unit_price, quantity, source, price_version) and adds box context plus
 * an `items` array so every wine in the box is recorded.
 */
export function buildProducerBoxAddToCartMetadata(input: {
  boxId: string;
  lines: readonly ProducerBoxAnalyticsLine[];
  listId?: string;
}): {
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
  items: ProducerBoxCartItemMeta[];
  price_version: typeof PRODUCER_BOX_PRICE_VERSION;
} | null {
  if (!input.boxId.trim() || input.lines.length === 0) return null;

  const items: ProducerBoxCartItemMeta[] = input.lines.map((line) => {
    const quantity = Math.max(0, Math.floor(line.quantity));
    const list_price = roundSek(line.list_price);
    const unit_price = roundSek(line.unit_price);
    return {
      productId: line.productId,
      productName: line.productName,
      quantity,
      list_price,
      unit_price,
      value: roundSek(unit_price * quantity),
    };
  });

  if (items.some((item) => !item.productId || item.quantity < 1)) return null;

  const total_value = roundSek(items.reduce((sum, item) => sum + item.value, 0));
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const first = items[0];

  return {
    productId: first.productId,
    productName: first.productName,
    price: first.list_price,
    list_price: first.list_price,
    unit_price: first.unit_price,
    quantity,
    source: PRODUCER_BOX_ATC_SOURCE,
    list_id: input.listId?.trim() || PRODUCER_BOX_LIST_ID,
    box_id: input.boxId,
    value: total_value,
    total_value,
    items,
    price_version: PRODUCER_BOX_PRICE_VERSION,
  };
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

/** Fire add_to_cart once for a successful producer-box batch-add. */
export function trackProducerBoxAddToCart(input: {
  boxId: string;
  lines: readonly ProducerBoxAnalyticsLine[];
  cart?: Cart | null;
  listId?: string;
}): boolean {
  const priced = resolveProducerBoxLinesForAnalytics(input.lines, input.cart);
  const metadata = buildProducerBoxAddToCartMetadata({
    boxId: input.boxId,
    lines: priced,
    listId: input.listId,
  });
  if (!metadata) return false;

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
      items: metadata.items,
    },
  );
  return true;
}

/**
 * Wire batch-add HTTP outcome → analytics.
 * Success → one add_to_cart; failure/network → add_to_cart_failed only (never add_to_cart).
 */
export function trackProducerBoxBatchAddOutcome(input: {
  boxId: string;
  analyticsLines: readonly ProducerBoxAnalyticsLine[] | null | undefined;
  networkError?: boolean;
  responseOk: boolean;
  httpStatus?: number;
  cart?: Cart | null;
  listId?: string;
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

/**
 * One product_list_viewed per page view for the producer-box collection.
 * Mirrors PLP list-view conventions (collectionHandle + productIds).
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
  const key = input.pageKey ?? `producer_boxes:${listId}`;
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

export function resetProducerBoxListViewDedupeForTests(): void {
  listViewFired.clear();
}

/** Public path for the SV box page (list_id source of truth). */
export function producerBoxListPath(): string {
  return PRODUCER_BOXES_PATH.sv;
}
