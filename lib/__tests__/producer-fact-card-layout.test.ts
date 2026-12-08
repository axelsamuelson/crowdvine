import { describe, expect, it } from "vitest";

import {
  factCardWidthClass,
  resolveFactCardWidths,
} from "@/lib/i18n/producer-public-page";

describe("resolveFactCardWidths", () => {
  it("promotes a mobile orphan half card to fullMobile", () => {
    const resolved = resolveFactCardWidths([
      { id: "region", label: "Region", value: "Languedoc", widthMode: "half" },
      {
        id: "municipality",
        label: "Kommun",
        value: "Claret",
        widthMode: "half",
      },
      {
        id: "area",
        label: "Område",
        value: "Faugères",
        widthMode: "half",
      },
    ]);
    expect(resolved.map((entry) => entry.widthMode)).toEqual([
      "half",
      "half",
      "fullMobile",
    ]);
  });

  it("lets spaced area labels wrap instead of forcing full width", () => {
    const resolved = resolveFactCardWidths([
      { id: "region", label: "Region", value: "Languedoc", widthMode: "half" },
      {
        id: "area",
        label: "Område",
        value: "Pic Saint-Loup, Hérault",
        widthMode: "half",
      },
    ]);
    expect(resolved.map((entry) => entry.widthMode)).toEqual([
      "half",
      "half",
    ]);
  });

  it("uses fullMobile for long website tokens so Webb+Instagram share from sm", () => {
    const resolved = resolveFactCardWidths([
      { id: "region", label: "Region", value: "Languedoc", widthMode: "half" },
      {
        id: "founded",
        label: "Startår",
        value: "2016",
        widthMode: "half",
      },
      {
        id: "website",
        label: "Webb",
        value: "domainethomaschany.fr",
        href: "https://www.domainethomaschany.fr",
        widthMode: "half",
      },
      {
        id: "instagram",
        label: "Instagram",
        value: "@thomas.chany",
        href: "https://instagram.com/thomas.chany",
        widthMode: "half",
      },
      {
        id: "certification",
        label: "Certifiering",
        value:
          "ekologiskt certifierad (årgång 2024 och 2025), Ecocert ([certifikat](https://example.com))",
        richText: true,
        widthMode: "half",
      },
    ]);
    expect(resolved.find((e) => e.id === "website")?.widthMode).toBe(
      "fullMobile",
    );
    expect(resolved.find((e) => e.id === "instagram")?.widthMode).toBe(
      "fullMobile",
    );
    expect(resolved.find((e) => e.id === "certification")?.widthMode).toBe(
      "fullAlways",
    );
    expect(factCardWidthClass("fullMobile")).toBe("col-span-2 sm:col-span-1");
  });

  it("pairs Instagram with short certification instead of leaving an orphan", () => {
    const resolved = resolveFactCardWidths([
      { id: "region", label: "Region", value: "Languedoc", widthMode: "half" },
      {
        id: "municipality",
        label: "Kommun",
        value: "Claret",
        widthMode: "half",
      },
      {
        id: "area",
        label: "Område",
        value: "Pic Saint-Loup, Hérault",
        widthMode: "half",
      },
      {
        id: "website",
        label: "Webb",
        value: "chateaudelranq.fr",
        href: "https://www.chateaudelranq.fr",
        widthMode: "half",
      },
      {
        id: "instagram",
        label: "Instagram",
        value: "@chateaudelranq",
        href: "https://instagram.com/chateaudelranq",
        widthMode: "half",
      },
      {
        id: "certification",
        label: "Certifiering",
        value:
          "ekologiskt certifierad, Ecocert ([certifikat](https://example.com))",
        richText: true,
        widthMode: "half",
      },
    ]);
    expect(resolved.map((entry) => entry.widthMode)).toEqual([
      "half",
      "half",
      "half",
      "half",
      "half",
      "half",
    ]);
  });

  it("keeps an even run of short half-width cards paired", () => {
    const resolved = resolveFactCardWidths([
      { id: "a", label: "A", value: "One", widthMode: "half" },
      { id: "b", label: "B", value: "Two", widthMode: "half" },
      { id: "c", label: "C", value: "Three", widthMode: "half" },
      { id: "d", label: "D", value: "Four", widthMode: "half" },
    ]);
    expect(resolved.every((entry) => entry.widthMode === "half")).toBe(true);
  });
});
