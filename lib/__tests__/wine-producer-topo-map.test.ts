import { describe, expect, it } from "vitest";
import {
  shouldAllowTopoZoomEvent,
  topoMapSvgInteractionClass,
} from "@/components/product/wine-producer-topo-map";

describe("topoMapSvgInteractionClass", () => {
  it("uses touch-pan-y + overflow-clip for inline (native iOS vertical scroll)", () => {
    expect(topoMapSvgInteractionClass(false)).toBe(
      "touch-pan-y overflow-clip",
    );
  });

  it("uses touch-none for panel (capture pan/pinch)", () => {
    expect(topoMapSvgInteractionClass(true)).toBe("touch-none");
  });
});

describe("shouldAllowTopoZoomEvent", () => {
  describe("inline (!isPanel)", () => {
    it("rejects wheel (page scroll must pass through)", () => {
      expect(shouldAllowTopoZoomEvent(false, { type: "wheel" })).toBe(false);
    });

    it("rejects touchstart / touchmove (1-finger scroll must stay native)", () => {
      expect(shouldAllowTopoZoomEvent(false, { type: "touchstart" })).toBe(
        false,
      );
      expect(shouldAllowTopoZoomEvent(false, { type: "touchmove" })).toBe(
        false,
      );
    });

    it("allows mousedown drag-pan on desktop", () => {
      expect(
        shouldAllowTopoZoomEvent(false, { type: "mousedown", button: 0 }),
      ).toBe(true);
    });

    it("rejects non-primary mouse button", () => {
      expect(
        shouldAllowTopoZoomEvent(false, { type: "mousedown", button: 2 }),
      ).toBe(false);
    });

    it("allows dblclick", () => {
      expect(shouldAllowTopoZoomEvent(false, { type: "dblclick" })).toBe(true);
    });
  });

  describe("panel (isPanel)", () => {
    it("rejects wheel (handled by separate non-passive listener)", () => {
      expect(shouldAllowTopoZoomEvent(true, { type: "wheel" })).toBe(false);
    });

    it("allows touchstart / touchmove for pan/pinch", () => {
      expect(shouldAllowTopoZoomEvent(true, { type: "touchstart" })).toBe(
        true,
      );
      expect(shouldAllowTopoZoomEvent(true, { type: "touchmove" })).toBe(true);
    });

    it("allows mousedown drag-pan", () => {
      expect(
        shouldAllowTopoZoomEvent(true, { type: "mousedown", button: 0 }),
      ).toBe(true);
    });

    it("allows dblclick", () => {
      expect(shouldAllowTopoZoomEvent(true, { type: "dblclick" })).toBe(true);
    });
  });
});
