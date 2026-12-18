import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  grapeIndexPathForLocale,
  grapeIndexUrls,
  grapesDirectoryContentForLocale,
  isGrapeIndexPath,
  switchGrapeIndexPath,
} from "@/lib/i18n/grapes-directory";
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

describe("grape index pages", () => {
  it("has one path per locale with hreflang pair and language switch", () => {
    expect(grapeIndexPathForLocale("sv")).toBe("/vin/druvor");
    expect(grapeIndexPathForLocale("en")).toBe("/wine/grapes");
    expect(grapeIndexUrls("https://pactwines.com")).toEqual({
      sv: "https://pactwines.com/vin/druvor",
      en: "https://pactwines.com/wine/grapes",
      xDefault: "https://pactwines.com/wine/grapes",
    });
    expect(switchGrapeIndexPath("/vin/druvor", "en")).toBe("/wine/grapes");
    expect(switchGrapeIndexPath("/wine/grapes", "sv")).toBe("/vin/druvor");
    expect(switchGrapeIndexPath("/vin/gamay", "en")).toBeNull();
  });

  it("keeps the lead within 40 to 80 words and free of unsourced claims", () => {
    for (const locale of ["sv", "en"] as const) {
      const { lead, heading, linkLabel } = grapesDirectoryContentForLocale(locale);
      const words = lead.split(/\s+/).filter(Boolean).length;
      expect(words).toBeGreaterThanOrEqual(40);
      expect(words).toBeLessThanOrEqual(80);
      expect(lead).not.toMatch(/utan tillsatser|direkt|without additives|direct/i);
      expect(heading).toBe(locale === "sv" ? "Druvor i naturvin" : "Grapes in natural wine");
      expect(linkLabel).toBe(locale === "sv" ? "Alla druvor" : "All grapes");
    }
  });

  it("uses Alla naturviner as the SV shop breadcrumb (Alex SEO-OK 2026-12-18)", () => {
    expect(grapesDirectoryContentForLocale("sv").shopLabel).toBe("Alla naturviner");
    expect(grapesDirectoryContentForLocale("en").shopLabel).toBe("Shop");
  });

  it("treats /vin/druvor and /wine/grapes as full-width grape index paths", () => {
    expect(isGrapeIndexPath("/vin/druvor")).toBe(true);
    expect(isGrapeIndexPath("/wine/grapes")).toBe(true);
    expect(isGrapeIndexPath("/vin/gamay")).toBe(false);
  });

  it("puts Alla druvor / All grapes in its own pill row below region chips", () => {
    const src = readFileSync(
      resolve(process.cwd(), "app/vin/components/main-shop-content.tsx"),
      "utf8",
    );
    expect(src).toMatch(/data-testid="shop-grape-index-chip"/);
    expect(src).toMatch(/grapeIndexPathForLocale\(locale\)/);
    expect(src).toMatch(/grapesDirectoryContentForLocale\(locale\)\.linkLabel/);
    // Own row — not appended into ShopRegionLinks links array.
    const regionCall = src.match(
      /<ShopRegionLinks[\s\S]*?\/>/,
    )?.[0];
    expect(regionCall).toBeTruthy();
    expect(regionCall).toContain("links={regionLinks}");
    expect(regionCall).not.toMatch(/slug:\s*"grape-index"/);
    expect(src).toMatch(
      /border border-\[#c6c6c6\] bg-white px-4 text-sm font-medium/,
    );
  });
});
