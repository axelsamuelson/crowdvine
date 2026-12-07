import { beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();
const trackAddToCart = vi.fn();
const trackAddToCartFailed = vi.fn();

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
    trackAddToCart: (...args: unknown[]) => trackAddToCart(...args),
    trackAddToCartFailed: (...args: unknown[]) =>
      trackAddToCartFailed(...args),
  },
}));

vi.mock("@/lib/analytics/cart-event-prices", () => ({
  pricesFromCartAfterAdd: (
    _cart: unknown,
    productId: string,
  ): { list_price: number; unit_price: number } => {
    if (productId === "wine-a") return { list_price: 220, unit_price: 210 };
    if (productId === "wine-b") return { list_price: 180, unit_price: 170 };
    return { list_price: 0, unit_price: 0 };
  },
}));

import {
  PRODUCER_BOX_ATC_SOURCE,
  PRODUCER_BOX_LIST_ID,
  buildProducerBoxAddToCartLineMetadata,
  buildProducerBoxListViewedMetadata,
  resetProducerBoxListViewDedupeForTests,
  resolveProducerBoxLinesForAnalytics,
  trackProducerBoxAddToCart,
  trackProducerBoxAddToCartFailed,
  trackProducerBoxBatchAddOutcome,
  trackProducerBoxListViewed,
} from "@/lib/analytics/producer-box-events";

const sampleLines = [
  {
    productId: "wine-a",
    productName: "Rouge 2022",
    quantity: 4,
    list_price: 200,
    unit_price: 200,
  },
  {
    productId: "wine-b",
    productName: "Blanc 2023",
    quantity: 2,
    list_price: 150,
    unit_price: 150,
  },
];

describe("producer-box-events", () => {
  beforeEach(() => {
    trackEvent.mockReset();
    trackAddToCart.mockReset();
    trackAddToCartFailed.mockReset();
    resetProducerBoxListViewDedupeForTests();
  });

  it("builds one add_to_cart metadata per wine with correct qty/price (not rolled onto first)", () => {
    const metas = buildProducerBoxAddToCartLineMetadata({
      boxId: "chateau-del-ranq",
      lines: sampleLines,
    });

    expect(metas).toHaveLength(2);
    expect(metas[0]).toEqual({
      productId: "wine-a",
      productName: "Rouge 2022",
      price: 200,
      list_price: 200,
      unit_price: 200,
      quantity: 4,
      source: PRODUCER_BOX_ATC_SOURCE,
      list_id: PRODUCER_BOX_LIST_ID,
      box_id: "chateau-del-ranq",
      value: 800,
      total_value: 1100,
      price_version: "v1",
    });
    expect(metas[1]).toEqual({
      productId: "wine-b",
      productName: "Blanc 2023",
      price: 150,
      list_price: 150,
      unit_price: 150,
      quantity: 2,
      source: PRODUCER_BOX_ATC_SOURCE,
      list_id: PRODUCER_BOX_LIST_ID,
      box_id: "chateau-del-ranq",
      value: 300,
      total_value: 1100,
      price_version: "v1",
    });
    // Intent cart_value = Σ quantity×price per productId — must not be 6×200 on wine-a.
    const intentCartValue = metas.reduce(
      (sum, m) => sum + m.quantity * m.price,
      0,
    );
    expect(intentCartValue).toBe(1100);
  });

  it("returns empty when lines are empty", () => {
    expect(
      buildProducerBoxAddToCartLineMetadata({ boxId: "x", lines: [] }),
    ).toEqual([]);
  });

  it("resolves cart prices then tracks one add_to_cart per line via helper", () => {
    const count = trackProducerBoxAddToCart({
      boxId: "chateau-del-ranq",
      lines: sampleLines,
      cart: { lines: [] } as never,
    });

    expect(count).toBe(2);
    expect(trackAddToCart).toHaveBeenCalledTimes(2);
    expect(trackAddToCart.mock.calls[0]).toEqual([
      "wine-a",
      "Rouge 2022",
      220,
      {
        quantity: 4,
        source: "producer_box",
        list_price: 220,
        unit_price: 210,
        price_version: "v1",
        list_id: "naturvin-lada",
        box_id: "chateau-del-ranq",
        value: 840,
        total_value: 1180,
      },
    ]);
    expect(trackAddToCart.mock.calls[1]).toEqual([
      "wine-b",
      "Blanc 2023",
      180,
      {
        quantity: 2,
        source: "producer_box",
        list_price: 180,
        unit_price: 170,
        price_version: "v1",
        list_id: "naturvin-lada",
        box_id: "chateau-del-ranq",
        value: 340,
        total_value: 1180,
      },
    ]);
  });

  it("does not call trackAddToCart when payload cannot be built", () => {
    expect(
      trackProducerBoxAddToCart({
        boxId: "x",
        lines: [],
      }),
    ).toBe(0);
    expect(trackAddToCart).not.toHaveBeenCalled();
  });

  it("tracks add_to_cart_failed with producer_box source", () => {
    trackProducerBoxAddToCartFailed({
      boxId: "chateau-del-ranq",
      reason: "http_error",
      http_status: 400,
    });
    expect(trackAddToCartFailed).toHaveBeenCalledWith({
      reason: "http_error",
      source: "producer_box",
      productId: "chateau-del-ranq",
      http_status: 400,
    });
  });

  it("builds product_list_viewed metadata matching PLP collection conventions", () => {
    expect(
      buildProducerBoxListViewedMetadata({
        productIds: ["a", "b", "a"],
        producerIds: ["p1"],
        boxCount: 6,
      }),
    ).toEqual({
      productCount: 2,
      totalProducts: 2,
      hasFilters: false,
      collectionHandle: "naturvin-lada",
      list_id: "naturvin-lada",
      isCollectionPage: true,
      productIds: ["a", "b"],
      producerIds: ["p1"],
      boxCount: 6,
      source: "producer_box",
    });
  });

  it("fires product_list_viewed only once per page view", () => {
    expect(
      trackProducerBoxListViewed({
        productIds: ["a"],
        producerIds: ["p1"],
        boxCount: 1,
        pageKey: "test-page",
      }),
    ).toBe(true);
    expect(
      trackProducerBoxListViewed({
        productIds: ["a"],
        producerIds: ["p1"],
        boxCount: 1,
        pageKey: "test-page",
      }),
    ).toBe(false);

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "product_list_viewed",
      eventCategory: "navigation",
      metadata: {
        collectionHandle: "naturvin-lada",
        list_id: "naturvin-lada",
        source: "producer_box",
      },
    });
  });

  it("resolveProducerBoxLinesForAnalytics prefers cart unit prices", () => {
    expect(
      resolveProducerBoxLinesForAnalytics(sampleLines, { lines: [] } as never),
    ).toEqual([
      {
        productId: "wine-a",
        productName: "Rouge 2022",
        quantity: 4,
        list_price: 220,
        unit_price: 210,
      },
      {
        productId: "wine-b",
        productName: "Blanc 2023",
        quantity: 2,
        list_price: 180,
        unit_price: 170,
      },
    ]);
  });

  it("batch-add success emits one add_to_cart per line", () => {
    const outcome = trackProducerBoxBatchAddOutcome({
      boxId: "chateau-del-ranq",
      analyticsLines: sampleLines,
      responseOk: true,
      cart: { lines: [] } as never,
    });
    expect(outcome).toBe("add_to_cart");
    expect(trackAddToCart).toHaveBeenCalledTimes(2);
    expect(trackAddToCartFailed).not.toHaveBeenCalled();
  });

  it("batch-add HTTP failure does not emit add_to_cart", () => {
    const outcome = trackProducerBoxBatchAddOutcome({
      boxId: "chateau-del-ranq",
      analyticsLines: sampleLines,
      responseOk: false,
      httpStatus: 400,
      cart: null,
    });
    expect(outcome).toBe("add_to_cart_failed");
    expect(trackAddToCart).not.toHaveBeenCalled();
    expect(trackAddToCartFailed).toHaveBeenCalledTimes(1);
    expect(trackAddToCartFailed).toHaveBeenCalledWith({
      reason: "http_error",
      source: "producer_box",
      productId: "chateau-del-ranq",
      http_status: 400,
    });
  });

  it("batch-add network failure does not emit add_to_cart", () => {
    const outcome = trackProducerBoxBatchAddOutcome({
      boxId: "chateau-del-ranq",
      analyticsLines: sampleLines,
      responseOk: false,
      networkError: true,
    });
    expect(outcome).toBe("add_to_cart_failed");
    expect(trackAddToCart).not.toHaveBeenCalled();
    expect(trackAddToCartFailed).toHaveBeenCalledWith({
      reason: "network_error",
      source: "producer_box",
      productId: "chateau-del-ranq",
    });
  });
});
