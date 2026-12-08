import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  packingSourceShortHash,
  wholesalerPublicPackSlug,
} from "@/lib/pdp/public-pack-slug";
import {
  resolvePdpSixPackSource,
  sixPackSourceCatalogEntryFromWine,
  type SixPackSourceCatalogEntry,
} from "@/lib/pdp/six-pack-source";
import {
  filterProductsByPackingSource,
  publicPackSlugForProduct,
} from "@/lib/shop/filter-products-by-packing-source";
import type { Product } from "@/lib/shopify/types";

function expectedSlug(region: string | null, packingSourceId: string): string {
  return wholesalerPublicPackSlug(region, packingSourceId);
}

describe("wholesalerPublicPackSlug", () => {
  it("builds blandlada-{region}-{hash} without company names", () => {
    const id = "wholesaler:gamma wines sa";
    const slug = wholesalerPublicPackSlug("Languedoc", id);
    expect(slug).toMatch(/^blandlada-languedoc-[a-f0-9]{8}$/);
    expect(slug).toBe(
      `blandlada-languedoc-${packingSourceShortHash(id)}`,
    );
    expect(wholesalerPublicPackSlug(null, id)).toMatch(
      /^blandlada-france-[a-f0-9]{8}$/,
    );
    expect(slug).not.toMatch(/clos|gabriel|gamma|wines|sa/i);
    expect(
      createHash("sha256").update(id, "utf8").digest("hex").slice(0, 8),
    ).toBe(packingSourceShortHash(id));
  });

  it("differs by packing source even for the same region", () => {
    const a = wholesalerPublicPackSlug("Languedoc", "wholesaler:alpha");
    const b = wholesalerPublicPackSlug("Languedoc", "wholesaler:beta");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^blandlada-languedoc-/);
    expect(b).toMatch(/^blandlada-languedoc-/);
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
    expect(result.linkLabel).toBe("Domaine Nicolas Prigent");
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
      linkLabel: null,
      href: null,
      linkPreposition: null,
    });
  });
});

describe("resolvePdpSixPackSource — wholesaler / mixed box", () => {
  const gammaId = "wholesaler:gamma wines sa";
  const gammaSlug = expectedSlug("Languedoc", gammaId);
  const loireA: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:alpha",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
    linkLabel: "blandlådan från Loire",
    region: "Loire",
    publicSlug: expectedSlug("Loire", "wholesaler:alpha"),
  };
  const loireB: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:beta",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
    linkLabel: "blandlådan från Loire",
    region: "Loire",
    publicSlug: expectedSlug("Loire", "wholesaler:beta"),
  };
  const languedocOnly: SixPackSourceCatalogEntry = {
    packingSourceId: gammaId,
    kind: "wholesaler",
    customerLabel: "Blandlåda från Languedoc",
    linkLabel: "blandlådan från Languedoc",
    region: "Languedoc",
    publicSlug: gammaSlug,
  };

  it("uses mid-sentence link label, chip label, i/in preposition, and hashed fpack slug", () => {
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
    expect(result.linkLabel).toBe("blandlådan från Languedoc");
    expect(result.label).not.toMatch(/Gamma|grossist|wholesaler/i);
    expect(result.linkPreposition).toBe("in");
    expect(result.href).toBe(`/vin?fpack=${gammaSlug}`);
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
        linkLabel: null,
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

  it("EN mixed box uses mid-sentence link + chip label with in-preposition and hashed slug", () => {
    const catalog: SixPackSourceCatalogEntry[] = [
      {
        packingSourceId: gammaId,
        kind: "wholesaler",
        customerLabel: "Mixed box from Languedoc",
        linkLabel: "the Languedoc mixed box",
        region: "Languedoc",
        publicSlug: gammaSlug,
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
    expect(result.linkLabel).toBe("the Languedoc mixed box");
    expect(result.linkPreposition).toBe("in");
    expect(result.href).toBe(`/wine?fpack=${gammaSlug}`);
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
  it("builds wholesaler catalog rows with chip labels and hashed public slug", () => {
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
    expect(entry.linkLabel).toBe("blandlådan från Loire");
    expect(entry.publicSlug).toBe(
      expectedSlug("Loire", "wholesaler:hidden co"),
    );
    expect(entry.publicSlug).not.toMatch(/hidden/i);
  });
});

describe("filterProductsByPackingSource (hashed public slug)", () => {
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

  it("filters to only the exact packing source for the hashed slug", () => {
    const products = [
      wine({
        id: "w1",
        sourceType: "wholesaler",
        sourceName: "Gamma Wines SA",
        region: "Languedoc",
      }),
      wine({
        id: "w1b",
        sourceType: "wholesaler",
        sourceName: "Other Languedoc Co",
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
    const slug = publicPackSlugForProduct(products[0]!)!;
    expect(slug).toMatch(/^blandlada-languedoc-[a-f0-9]{8}$/);
    const out = filterProductsByPackingSource(products, [slug]);
    expect(out.map((p) => p.id)).toEqual(["w1"]);
  });

  it("does not match legacy region-only slugs", () => {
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

  it("keeps two same-region wholesalers separate via hash token", () => {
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
    const slugA = publicPackSlugForProduct(products[0]!)!;
    const slugB = publicPackSlugForProduct(products[1]!)!;
    expect(slugA).not.toBe(slugB);
    expect(filterProductsByPackingSource(products, [slugA]).map((p) => p.id)).toEqual(
      ["a"],
    );
    expect(filterProductsByPackingSource(products, [slugB]).map((p) => p.id)).toEqual(
      ["b"],
    );
  });
});
