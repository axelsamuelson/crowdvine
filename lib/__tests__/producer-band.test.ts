import { describe, expect, it } from "vitest";
import {
  buildProducerBandLocationLine,
  producerBandCardWidthClass,
  producerBandCatalogTotal,
  producerBandCopy,
  producerBandGridClass,
  producerBandHref,
  producerBandShowSeeAllLink,
  producerBandTextColSpanClass,
  producerBandWineMetaLine,
  producerBandWinePriceLabel,
  selectProducerBandSiblings,
  sliceProducerBandWines,
  splitWineTitle,
} from "@/lib/product/producer-band";
import type { Product } from "@/lib/shopify/types";

function wine(partial: {
  id: string;
  handle: string;
  title?: string;
  color?: string;
  price?: number;
  producerId?: string;
}): Product {
  return {
    id: partial.id,
    handle: partial.handle,
    title: partial.title ?? partial.handle,
    productType: "wine",
    producerId: partial.producerId ?? "producer-a",
    availableForSale: true,
    tags: partial.color ? [partial.color] : [],
    wineEnrichment: {
      color: partial.color ?? null,
      grapeVarieties: null,
      appellation: null,
    },
    priceRange: {
      minVariantPrice: {
        amount: String(partial.price ?? 180),
        currencyCode: "SEK",
      },
      maxVariantPrice: {
        amount: String(partial.price ?? 180),
        currencyCode: "SEK",
      },
    },
    priceBreakdown: {
      costAmount: 0,
      exchangeRate: 1,
      alcoholTaxCents: 0,
      marginPercentage: 0,
      basePriceCents: Math.round((partial.price ?? 180) * 100),
    },
  } as unknown as Product;
}

describe("selectProducerBandSiblings", () => {
  const current = wine({
    id: "current",
    handle: "current-wine",
    title: "Current 2024",
    color: "red",
    price: 200,
  });

  it("excludes the current wine and orders like the producer page (color then price)", () => {
    const pool = [
      wine({ id: "w1", handle: "white-dear", title: "White Dear 2023", color: "white", price: 220 }),
      wine({ id: "w2", handle: "red-cheap", title: "Red Cheap 2022", color: "red", price: 150 }),
      wine({ id: "w3", handle: "red-pricey", title: "Red Pricey 2021", color: "red", price: 280 }),
      wine({ id: "current", handle: "current-wine", title: "Current 2024", color: "red", price: 200 }),
    ];

    const siblings = selectProducerBandSiblings(current, pool);
    expect(siblings.map((w) => w.handle)).toEqual([
      "red-cheap",
      "red-pricey",
      "white-dear",
    ]);
  });

  it("returns an empty list when the producer has no other wines", () => {
    expect(selectProducerBandSiblings(current, [current])).toEqual([]);
  });
});

describe("ProducerBand scaling helpers", () => {
  it("slices to max 4 displayed wines", () => {
    const siblings = Array.from({ length: 6 }, (_, i) =>
      wine({ id: `s${i}`, handle: `s-${i}`, color: "red", price: 100 + i }),
    );
    expect(sliceProducerBandWines(siblings)).toHaveLength(4);
    expect(producerBandShowSeeAllLink(siblings.length)).toBe(true);
    expect(producerBandCatalogTotal(siblings.length)).toBe(7);
  });

  it("computes {n} as siblings + current and hides Link 2 at ≤4 siblings", () => {
    expect(producerBandCatalogTotal(0)).toBe(1);
    expect(producerBandCatalogTotal(1)).toBe(2);
    expect(producerBandCatalogTotal(3)).toBe(4);
    expect(producerBandCatalogTotal(4)).toBe(5);
    expect(producerBandCatalogTotal(5)).toBe(6);
    expect(producerBandShowSeeAllLink(4)).toBe(false);
    expect(producerBandShowSeeAllLink(5)).toBe(true);
  });

  it("narrows the card for 0 and 1 siblings on desktop", () => {
    expect(producerBandCardWidthClass(0)).toContain("lg:w-[calc(2*((100%-82px)/4)+16px)]");
    expect(producerBandCardWidthClass(1)).toContain("lg:w-[calc(3*((100%-82px)/4)+32px)]");
    expect(producerBandCardWidthClass(2)).toBe("w-full");
    expect(producerBandCardWidthClass(4)).toBe("w-full");
  });

  it("assigns desktop text spans for 0/1/2/3/4+ siblings", () => {
    expect(producerBandTextColSpanClass(0)).toBe("col-span-full");
    expect(producerBandTextColSpanClass(1)).toContain("lg:col-span-2");
    expect(producerBandTextColSpanClass(2)).toContain("lg:col-span-2");
    expect(producerBandTextColSpanClass(3)).toContain("lg:col-span-1");
    expect(producerBandTextColSpanClass(4)).toBe("col-span-full");
    expect(producerBandTextColSpanClass(5)).toBe("col-span-full");
  });

  it("uses a 3-col desktop grid only for exactly 1 sibling", () => {
    expect(producerBandGridClass(1)).toContain("lg:grid-cols-3");
    expect(producerBandGridClass(0)).toContain("lg:grid-cols-4");
    expect(producerBandGridClass(2)).toContain("lg:grid-cols-4");
    expect(producerBandGridClass(4)).toContain("lg:grid-cols-4");
  });
});

describe("ProducerBand locale links and copy", () => {
  it("builds EN producer URLs under /producers and SV under /producenter", () => {
    expect(producerBandHref("mas-des-mesures", "sv")).toBe(
      "/producenter/mas-des-mesures",
    );
    expect(producerBandHref("mas-des-mesures", "en")).toBe(
      "/producers/mas-des-mesures",
    );
    expect(producerBandHref(null, "en")).toBeNull();
  });

  it("localizes empty / more-about / see-all copy with producer name and {n}", () => {
    const sv = producerBandCopy("sv", "Mas des Mesures", 6);
    expect(sv.kicker).toBe("Producent");
    expect(sv.empty).toBe(
      "Inga andra viner från Mas des Mesures finns i sortimentet just nu.",
    );
    expect(sv.moreAbout).toBe("Mer om Mas des Mesures");
    expect(sv.seeAll).toBe("Se alla 6 viner från Mas des Mesures");

    const en = producerBandCopy("en", "Mas des Mesures", 6);
    expect(en.kicker).toBe("Producer");
    expect(en.empty).toBe(
      "No other wines from Mas des Mesures are available right now.",
    );
    expect(en.moreAbout).toBe("More about Mas des Mesures");
    expect(en.seeAll).toBe("See all 6 wines from Mas des Mesures");
  });
});

describe("ProducerBand wine card helpers", () => {
  it("splits vintage from the title and formats type · year", () => {
    expect(splitWineTitle("Up Tempo 2024")).toEqual({
      name: "Up Tempo",
      vintage: "2024",
    });
    const product = wine({
      id: "1",
      handle: "up-tempo-2024",
      title: "Up Tempo 2024",
      color: "red",
      price: 150,
    });
    expect(producerBandWineMetaLine(product, "sv")).toBe("Rött · 2024");
    expect(producerBandWineMetaLine(product, "en")).toBe("Red · 2024");
  });

  it("formats prices via formatMoney for SV (kr) and EN (SEK)", () => {
    const product = wine({
      id: "1",
      handle: "x",
      title: "X 2024",
      price: 150,
    });
    expect(producerBandWinePriceLabel(product, "sv").replace(/\u00a0/g, " ")).toBe(
      "150 kr",
    );
    expect(producerBandWinePriceLabel(product, "en").replace(/\u00a0/g, " ")).toBe(
      "150 SEK",
    );
  });

  it("builds location lines omitting empty segments", () => {
    expect(
      buildProducerBandLocationLine(
        {
          name: "Test",
          region: "Languedoc",
          subregion: "Faugères",
          certification: "natural",
        },
        "sv",
      ),
    ).toMatch(/^Languedoc · Faugères · /);
    expect(
      buildProducerBandLocationLine(
        { name: "Test", region: "Rhône", subregion: null, certification: null },
        "en",
      ),
    ).toBe("Rhône");
  });
});
