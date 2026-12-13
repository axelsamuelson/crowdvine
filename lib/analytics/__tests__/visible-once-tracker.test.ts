import { describe, expect, it } from "vitest";
import {
  isVisibleOnceHit,
  observerThresholdsFor,
} from "@/components/analytics/visible-once-tracker";

describe("observerThresholdsFor", () => {
  it("includes dense steps and the requested threshold", () => {
    expect(observerThresholdsFor(0.5)).toEqual([
      0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1,
    ]);
    expect(observerThresholdsFor(0.45)).toContain(0.45);
    expect(observerThresholdsFor(0.45)[0]).toBe(0);
  });
});

describe("isVisibleOnceHit", () => {
  it("fires for a tall element (≥2× viewport) when enough of the viewport is covered", () => {
    // targetH=2000, rootH=800, visibleH=450 → ratio 0.225 < 0.5, but
    // 450 >= 0.5 * min(2000, 800) = 400
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.225,
          intersectionRect: { height: 450 },
          boundingClientRect: { height: 2000 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(true);
  });

  it("does not fire for a tall element that only peeks in a little", () => {
    // visibleH=100 < 0.5 * 800 = 400
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.05,
          intersectionRect: { height: 100 },
          boundingClientRect: { height: 2000 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(false);
  });

  it("uses classic intersectionRatio for normal-height elements", () => {
    // Under threshold: ratio 0.49 and visibleH 196 both below 0.5 * 400 = 200
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.49,
          intersectionRect: { height: 196 },
          boundingClientRect: { height: 400 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(false);
    // At / over threshold via ratio
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.5,
          intersectionRect: { height: 200 },
          boundingClientRect: { height: 400 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(true);
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.6,
          intersectionRect: { height: 240 },
          boundingClientRect: { height: 400 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(true);
  });

  it("never fires when not intersecting", () => {
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: false,
          intersectionRatio: 1,
          intersectionRect: { height: 800 },
          boundingClientRect: { height: 400 },
          rootBounds: { height: 800 },
        },
        0.5,
      ),
    ).toBe(false);
  });

  it("falls back to window height when rootBounds is missing", () => {
    expect(
      isVisibleOnceHit(
        {
          isIntersecting: true,
          intersectionRatio: 0.2,
          intersectionRect: { height: 450 },
          boundingClientRect: { height: 2000 },
          rootBounds: null,
        },
        0.5,
        800,
      ),
    ).toBe(true);
  });
});
