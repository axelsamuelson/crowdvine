import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  hasShopFpackParam,
  shopSearchParamsCanonical,
  shopSearchParamsRobots,
} from "@/lib/seo/shop-search-robots";

describe("shopSearchParamsRobots + fpack", () => {
  it("returns noindex,follow when fpack is present", () => {
    expect(shopSearchParamsRobots({ fpack: "blandlada-languedoc-deadbeef" })).toEqual({
      index: false,
      follow: true,
    });
    expect(hasShopFpackParam({ fpack: "blandlada-languedoc-deadbeef" })).toBe(
      true,
    );
  });

  it("returns undefined (indexable default) for bare /vin without query params", () => {
    expect(shopSearchParamsRobots({})).toBeUndefined();
    expect(shopSearchParamsRobots(undefined)).toBeUndefined();
    expect(hasShopFpackParam({})).toBe(false);
  });

  it("omits canonical when fpack is present", () => {
    expect(
      shopSearchParamsCanonical(
        { fpack: "blandlada-languedoc-deadbeef" },
        "https://pactwines.com/vin",
      ),
    ).toBeUndefined();
    expect(
      shopSearchParamsCanonical({}, "https://pactwines.com/vin"),
    ).toBe("https://pactwines.com/vin");
  });

  it("/vin page metadata stays indexable without fpack (force-static canonical)", () => {
    const src = readFileSync(
      resolve(process.cwd(), "app/vin/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(/force-static/);
    expect(src).toMatch(/canonical:\s*pageUrl/);
    // Root page does not hardcode robots noindex — fpack uses client FpackSeoEffects.
    expect(src).not.toMatch(/index:\s*false/);
    expect(src).toMatch(/generateMetadata/);
  });

  it("wires FpackSeoEffects into main shop content", () => {
    const src = readFileSync(
      resolve(process.cwd(), "app/vin/components/main-shop-content.tsx"),
      "utf8",
    );
    expect(src).toMatch(/FpackSeoEffects/);
  });

  it("middleware sets X-Robots-Tag noindex,follow for shop ?fpack=", () => {
    const src = readFileSync(resolve(process.cwd(), "middleware.ts"), "utf8");
    expect(src).toMatch(/X-Robots-Tag/);
    expect(src).toMatch(/noindex, follow/);
    expect(src).toMatch(/searchParams\.has\("fpack"\)/);
  });
});
