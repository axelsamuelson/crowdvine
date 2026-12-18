import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { categoryPageRobots, NOINDEX_FOLLOW_ROBOTS } from "@/lib/seo/noindex-robots";
import {
  GRAPE_INDEX_MIN_LIVE,
  grapeCountFor,
  isGrapeEntryIndexable,
} from "@/lib/seo/grape-indexability";
import { WINE_REGION_INDEX_MIN_LIVE } from "@/lib/wine-regions";

describe("thin grape pages (Axel 2026-12-15)", () => {
  it("uses the same threshold as region pages", () => {
    expect(GRAPE_INDEX_MIN_LIVE).toBe(WINE_REGION_INDEX_MIN_LIVE);
    expect(GRAPE_INDEX_MIN_LIVE).toBe(3);
  });

  it("is noindex,follow below the threshold and indexable at it", () => {
    expect(
      categoryPageRobots("gamay", "sv", undefined, { grapeBelowIndexMinimum: true }),
    ).toEqual(NOINDEX_FOLLOW_ROBOTS);
    expect(
      categoryPageRobots("gamay", "sv", undefined, { grapeBelowIndexMinimum: false }),
    ).toBeUndefined();
  });

  it("flips automatically with the live count", () => {
    expect(isGrapeEntryIndexable({ wineCount: 2 })).toBe(false);
    expect(isGrapeEntryIndexable({ wineCount: 3 })).toBe(true);
    const counts = new Map([["gamay", 3]]);
    expect(grapeCountFor(counts, "Gamay")).toBe(3);
    expect(grapeCountFor(counts, "Roussanne")).toBe(0);
  });
});

describe("no grape directory (Axel 2026-12-18)", () => {
  it("does not ship /vin/druvor or /wine/grapes routes or helpers", () => {
    expect(existsSync(resolve(process.cwd(), "app/vin/druvor/page.tsx"))).toBe(false);
    expect(existsSync(resolve(process.cwd(), "app/wine/grapes/page.tsx"))).toBe(false);
    expect(existsSync(resolve(process.cwd(), "lib/i18n/grapes-directory.ts"))).toBe(false);
    expect(existsSync(resolve(process.cwd(), "lib/i18n/grapes-directory-page.tsx"))).toBe(
      false,
    );
  });

  it("does not link /vin/druvor or /wine/grapes from shop root, footer, or sitemap", () => {
    const shopSrc = readFileSync(
      resolve(process.cwd(), "app/vin/components/main-shop-content.tsx"),
      "utf8",
    );
    const footerSrc = readFileSync(
      resolve(process.cwd(), "components/layout/footer.tsx"),
      "utf8",
    );
    const sitemapSrc = readFileSync(
      resolve(process.cwd(), "lib/sitemap-entries.ts"),
      "utf8",
    );
    const layoutSrc = readFileSync(
      resolve(process.cwd(), "components/shop/shop-layout-client.tsx"),
      "utf8",
    );

    for (const src of [shopSrc, footerSrc, sitemapSrc, layoutSrc]) {
      expect(src).not.toMatch(/\/vin\/druvor/);
      expect(src).not.toMatch(/\/wine\/grapes/);
      expect(src).not.toMatch(/grapes-directory/);
      expect(src).not.toMatch(/grapeIndexPathForLocale/);
    }
    expect(shopSrc).not.toMatch(/Alla druvor|All grapes|shop-grape-index-chip/);
    expect(footerSrc).not.toMatch(/Alla druvor|All grapes/);
  });
});
