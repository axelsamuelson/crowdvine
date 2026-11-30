import { describe, expect, it } from "vitest";

import {
  canonicalizeGrapeToken,
  grapeVarietiesInclude,
  normalizeGrapeToken,
  parseGrapeVarietyParts,
} from "@/lib/grape-match";

describe("parseGrapeVarietyParts", () => {
  it("splits on commas and semicolons and trims", () => {
    expect(parseGrapeVarietyParts("Grenache Blanc, Roussanne; Clairette")).toEqual([
      "Grenache Blanc",
      "Roussanne",
      "Clairette",
    ]);
  });

  it("returns empty for blank input", () => {
    expect(parseGrapeVarietyParts(null)).toEqual([]);
    expect(parseGrapeVarietyParts("  ")).toEqual([]);
  });
});

describe("normalizeGrapeToken", () => {
  it("lowercases and strips accents", () => {
    expect(normalizeGrapeToken("  Mourvèdre  ")).toBe("mourvedre");
  });
});

describe("grapeVarietiesInclude", () => {
  it("does not match Grenache Blanc as Grenache", () => {
    expect(
      grapeVarietiesInclude("Grenache Blanc, Roussanne", "Grenache"),
    ).toBe(false);
  });

  it("matches Grenache Blanc and Roussanne exactly", () => {
    const raw = "Grenache Blanc, Roussanne";
    expect(grapeVarietiesInclude(raw, "Grenache Blanc")).toBe(true);
    expect(grapeVarietiesInclude(raw, "Roussanne")).toBe(true);
  });

  it("matches Mourvedre to Mourvèdre", () => {
    expect(grapeVarietiesInclude("Mourvedre", "Mourvèdre")).toBe(true);
    expect(grapeVarietiesInclude("Mourvèdre, Syrah", "Mourvedre")).toBe(true);
  });

  it("matches Rousanne to Roussanne", () => {
    expect(grapeVarietiesInclude("Rousanne, Marsanne", "Roussanne")).toBe(true);
  });

  it("matches Chenin to Chenin Blanc", () => {
    expect(grapeVarietiesInclude("Chenin", "Chenin Blanc")).toBe(true);
    expect(grapeVarietiesInclude("Chenin Blanc", "Chenin")).toBe(true);
  });

  it("matches Syrah/Shiraz to Syrah", () => {
    expect(grapeVarietiesInclude("Syrah/Shiraz", "Syrah")).toBe(true);
    expect(grapeVarietiesInclude("Carignan, Syrah/Shiraz", "Syrah")).toBe(true);
  });

  it("does not match Carignan Blanc as Carignan", () => {
    expect(grapeVarietiesInclude("Carignan Blanc", "Carignan")).toBe(false);
    expect(grapeVarietiesInclude("Carignan Blanc", "Carignan Blanc")).toBe(true);
  });

  it("supports semicolon separators", () => {
    expect(grapeVarietiesInclude("Syrah; Grenache", "Grenache")).toBe(true);
    expect(grapeVarietiesInclude("Syrah; Grenache Blanc", "Grenache")).toBe(
      false,
    );
  });

  it("ignores accents when comparing", () => {
    expect(grapeVarietiesInclude("Aligoté", "Aligote")).toBe(true);
    expect(grapeVarietiesInclude("Aligote", "Aligoté")).toBe(true);
  });

  it("maps Grenache Noir to Grenache", () => {
    expect(grapeVarietiesInclude("Grenache Noir", "Grenache")).toBe(true);
  });

  it("maps Muscat Petit Grain variants to Muscat Blanc à Petits Grains", () => {
    expect(
      grapeVarietiesInclude(
        "Muscat (Petit Grain Blanc)",
        "Muscat Blanc à Petits Grains",
      ),
    ).toBe(true);
    expect(
      grapeVarietiesInclude("Muscat Petit Grain", "Muscat Blanc à Petits Grains"),
    ).toBe(true);
    expect(
      grapeVarietiesInclude("Muscat Blanc à Petits Grains", "Muscat"),
    ).toBe(false);
  });

  it("maps Maccabeu to Macabeu", () => {
    expect(grapeVarietiesInclude("Maccabeu", "Macabeu")).toBe(true);
  });
});

describe("canonicalizeGrapeToken", () => {
  it("returns canonical display for known synonyms", () => {
    expect(canonicalizeGrapeToken("mourvedre")).toBe("Mourvèdre");
    expect(canonicalizeGrapeToken("Chenin")).toBe("Chenin Blanc");
  });
});
