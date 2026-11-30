import { beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
  },
}));

import {
  resetPdpClickDedupeForTests,
  trackPdpDeliveryInfoClick,
  trackPdpPriceClick,
  trackPdpRecoClick,
  trackPdpRecoView,
} from "@/lib/analytics/pdp-click-events";

describe("pdp-click-events", () => {
  beforeEach(() => {
    trackEvent.mockReset();
    trackEvent.mockResolvedValue(undefined);
    resetPdpClickDedupeForTests();
  });

  it("tracks reco click with section, surface, camelCase ids, 0-based position, keepalive", () => {
    trackPdpRecoClick({
      section: "similar",
      surface: "carousel",
      clickedProductId: "wine_clicked",
      position: 2,
      productId: "wine_source",
    });

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "pdp_reco_click",
      eventCategory: "navigation",
      keepalive: true,
      metadata: {
        section: "similar",
        surface: "carousel",
        clickedProductId: "wine_clicked",
        // 0-based index within the surface
        position: 2,
        productId: "wine_source",
      },
    });
  });

  it("tracks more_from_producer sibling_list and floors position", () => {
    trackPdpRecoClick({
      section: "more_from_producer",
      surface: "sibling_list",
      clickedProductId: "a",
      position: 1.9,
      productId: "b",
    });
    expect(trackEvent.mock.calls[0][0].metadata).toMatchObject({
      section: "more_from_producer",
      surface: "sibling_list",
      position: 1,
    });
  });

  it("does not double-fire the same reco gesture", () => {
    const opts = {
      section: "similar" as const,
      surface: "carousel" as const,
      clickedProductId: "wine_clicked",
      position: 0,
      productId: "wine_source",
    };
    trackPdpRecoClick(opts);
    trackPdpRecoClick(opts);
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  it("dedupes reco clicks separately per surface", () => {
    const base = {
      section: "more_from_producer" as const,
      clickedProductId: "wine_clicked",
      position: 0,
      productId: "wine_source",
    };
    trackPdpRecoClick({ ...base, surface: "sibling_list" });
    trackPdpRecoClick({ ...base, surface: "carousel" });
    expect(trackEvent).toHaveBeenCalledTimes(2);
    expect(trackEvent.mock.calls[0][0].metadata.surface).toBe("sibling_list");
    expect(trackEvent.mock.calls[1][0].metadata.surface).toBe("carousel");
  });

  it("tracks reco view once per section+surface per page view", () => {
    trackPdpRecoView({
      section: "more_from_producer",
      surface: "sibling_list",
      itemCount: 3,
      productId: "wine_source",
    });
    trackPdpRecoView({
      section: "more_from_producer",
      surface: "sibling_list",
      itemCount: 3,
      productId: "wine_source",
    });
    trackPdpRecoView({
      section: "more_from_producer",
      surface: "carousel",
      itemCount: 4,
      productId: "wine_source",
    });
    trackPdpRecoView({
      section: "similar",
      surface: "carousel",
      itemCount: 5,
      productId: "wine_source",
    });

    expect(trackEvent).toHaveBeenCalledTimes(3);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "pdp_reco_view",
      eventCategory: "navigation",
      metadata: {
        section: "more_from_producer",
        surface: "sibling_list",
        item_count: 3,
        productId: "wine_source",
      },
    });
    expect(trackEvent.mock.calls[1][0].metadata.surface).toBe("carousel");
    expect(trackEvent.mock.calls[2][0].metadata.section).toBe("similar");
  });

  it("tracks delivery info (incl. boxes_howto) and price clicks with productId", () => {
    trackPdpDeliveryInfoClick({
      element: "home_delivery_guide",
      productId: "src",
    });
    trackPdpDeliveryInfoClick({ element: "boxes_howto", productId: "src" });
    trackPdpPriceClick({ element: "price", productId: "src" });
    trackPdpPriceClick({ element: "price_info_icon", productId: "src" });

    expect(trackEvent).toHaveBeenCalledTimes(4);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "pdp_delivery_info_click",
      eventCategory: "engagement",
      metadata: { element: "home_delivery_guide", productId: "src" },
      keepalive: true,
    });
    expect(trackEvent.mock.calls[1][0]).toMatchObject({
      eventType: "pdp_delivery_info_click",
      metadata: { element: "boxes_howto", productId: "src" },
    });
    expect(trackEvent.mock.calls[2][0]).toMatchObject({
      eventType: "pdp_price_click",
      metadata: { element: "price", productId: "src" },
    });
    expect(trackEvent.mock.calls[3][0]).toMatchObject({
      eventType: "pdp_price_click",
      metadata: { element: "price_info_icon", productId: "src" },
    });
  });

  it("skips empty product ids", () => {
    trackPdpRecoClick({
      section: "similar",
      surface: "carousel",
      clickedProductId: "  ",
      position: 0,
      productId: "src",
    });
    trackPdpDeliveryInfoClick({ element: "seller", productId: "" });
    trackPdpRecoView({
      section: "similar",
      surface: "carousel",
      itemCount: 1,
      productId: " ",
    });
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it("swallows tracker failures", () => {
    trackEvent.mockImplementation(() => {
      throw new Error("boom");
    });
    expect(() =>
      trackPdpRecoClick({
        section: "similar",
        surface: "carousel",
        clickedProductId: "a",
        position: 0,
        productId: "b",
      }),
    ).not.toThrow();
    expect(() =>
      trackPdpDeliveryInfoClick({ element: "boxes_howto", productId: "b" }),
    ).not.toThrow();
    expect(() =>
      trackPdpRecoView({
        section: "similar",
        surface: "carousel",
        itemCount: 1,
        productId: "b",
      }),
    ).not.toThrow();
  });
});
