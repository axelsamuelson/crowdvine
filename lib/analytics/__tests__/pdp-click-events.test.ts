import { beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
  },
}));

import {
  resetPdpClickDedupeForTests,
  trackPdpBoxesHowtoClick,
  trackPdpDeliveryInfoClick,
  trackPdpPriceClick,
  trackPdpRecoClick,
} from "@/lib/analytics/pdp-click-events";

describe("pdp-click-events", () => {
  beforeEach(() => {
    trackEvent.mockReset();
    trackEvent.mockResolvedValue(undefined);
    resetPdpClickDedupeForTests();
  });

  it("tracks reco click with section, ids, position, keepalive", () => {
    trackPdpRecoClick({
      section: "similar",
      clickedProductId: "wine_clicked",
      position: 2,
      sourceProductId: "wine_source",
    });

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "pdp_reco_click",
      eventCategory: "navigation",
      keepalive: true,
      metadata: {
        section: "similar",
        clicked_product_id: "wine_clicked",
        position: 2,
        source_product_id: "wine_source",
      },
    });
  });

  it("tracks more_from_producer reco and floors position", () => {
    trackPdpRecoClick({
      section: "more_from_producer",
      clickedProductId: "a",
      position: 1.9,
      sourceProductId: "b",
    });
    expect(trackEvent.mock.calls[0][0].metadata).toMatchObject({
      section: "more_from_producer",
      position: 1,
    });
  });

  it("does not double-fire the same reco gesture", () => {
    const opts = {
      section: "similar" as const,
      clickedProductId: "wine_clicked",
      position: 0,
      sourceProductId: "wine_source",
    };
    trackPdpRecoClick(opts);
    trackPdpRecoClick(opts);
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  it("tracks delivery info, boxes howto, and price clicks", () => {
    trackPdpDeliveryInfoClick({
      element: "home_delivery_guide",
      sourceProductId: "src",
    });
    trackPdpBoxesHowtoClick({ sourceProductId: "src" });
    trackPdpPriceClick({ element: "price", sourceProductId: "src" });
    trackPdpPriceClick({ element: "price_info_icon", sourceProductId: "src" });

    expect(trackEvent).toHaveBeenCalledTimes(4);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "pdp_delivery_info_click",
      eventCategory: "engagement",
      metadata: { element: "home_delivery_guide", source_product_id: "src" },
      keepalive: true,
    });
    expect(trackEvent.mock.calls[1][0]).toMatchObject({
      eventType: "pdp_boxes_howto_click",
      metadata: { element: "boxes_howto", source_product_id: "src" },
    });
    expect(trackEvent.mock.calls[2][0]).toMatchObject({
      eventType: "pdp_price_click",
      metadata: { element: "price", source_product_id: "src" },
    });
    expect(trackEvent.mock.calls[3][0]).toMatchObject({
      eventType: "pdp_price_click",
      metadata: { element: "price_info_icon", source_product_id: "src" },
    });
  });

  it("skips empty product ids", () => {
    trackPdpRecoClick({
      section: "similar",
      clickedProductId: "  ",
      position: 0,
      sourceProductId: "src",
    });
    trackPdpDeliveryInfoClick({ element: "seller", sourceProductId: "" });
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it("swallows tracker failures", () => {
    trackEvent.mockImplementation(() => {
      throw new Error("boom");
    });
    expect(() =>
      trackPdpRecoClick({
        section: "similar",
        clickedProductId: "a",
        position: 0,
        sourceProductId: "b",
      }),
    ).not.toThrow();
    expect(() =>
      trackPdpBoxesHowtoClick({ sourceProductId: "b" }),
    ).not.toThrow();
  });
});
