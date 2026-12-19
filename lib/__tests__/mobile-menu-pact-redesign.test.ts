import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PACT mobile menu (v4): large L1 rows, MER section, drawer subpages.
 * Dirty Wine has its own header and is not branched inside this menu.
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

  it("does not branch Dirty Wine inside the PACT menu", () => {
    expect(menuSrc).not.toMatch(/isDirtywineSite/);
    expect(headerSrc).not.toMatch(/isDirtywineSite/);
    expect(menuSrc).not.toMatch(/uppercase bg-background\/50/);
  });

  it("matches desktop header uppercase nav for PACT", () => {
    expect(headerSrc).toMatch(
      /font-semibold text-base uppercase transition-colors duration-200/,
    );
    expect(headerSrc).toMatch(/text-base uppercase/);
    expect(menuSrc).toMatch(/data-testid="mobile-menu-nav-pact"/);
    expect(menuSrc).toMatch(/text-\[22px\] font-semibold uppercase/);
    expect(menuSrc).toMatch(/border-\[#0A0A0A\]/);
  });

  it("orders PACT L1 shop rows then MER: boxes / guides / about / profile", () => {
    // Root L1: Alla naturviner →, Naturvinslådor →, Stil ›, Region ›, Druva ›, Producenter ›
    const rootNav = menuSrc.match(
      /data-testid="mobile-menu-nav-pact"[\s\S]*?t\("nav\.more"\)/,
    )?.[0];
    expect(rootNav).toBeTruthy();
    expect(rootNav).toMatch(
      /t\("nav\.shopAll"\)[\s\S]*?t\("nav\.boxes"\)[\s\S]*?t\("nav\.style"\)[\s\S]*?t\("nav\.region"\)[\s\S]*?t\("nav\.grape"\)[\s\S]*?t\("nav\.producers"\)/,
    );
    // Boxes must not remain on the Stil subpage
    const styleSubpage = menuSrc.match(
      /id="style"[\s\S]*?<\/SubpageShell>/,
    )?.[0];
    expect(styleSubpage).toBeTruthy();
    expect(styleSubpage).not.toMatch(/t\("nav\.boxes"\)/);
    expect(menuSrc).toMatch(/t\("nav\.more"\)/);
    expect(menuSrc).toMatch(/t\("nav\.guides"\)/);
    expect(menuSrc).toMatch(/t\("common\.about"\)/);
    expect(menuSrc).toMatch(/t\("common\.profile"\)/);
    expect(sv.nav.shopAll).toBe("Alla naturviner");
    expect(en.nav.shopAll).toBe("All natural wines");
    expect(sv.nav.boxes).toBe("Naturvinslådor");
    expect(en.nav.boxes).toBe("Natural wine boxes");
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

  it("drops PACT slogan footer; keeps sticky locbar and contact under Profil", () => {
    // Meny B / mobil-b: no tagline in the PACT drawer (Axel). Dirty Wine keeps it.
    const pactPanel = menuSrc.match(
      /data-testid="mobile-menu-panel-pact"[\s\S]*?data-testid="mobile-menu-locbar"/,
    )?.[0];
    expect(pactPanel).toBeTruthy();
    expect(pactPanel).not.toMatch(/home\.tagline/);
    expect(menuSrc).toMatch(/data-testid="mobile-menu-locbar"/);
    expect(menuSrc).toMatch(/mailto:customer@pactwines\.com/);
    expect(menuSrc).toMatch(/instagram\.com\/pactwines/);
    // Copy still exists for other surfaces (site footer, Dirty Wine).
    expect(en.home.tagline).toBe("Producers and consumers together");
    expect(sv.home.tagline).toBe("Producenter och konsumenter tillsammans");
  });
});


