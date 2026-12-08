import { describe, expect, it } from "vitest";

import { resolveFactCardFullWidth } from "@/lib/i18n/producer-public-page";

describe("resolveFactCardFullWidth", () => {
  it("promotes the last half-width card when the count is odd", () => {
    const resolved = resolveFactCardFullWidth([
      { id: "region", label: "Region", value: "Languedoc", fullWidth: false },
      {
        id: "municipality",
        label: "Kommun",
        value: "Claret",
        fullWidth: false,
      },
      {
        id: "area",
        label: "Område",
        value: "Faugères",
        fullWidth: false,
      },
    ]);
    expect(resolved.map((entry) => entry.fullWidth)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("lets spaced area labels wrap instead of forcing full width", () => {
    const resolved = resolveFactCardFullWidth([
      { id: "region", label: "Region", value: "Languedoc", fullWidth: false },
      {
        id: "area",
        label: "Område",
        value: "Pic Saint-Loup, Hérault",
        fullWidth: false,
      },
    ]);
    expect(resolved.map((entry) => entry.fullWidth)).toEqual([false, false]);
  });

  it("forces long website labels and certification to full width", () => {
    const resolved = resolveFactCardFullWidth([
      { id: "region", label: "Region", value: "Languedoc", fullWidth: false },
      {
        id: "founded",
        label: "Startår",
        value: "2016",
        fullWidth: false,
      },
      {
        id: "website",
        label: "Webb",
        value: "domainethomaschany.fr",
        href: "https://www.domainethomaschany.fr",
        fullWidth: false,
      },
      {
        id: "instagram",
        label: "Instagram",
        value: "@thomas.chany",
        href: "https://instagram.com/thomas.chany",
        fullWidth: false,
      },
      {
        id: "certification",
        label: "Certifiering",
        value: "ekologiskt certifierad (årgång 2024 och 2025), Ecocert",
        richText: true,
        fullWidth: true,
      },
    ]);
    expect(resolved.find((e) => e.id === "website")?.fullWidth).toBe(true);
    expect(resolved.find((e) => e.id === "instagram")?.fullWidth).toBe(true);
    expect(resolved.find((e) => e.id === "certification")?.fullWidth).toBe(
      true,
    );
  });

  it("keeps an even run of short half-width cards paired", () => {
    const resolved = resolveFactCardFullWidth([
      { id: "a", label: "A", value: "One", fullWidth: false },
      { id: "b", label: "B", value: "Two", fullWidth: false },
      { id: "c", label: "C", value: "Three", fullWidth: false },
      { id: "d", label: "D", value: "Four", fullWidth: false },
    ]);
    expect(resolved.every((entry) => entry.fullWidth === false)).toBe(true);
  });
});
