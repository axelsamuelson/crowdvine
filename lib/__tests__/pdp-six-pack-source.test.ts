import { describe, expect, it } from "vitest";
import {
  resolvePdpSixPackSource,
  sixPackSourceCatalogEntryFromWine,
  type SixPackSourceCatalogEntry,
} from "@/lib/pdp/six-pack-source";

describe("resolvePdpSixPackSource — producer (single sender)", () => {
  it("links to the producer shop collection with the customer-facing name", () => {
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
    });
  });
});

describe("resolvePdpSixPackSource — wholesaler / mixed box", () => {
  const loireA: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:alpha",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
  };
  const loireB: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:beta",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Loire",
  };
  const languedocOnly: SixPackSourceCatalogEntry = {
    packingSourceId: "wholesaler:gamma wines sa",
    kind: "wholesaler",
    customerLabel: "Blandlåda från Languedoc",
  };

  it("uses cart-style Blandlåda label and fpack href when the region label is unique", () => {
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
    expect(result.href).toBe("/vin?fpack=wholesaler%3Agamma+wines+sa");
    expect(result.sourceType).toBe("wholesaler");
  });

  it("falls back when two wholesalers share the same region label", () => {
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
    });
  });

  it("EN mixed box uses Mixed box from {region}", () => {
    const catalog: SixPackSourceCatalogEntry[] = [
      {
        packingSourceId: "wholesaler:gamma wines sa",
        kind: "wholesaler",
        customerLabel: "Mixed box from Languedoc",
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
    expect(result.href).toBe("/wine?fpack=wholesaler%3Agamma+wines+sa");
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
  it("builds wholesaler catalog rows with cart labels", () => {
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
  });
});
