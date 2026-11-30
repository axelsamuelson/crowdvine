import { describe, expect, it } from "vitest";

import { isGuideShopLinkNoindexTarget } from "@/lib/guides/shop-links";
import { categoryPageRobots } from "@/lib/seo/noindex-robots";
import { resolveNaturalWineColorCategoryLink } from "@/lib/shop/natural-wine-color-category-link";
import {
  SHOP_ROOT_STYLE_PILL_SLUGS_EN,
  SHOP_ROOT_STYLE_PILL_SLUGS_SV,
} from "@/lib/shop/style-category-links";
import { mergeWineCategoryContent } from "@/lib/wine-category-content";
import {
  getWineCategoryEn,
  getWineCategorySv,
  WINE_CATEGORY_EN_ALIASES,
  WINE_CATEGORY_SV_ALIASES,
} from "@/lib/wine-categories";
import {
  getCategoryExploreLinks,
  isColorNaturvinHub,
} from "@/lib/wine-category-explore-links";
import {
  findShopFilterCategory,
  GENERATED_WINE_CATEGORIES_EN,
  GENERATED_WINE_CATEGORIES_SV,
  LEGACY_SHOP_REDIRECT_SLUGS,
} from "@/lib/wine-shop-filter-categories";
import { COLOR_MAP } from "@/lib/constants";

describe("rosé colour PLP", () => {
  it("uses a light salmon rose chip colour, not saturated raspberry", () => {
    expect(COLOR_MAP.rose).toBe("#F3B9A8");
  });

  it("generates rose-naturvin / rose-natural-wine as primary natural hubs", () => {
    const sv = findShopFilterCategory(
      "sv",
      "Rose",
      null,
      GENERATED_WINE_CATEGORIES_SV,
    );
    const en = findShopFilterCategory(
      "en",
      "Rose",
      null,
      GENERATED_WINE_CATEGORIES_EN,
    );

    expect(sv?.slug).toBe("rose-naturvin");
    expect(sv?.canonical).toBe("/vin/rose-naturvin");
    expect(sv?.hreflang).toBe("rose-natural-wine");
    expect(sv?.filter).toEqual({ color: ["Rose"] });
    expect(sv?.filter.farming).toBeUndefined();

    expect(en?.slug).toBe("rose-natural-wine");
    expect(en?.canonical).toBe("/wine/rose-natural-wine");
    expect(en?.hreflang).toBe("rose-naturvin");
    expect(en?.filter).toEqual({ color: ["Rose"] });

    expect(getWineCategorySv("rose-naturvin")?.slug).toBe("rose-naturvin");
    expect(getWineCategoryEn("rose-natural-wine")?.slug).toBe(
      "rose-natural-wine",
    );
    expect(WINE_CATEGORY_SV_ALIASES.rose).toBe("rose-naturvin");
    expect(WINE_CATEGORY_EN_ALIASES.rose).toBe("rose-natural-wine");
    expect(LEGACY_SHOP_REDIRECT_SLUGS.has("rose-vin")).toBe(true);
    expect(LEGACY_SHOP_REDIRECT_SLUGS.has("rose-wine")).toBe(true);
    expect(LEGACY_SHOP_REDIRECT_SLUGS.has("rose-naturvin")).toBe(false);
  });

  it("keeps editorial copy indexed and self-canonical tone aligned with red", () => {
    const sv = mergeWineCategoryContent(getWineCategorySv("rose-naturvin")!);
    const en = mergeWineCategoryContent(
      getWineCategoryEn("rose-natural-wine")!,
    );
    const redSv = mergeWineCategoryContent(getWineCategorySv("rott-naturvin")!);

    expect(sv.h1).toBe("Rosé naturvin");
    expect(sv.title).toBe("Rosé naturvin: köp rosé naturvin online");
    expect(sv.metaDescription).toContain("Köp rosé naturvin online");
    expect(sv.description).toContain(
      "[Vad är naturvin?](/guider/vad-ar-naturvin)",
    );
    expect(sv.description).not.toMatch(/bara Stockholm|bara i Stockholm/i);
    expect(en.h1).toBe("Rosé natural wine");
    expect(en.title).toBe("Rosé Natural Wine Online | PACT Wines");
    expect(en.metaDescription).toContain("Buy rosé natural wine online");
    expect(en.description).toContain(
      "[What is natural wine?](/guides/what-is-natural-wine)",
    );
    expect(en.descriptionLink).toBeUndefined();

    expect(sv.title.length).toBeGreaterThan(20);
    expect(sv.metaDescription!.length).toBeGreaterThan(60);
    expect(sv.description!.length).toBeGreaterThan(redSv.description!.length * 0.7);

    expect(isColorNaturvinHub(sv)).toBe(true);
    expect(isColorNaturvinHub(en)).toBe(true);
    expect(categoryPageRobots("rose-naturvin", "sv")).toBeUndefined();
    expect(categoryPageRobots("rose-natural-wine", "en")).toBeUndefined();
    expect(isGuideShopLinkNoindexTarget("/vin/rose-naturvin")).toBe(false);
    expect(isGuideShopLinkNoindexTarget("/wine/rose-natural-wine")).toBe(false);
  });

  it("lists rose hubs in style pills and colour-hub explore links", () => {
    expect(SHOP_ROOT_STYLE_PILL_SLUGS_SV).toContain("rose-naturvin");
    expect(SHOP_ROOT_STYLE_PILL_SLUGS_EN).toContain("rose-natural-wine");

    const fromRed = getCategoryExploreLinks(
      getWineCategorySv("rott-naturvin")!,
    ).map((link) => link.href);
    expect(fromRed).toContain("/vin/rose-naturvin");

    expect(
      resolveNaturalWineColorCategoryLink("sv", { color: "Rose" }),
    ).toEqual({
      href: "/vin/rose-naturvin",
      label: "Se alla rosé naturviner →",
    });
  });
});
