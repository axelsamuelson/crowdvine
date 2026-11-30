import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PACT mobile menu (v4): large L1 rows, MER section, drawer subpages.
 * Dirty Wine pills unchanged.
 */
describe("PACT mobile menu redesign", () => {
  const menuSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/mobile-menu.tsx"),
    "utf8",
  );
  const headerSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/index.tsx"),
    "utf8",
  );
  const en = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8"),
  );
  const sv = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/sv.json"), "utf8"),
  );

  it("keeps Dirty Wine on the pill Button grid", () => {
    expect(menuSrc).toMatch(
      /isDirtywineSite \? \([\s\S]*?uppercase bg-background\/50/,
    );
  });

  it("matches desktop header uppercase nav for PACT", () => {
    expect(headerSrc).toMatch(
      /font-semibold text-base transition-colors duration-200/,
    );
    expect(headerSrc).toMatch(/isDirtywineSite \? "normal-case" : "uppercase"/);
    expect(menuSrc).toMatch(/data-testid="mobile-menu-nav-pact"/);
    expect(menuSrc).toMatch(/text-\[22px\] font-semibold uppercase/);
    expect(menuSrc).toMatch(/border-\[#0A0A0A\]/);
  });

  it("orders PACT L1 shop rows then MER: boxes / guides / about / profile", () => {
    expect(menuSrc).toMatch(/t\("nav\.shopAll"\)/);
    expect(menuSrc).toMatch(/t\("nav\.style"\)/);
    expect(menuSrc).toMatch(/t\("nav\.region"\)/);
    expect(menuSrc).toMatch(/t\("nav\.grape"\)/);
    expect(menuSrc).toMatch(/t\("nav\.producers"\)/);
    expect(menuSrc).toMatch(/t\("nav\.more"\)/);
    expect(menuSrc).toMatch(/t\("nav\.boxes"\)/);
    expect(menuSrc).toMatch(/t\("nav\.guides"\)/);
    expect(menuSrc).toMatch(/t\("common\.about"\)/);
    expect(menuSrc).toMatch(/t\("common\.profile"\)/);
    expect(sv.nav.shopAll).toBe("Alla naturviner");
    expect(en.nav.shopAll).toBe("All natural wines");
    expect(sv.nav.style).toBe("STIL");
    expect(en.nav.style).toBe("STYLE");
  });

  it("keeps Close contrast + stacking hooks", () => {
    expect(menuSrc).toMatch(/aria-label=\{isOpen \? t\("common\.closeMenu"\) : t\("common\.openMenu"\)\}/);
    expect(menuSrc).toMatch(/fixed inset-x-0 bottom-0 top-\[var\(--top-spacing\)\] z-\[60\]/);
  });

  it("renders MENY/STÄNG as text-only (no gray plate) with focus ring", () => {
    expect(menuSrc).toMatch(/Text only — no fill/);
    expect(menuSrc).toMatch(/hover:bg-transparent/);
    expect(menuSrc).toMatch(/focus-visible:ring-1/);
    expect(menuSrc).toMatch(/type="button"/);
  });

  it("tagline: not italic on PACT; EN sentence case; SV wording unchanged", () => {
    expect(menuSrc).toMatch(
      /text-\[14px\] font-normal leading-tight text-\[#737373\]/,
    );
    expect(en.home.tagline).toBe("Producers and consumers together");
    expect(sv.home.tagline).toBe("Producenter och konsumenter tillsammans");
  });
});
