import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Del A / v4 menu acceptance — static source guards for Escape/aria,
 * scrim, OM OSS placement, and mega-menu row rules.
 */
describe("header menu del A", () => {
  const headerSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/index.tsx"),
    "utf8",
  );
  const megaSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/shop-mega-menu.tsx"),
    "utf8",
  );
  const panelSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/shop-mega-panel.tsx"),
    "utf8",
  );
  const menuSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/mobile-menu.tsx"),
    "utf8",
  );
  const megaDataSrc = readFileSync(
    resolve(process.cwd(), "lib/nav/shop-mega-menu.ts"),
    "utf8",
  );
  const sv = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/sv.json"), "utf8"),
  );
  const en = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8"),
  );

  it("adds OM OSS after GUIDER in the desktop header with paths.about", () => {
    expect(headerSrc).toMatch(
      /t\("nav\.guides"\)[\s\S]*?t\("common\.about"\)[\s\S]*?paths\.about/,
    );
  });

  it("keeps mega-menu category anchors as plain href anchors (SSR-friendly)", () => {
    expect(megaSrc).toMatch(/<a\s+href=\{href\}/);
    expect(panelSrc).toMatch(/<a\s*\n?\s*href=\{link\.href\}/);
    expect(panelSrc).not.toMatch(/onMouseEnter[\s\S]{0,40}createElement/);
  });

  it("uses a rgba(0,0,0,.35) scrim under the mega panel that closes on click", () => {
    expect(megaSrc).toMatch(/data-testid="shop-mega-scrim"/);
    expect(megaSrc).toMatch(/bg-\[rgba\(0,0,0,0\.35\)\]/);
    expect(megaSrc).toMatch(/onClick=\{closeNow\}/);
    expect(megaSrc).toMatch(/z-30/);
    expect(megaSrc).toMatch(/z-40/);
  });

  it("unmounts the scrim when closed and closes on mega link click + route change", () => {
    expect(megaSrc).toMatch(/createPortal/);
    expect(megaSrc).toMatch(/data-testid="shop-mega-scrim"/);
    expect(megaSrc).toMatch(/open && portalReady/);
    expect(megaSrc).toMatch(/target\?\.closest\("a\[href\]"\)/);
    expect(megaSrc).toMatch(/\}, \[pathname\]\)/);
    expect(megaSrc).toMatch(/data-mega-open=\{open \? "true" : "false"\}/);
    expect(megaSrc).toMatch(/onMouseLeave=\{\(\) => \{[\s\S]*?closeNow\(\)/);
  });

  it("closes the mega menu on Escape and returns focus to the opener", () => {
    expect(megaSrc).toMatch(/event\.key !== "Escape"/);
    expect(megaSrc).toMatch(/buttonRef\.current\?\.focus\(\)/);
  });

  it("uses identical 1px #0A0A0A row rules (no zebra / no light-gray alternation)", () => {
    expect(panelSrc).not.toMatch(/bg-muted/);
    expect(panelSrc).not.toMatch(/function band/);
    expect(panelSrc).not.toMatch(/rgba\(10,10,10,0\.10\)/);
    expect(panelSrc).toMatch(/MEGA_RULE = "border-\[#0A0A0A\]"/);
    expect(panelSrc).toMatch(/flex min-w-0 flex-col bg-background/);
    expect(menuSrc).toMatch(/PACT_RULE = "border-\[#0A0A0A\]"/);
    expect(menuSrc).not.toMatch(/border-\[rgba\(10,10,10,0\.10\)\]/);
  });

  it("removes Guider/Guides from the Utforska mega column", () => {
    expect(megaDataSrc).not.toMatch(/EXPLORE_GUIDES/);
    expect(megaDataSrc).not.toMatch(/label: "Guider"/);
    expect(megaDataSrc).not.toMatch(/label: "Guides"/);
  });

  it("wires mobile menu aria-expanded and open/close labels", () => {
    expect(menuSrc).toMatch(/aria-expanded=\{isOpen\}/);
    expect(menuSrc).toMatch(
      /aria-label=\{isOpen \? t\("common\.closeMenu"\) : t\("common\.openMenu"\)\}/,
    );
    expect(sv.common.openMenu).toBe("Öppna meny");
    expect(sv.common.closeMenu).toBe("Stäng meny");
    expect(en.common.openMenu).toBe("Open menu");
    expect(en.common.closeMenu).toBe("Close menu");
  });

  it("closes the mobile drawer on Escape and returns focus to the menu button", () => {
    expect(menuSrc).toMatch(/menuButtonRef/);
    expect(menuSrc).toMatch(/event\.key !== "Escape"/);
    expect(menuSrc).toMatch(/menuButtonRef\.current\?\.focus\(\)/);
  });

  it("keeps mobile menu open/close callbacks stable (useCallback in provider)", () => {
    const ctxSrc = readFileSync(
      resolve(process.cwd(), "components/layout/header/mobile-menu-context.tsx"),
      "utf8",
    );
    expect(ctxSrc).toMatch(/useCallback\(\(\) => setIsOpen\(true\), \[\]\)/);
    expect(ctxSrc).toMatch(/useCallback\(\(\) => setIsOpen\(false\), \[\]\)/);
  });

  it("shows › for drawer subpages and → for direct PLP links", () => {
    expect(menuSrc).toMatch(/>\s*›\s*</);
    expect(menuSrc).toMatch(/>\s*→\s*</);
    expect(menuSrc).toMatch(/aria-expanded=\{pactPanel === "style"\}/);
  });

  it("uses Tillbaka on subpages and edge-to-edge PACT shell without radius", () => {
    expect(menuSrc).toMatch(/data-testid="mobile-menu-panel-pact"/);
    expect(menuSrc).toMatch(/t\("common\.back"\)/);
    expect(sv.common.back).toBe("Tillbaka");
    expect(en.common.back).toBe("Back");
    const pactPanel = menuSrc.match(
      /data-testid="mobile-menu-panel-pact"[\s\S]*?data-testid="mobile-menu-nav-pact"/,
    )?.[0];
    expect(pactPanel).toBeTruthy();
    expect(pactPanel).not.toMatch(/\brounded\b/);
  });

  it("keeps Sverige·SEK·Svenska in a sticky locbar (prototype mobil-b) with scroll fade", () => {
    expect(menuSrc).toMatch(/data-testid="mobile-menu-locbar"/);
    expect(menuSrc).toMatch(/MobileShoppingContextRow/);
    expect(menuSrc).not.toMatch(/paddingBottom: Math\.max\(footerHeight/);
    // Dirty Wine still uses the tagline footer; PACT root uses locbar instead.
    const pactPanel = menuSrc.match(
      /data-testid="mobile-menu-panel-pact"[\s\S]*?data-testid="mobile-menu-locbar"/,
    )?.[0];
    expect(pactPanel).toBeTruthy();
    expect(pactPanel).not.toMatch(/home\.tagline/);
    expect(menuSrc).toMatch(/data-testid="mobile-menu-scroll-fade"/);
    expect(menuSrc).toMatch(/from-background to-transparent/);
  });
});


