import { describe, expect, it, vi } from "vitest";
import { wholesalerPublicPackSlug } from "@/lib/pdp/public-pack-slug";
import {
  resolvePdpSixPackSource,
  sixPackSourceCatalogEntryFromWine,
  type SixPackSourceCatalogEntry,
} from "@/lib/pdp/six-pack-source";
import { filterProductsByPackingSource } from "@/lib/shop/filter-products-by-packing-source";
import type { Product } from "@/lib/shopify/types";

describe("wholesalerPublicPackSlug", () => {
  it("builds blandlada-{region} without company names", () => {
    expect(wholesalerPublicPackSlug("Languedoc")).toBe("blandlada-languedoc");
    expect(wholesalerPublicPackSlug(null)).toBe("blandlada-france");
    expect(wholesalerPublicPackSlug("Loire")).not.toMatch(/clos|gabriel|gamma/i);
  });
});

describe("resolvePdpSixPackSource — producer (single sender)", () => {
  it("links to the producer shop collection with från/{from} preposition", () => {
    const result = resolvePdpSixPackSource({
      locale: "sv",
      sourceType: "producer",
      producerId: "prod-uuid-1",
      legalProducerName: "Domaine Nicolas Prigent",
      producerDisplayName: null,
    });
    expect(result.mode).toBe("linked");
    if (result.mode !== "linked") return;
    expect(result.sourceType).toBe("producer");
    expect(result.label).toBe("Domaine Nicolas Prigent");
    expect(result.linkPreposition).toBe("from");
    expect(result.href).toMatch(/^\/vin\//);
    expect(result.href).not.toContain("fpack=");
  });

  it("falls back when producer id is missing", () => {
    const result = resolvePdpSixPackSource({
      locale: "sv",
      sourceType: "producer",
      producerId: null,
      legalProducerName: "Someone",
    });
    expect(result).toEqual({
      mode: "fallback",
      sourceType: "producer",
      label: null,
      href: null,
      linkPreposition: null,
    });
  });
});

describe("resolvePdpSixPackSource — wholesaler / mixed box", () => {
  const loireA: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:alpha",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
    region: "Loire",
    publicSlug: "blandlada-loire",
  };
  const loireB: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:beta",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
    region: "Loire",
    publicSlug: "blandlada-loire",
  };
  const languedocOnly: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:gamma wines sa",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Languedoc",
    region: "Languedoc",
    publicSlug: "blandlada-languedoc",
  };

  it("uses cart Blandlåda label, i/in preposition, and public fpack slug (no company name)", () => {
    const result = resolvePdpSixPackSource({
      locale: "sv",
      sourceType: "wholesaler",
      sourceName: "Gamma Wines SA",
      region: "Languedoc",
      catalog: [loireA, languedocOnly],
    });
    expect(result.mode).toBe("linked");
    if (result.mode !== "linked") return;
    expect(result.label).toBe("Blandlåda från Languedoc");
    expect(result.label).not.toMatch(/Gamma|grossist|wholesaler/i);
    expect(result.linkPreposition).toBe("in");
    expect(result.href).toBe("/vin?fpack=blandlada-languedoc");
    expect(result.href).not.toMatch(/gamma|wines|sa|clos|gabriel/i);
    expect(result.sourceType).toBe("wholesaler");
  });

  it("falls back when two wholesalers share the same region label", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = resolvePdpSixPackSource({
        locale: "sv",
        sourceType: "wholesaler",
        sourceName: "Alpha",
        region: "Loire",
        catalog: [loireA, loireB, languedocOnly],
      });
      expect(result).toEqual({
        mode: "fallback",
        sourceType: "wholesaler",
        label: null,
        href: null,
        linkPreposition: null,
      });
    } finally {
      warn.mockRestore();
    }
  });

  it("warns and uses fallback B when multiple wholesalers share one customer-facing name", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = resolvePdpSixPackSource({
        locale: "sv",
        sourceType: "wholesaler",
        sourceName: "Alpha",
        region: "Loire",
        catalog: [loireA, loireB, languedocOnly],
      });
      expect(result.mode).toBe("fallback");
      expect(result.href).toBeNull();
      expect(warn).toHaveBeenCalled();
      const [message, meta] = warn.mock.calls[0] ?? [];
      expect(String(message)).toMatch(/not unique|fallback B/i);
      expect(meta).toMatchObject({
        customerLabel: "Blandlåda från Loire",
        ownerCount: 2,
      });
    } finally {
      warn.mockRestore();
    }
  });

  it("EN mixed box uses Mixed box from {region} with in-preposition and same public slug", () => {
    const catalog: SixPackSourceCatalogEntry[] = [
      {
        packingSourceId: "wholesaler:gamma wines sa",
        kind: "wholesaler",
        customerLabel: "Mixed box from Languedoc",
        region: "Languedoc",
        publicSlug: "blandlada-languedoc",
      },
    ];
    const result = resolvePdpSixPackSource({
      locale: "en",
      sourceType: "wholesale",
      sourceName: "Gamma Wines SA",
      region: "Languedoc",
      catalog,
    });
    expect(result.mode).toBe("linked");
    if (result.mode !== "linked") return;
    expect(result.label).toBe("Mixed box from Languedoc");
    expect(result.linkPreposition).toBe("in");
    expect(result.href).toBe("/wine?fpack=blandlada-languedoc");
    expect(result.href).not.toMatch(/gamma|wines/i);
  });

  it("falls back with empty catalog (cannot prove uniqueness)", () => {
    const result = resolvePdpSixPackSource({
      locale: "sv",
      sourceType: "wholesaler",
      sourceName: "Solo",
      region: "Provence",
      catalog: [],
    });
    expect(result.mode).toBe("fallback");
  });
});

describe("sixPackSourceCatalogEntryFromWine", () => {
  it("builds wholesaler catalog rows with cart labels and public slug (no company in slug)", () => {
    const entry = sixPackSourceCatalogEntryFromWine(
      {
        sourceType: "wholesaler",
        sourceName: "Hidden Co",
        region: "Loire",
      },
      "sv",
    );
    expect(entry.packingSourceId).toBe("wholesaler:hidden co");
    expect(entry.customerLabel).toBe("Blandlåda från Loire");
    expect(entry.publicSlug).toBe("blandlada-loire");
    expect(entry.publicSlug).not.toMatch(/hidden/i);
  });
});

describe("filterProductsByPackingSource (public slug)", () => {
  function wine(partial: {
    id: string;
    sourceType: string;
    sourceName?: string;
    producerId?: string;
    region?: string;
  }): Product {
    return {
      id: partial.id,
      title: partial.id,
      handle: partial.id,
      description: "",
      descriptionHtml: "",
      featuredImage: {
        id: "i",
        url: "/",
        altText: "",
        width: 1,
        height: 1,
      },
      currencyCode: "SEK",
      priceRange: {
        minVariantPrice: { amount: "100", currencyCode: "SEK" },
        maxVariantPrice: { amount: "100", currencyCode: "SEK" },
      },
      seo: { title: "", description: "" },
      options: [],
      tags: [],
      variants: [],
      images: [],
      availableForSale: true,
      sourceType: partial.sourceType,
      sourceName: partial.sourceName ?? null,
      producerId: partial.producerId,
      region: partial.region ?? null,
    } as Product;
  }

  it("filters to only the unique sender for blandlada-languedoc", () => {
    const products = [
      wine({
        id: "w1",
        sourceType: "wholesaler",
        sourceName: "Gamma Wines SA",
        region: "Languedoc",
      }),
      wine({
        id: "w2",
        sourceType: "producer",
        producerId: "p1",
        region: "Languedoc",
      }),
      wine({
        id: "w3",
        sourceType: "wholesaler",
        sourceName: "Other Co",
        region: "Loire",
      }),
    ];
    const out = filterProductsByPackingSource(products, [
      "blandlada-languedoc",
    ]);
    expect(out.map((p) => p.id)).toEqual(["w1"]);
  });

  it("returns empty when two wholesalers share the region slug", () => {
    const products = [
      wine({
        id: "a",
        sourceType: "wholesaler",
        sourceName: "Alpha",
        region: "Loire",
      }),
      wine({
        id: "b",
        sourceType: "wholesaler",
        sourceName: "Beta",
        region: "Loire",
      }),
    ];
    expect(filterProductsByPackingSource(products, ["blandlada-loire"])).toEqual(
      [],
    );
  });
});
