import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { buyNaturalWineOnlineSwedenArticle } from "@/lib/guides/articles/buy-natural-wine-online-sweden";
import { whatIsNaturalWineArticle } from "@/lib/guides/articles/what-is-natural-wine";
import { getGuideShopLinks } from "@/lib/guides/shop-links";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import { getShopRootNaturalWineContent } from "@/lib/shop/shop-root-natural-wine-content";

const VIN_TITLE_SOURCE =
  "Naturvin online från små producenter i Frankrike | PACT Wines";
const VIN_META =
  "Naturvin online från små producenter i hela Frankrike. Vi samlar köpen på delade pallar från Languedoc och levererar inom Sverige.";
const VIN_CANONICAL = "https://pactwines.com/vin";

describe("/vin SEO lead + guide anchors (step 1)", () => {
  it("keeps /vin title, H1, meta description and canonical unchanged", () => {
    const pageSrc = readFileSync(
      resolve(process.cwd(), "app/vin/page.tsx"),
      "utf8",
    );
    expect(pageSrc).toContain(VIN_TITLE_SOURCE);
    expect(pageSrc).toContain(VIN_META);
    expect(pageSrc).toMatch(/canonical:\s*pageUrl/);
    expect(pageSrc).toContain("${PACT_PUBLIC_ORIGIN}/vin");
    expect(pageSrc).not.toMatch(/Köp naturvin|köp naturvin/i);

    expect(categoryPageTitle(VIN_TITLE_SOURCE, "PACT Wines")).toBe(
      "Naturvin online från små producenter i Frankrike",
    );
    expect(getShopRootNaturalWineContent("sv").h1).toBe("Naturvin");
    expect(getShopRootNaturalWineContent("sv").h1).not.toMatch(/köp/i);

    // Document the locked public absolute title + canonical for the PR table.
    expect(`${categoryPageTitle(VIN_TITLE_SOURCE, "PACT Wines")} | PACT Wines`).toBe(
      VIN_TITLE_SOURCE,
    );
    expect(VIN_CANONICAL).toBe("https://pactwines.com/vin");
  });

  it("removes the direct-Languedoc buy claim and aligns additives with the guide", () => {
    const content = getShopRootNaturalWineContent("sv");
    expect(content.intro).toBe(
      "Här kan du köpa naturvin online från små producenter i hela Frankrike, från Languedoc och Loire till Jura och Beaujolais. Allt samlas på delade pallar och levereras inom Sverige. Hemleverans i Stockholm och i resten av Sverige.",
    );
    expect(content.intro).not.toMatch(/Alsace/i);
    expect(content.intro).not.toMatch(/köper vi direkt|direkt av producenterna/i);
    expect(content.longDescription).not.toMatch(/ingenting tillsatt/i);
    expect(content.longDescription).toContain(
      "oftast lite eller inget tillsatt svavel, och få eller inga andra tillsatser",
    );
    expect(content.longDescription).toContain(
      "Oftast inga syntetiska bekämpningsmedel i vingården, ingen tillsatt jäst, inget socker, inga enzymer, ingen filtrering.",
    );
    expect(content.longDescription).not.toContain(
      "Inga syntetiska bekämpningsmedel",
    );
    expect(whatIsNaturalWineArticle.lede?.sv).toContain(
      "lite eller inget svavel, och få eller inga andra tillsatser",
    );
  });

  it("adds the two in-body /vin anchors without changing other anchors", () => {
    const svBodies = whatIsNaturalWineArticle.sections.flatMap((section) =>
      Array.isArray(section.body.sv) ? section.body.sv : [section.body.sv],
    );
    expect(svBodies).toContain(
      "Det går att [köpa naturvin online](/vin) från små producenter, med hemleverans i Sverige.",
    );
    expect(svBodies.filter((p) => p.includes("[köpa naturvin online](/vin)"))).toHaveLength(
      1,
    );
    // Existing in-body anchors stay as-is.
    expect(svBodies.some((p) => p.includes("[naturvin](/vin)"))).toBe(true);

    const shopLinks = getGuideShopLinks("/guider/vad-ar-naturvin");
    expect(shopLinks).toEqual([{ href: "/vin", anchor: "naturvin online" }]);

    const enBodies = buyNaturalWineOnlineSwedenArticle.sections.flatMap(
      (section) =>
        Array.isArray(section.body.en) ? section.body.en : [section.body.en],
    );
    const enVinAnchors = enBodies.filter((p) =>
      p.includes("[naturvin online](/vin)"),
    );
    expect(enVinAnchors).toHaveLength(1);
    expect(enVinAnchors[0]).toContain(
      "Swedish readers can browse the full shop for [naturvin online](/vin).",
    );
    expect(buyNaturalWineOnlineSwedenArticle.title.en).toBe(
      "Buying natural wine online in Sweden 2026 | PACT Wines",
    );
    expect(buyNaturalWineOnlineSwedenArticle.h1.en).toBe(
      "Buying natural wine online in Sweden 2026: how to do it and where to find it",
    );
  });
});
