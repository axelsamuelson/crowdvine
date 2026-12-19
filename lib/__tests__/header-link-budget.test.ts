import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Server render of the header as Google first sees it (no user interaction).
let mockPath = "/vin";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPath,
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/hooks/use-user-role", () => ({ useUserRole: () => ({ role: null, loading: false }) }));
vi.mock("@/lib/hooks/use-portal-access", () => ({
  usePortalAccess: () => ({ showPortalToggle: false, isB2BOnly: false, loading: false }),
}));
vi.mock("@/lib/hooks/use-admin-status", () => ({ useAdminStatus: () => ({ isAdmin: false, loading: false }) }));
vi.mock("@/components/layout/header/mobile-menu-context", () => ({
  useMobileMenu: () => ({ isOpen: false, openMobileMenu: () => {}, closeMobileMenu: () => {} }),
}));

import { Header } from "@/components/layout/header";
import { columnsFromCatalog } from "@/lib/nav/shop-mega-menu";

const MAX_LINKS = 90;
const MAX_UNIQUE = 50;

function producers(n: number) {
  return Array.from({ length: n }, (_, i) => ({ handle: `producent-${i}`, title: `Producent ${i}` }));
}

function megaLinks(prefix: string, n: number) {
  return Array.from({ length: n }, (_, i) => ({ href: `${prefix}/${i}`, label: `L${i}` }));
}

function renderHeader(path: string) {
  mockPath = path;
  const en = path.startsWith("/wine") || path.startsWith("/guides");
  const columns = (locale: "sv" | "en") =>
    columnsFromCatalog(locale, null, {
      grapeLinks: megaLinks(locale === "sv" ? "/vin/druva" : "/wine/grape", 8),
      producerLinks: megaLinks(locale === "sv" ? "/vin/prod" : "/wine/prod", 8),
      grapeCount: 55,
      producerCount: 70,
    });
  const html = renderToStaticMarkup(
    createElement(Header, {
      popularCollections: producers(10),
      shopSubmenu: { sv: [], en: [] },
      shopMega: { sv: columns("sv"), en: columns("en") },
      menuDirectory: { producerCount: 70, grapeCount: 55, regionCount: 6, hasGrapeColorData: true },
      isDirtywineSite: false,
    }),
  );
  const header = html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? html;
  const hrefs = [...header.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]);
  return { hrefs, en };
}

describe("header link budget (prompt 2, Axel/Grok 2026-12-15)", () => {
  for (const path of ["/vin", "/wine", "/vin/rott-naturvin", "/vin/producent-1", "/guider/vad-ar-naturvin"]) {
    it(`${path}: at most ${MAX_LINKS} links and ${MAX_UNIQUE} unique targets in the server header`, () => {
      const { hrefs } = renderHeader(path);
      expect(hrefs.length).toBeGreaterThan(5);
      expect(hrefs.length).toBeLessThanOrEqual(MAX_LINKS);
      expect(new Set(hrefs).size).toBeLessThanOrEqual(MAX_UNIQUE);
    });
  }

  it("keeps popular producer and grape rows out of the server HTML", () => {
    const { hrefs } = renderHeader("/vin");
    expect(hrefs.some((h) => h.startsWith("/vin/prod/") || h.startsWith("/vin/druva/"))).toBe(false);
    expect(hrefs.some((h) => h.startsWith("/vin/producent-"))).toBe(false);
  });

  it("links to the producer index and never to dropped grape directories", () => {
    const sv = renderHeader("/vin").hrefs;
    const en = renderHeader("/wine").hrefs;
    expect(sv).toEqual(expect.arrayContaining(["/producenter"]));
    expect(en).toEqual(expect.arrayContaining(["/producers"]));
    expect(sv.some((h) => h === "/vin/druvor" || h.startsWith("/vin/druvor/"))).toBe(false);
    expect(en.some((h) => h === "/wine/grapes" || h.startsWith("/wine/grapes/"))).toBe(false);
  });
});

