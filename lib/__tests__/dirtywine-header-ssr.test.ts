import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { MobileMenuProvider } from "@/components/layout/header/mobile-menu-context";

vi.mock("next/navigation", () => ({
  usePathname: () => "/vin",
  useSelectedLayoutSegments: () => ["dw", "vin"],
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
  useRouter: () => ({
    push: () => undefined,
    replace: () => undefined,
    refresh: () => undefined,
  }),
}));

vi.mock("next/image", () => ({
  default: (props: { alt?: string }) =>
    createElement("img", { alt: props.alt ?? "" }),
}));

const menu = {
  total: 2,
  inStock: 1,
  colours: [{ label: "Rött", href: "/vin/rott-naturvin", count: 2 }],
  producers: [{ label: "Alpha", href: "/vin/alpha-cellar", count: 2 }],
};

function wrap(node: ReactNode) {
  return renderToStaticMarkup(createElement(MobileMenuProvider, null, node));
}

describe("Dirty Wine header SSR", () => {
  it("hides ConditionalHeader on /dw and renders the Dirty Wine header", async () => {
    const { ConditionalHeader } = await import(
      "@/components/layout/header/conditional-header"
    );
    const { DirtyWineHeader } = await import(
      "@/components/layout/header/dirtywine-header"
    );

    const conditional = wrap(
      createElement(ConditionalHeader, {
        popularCollections: [],
        shopMega: { sv: [], en: [] },
      }),
    );
    expect(conditional).toBe("");

    const html = wrap(
      createElement(DirtyWineHeader, { menu, locale: "sv" }),
    );
    expect(html).toContain('data-testid="dirtywine-header"');
    expect(html).toContain("Sortiment");
    expect(html).toContain("Alla viner (2)");
    expect(html).toContain("I lager (1)");
    expect(html).toContain("hello@dirtywine.se");
    expect(html).not.toContain("Guider");
    expect(html).not.toContain("Om oss");
    expect(html).not.toContain("shopping-context-trigger");
    expect(html).not.toContain("customer@pactwines.com");
    expect(html).not.toContain("instagram.com/pactwines");
  });

  it("keeps the PACT header markup", () => {
    const headerSrc = readFileSync(
      resolve(process.cwd(), "components/layout/header/index.tsx"),
      "utf8",
    );
    expect(headerSrc).toMatch(/t\("nav\.guides"\)/);
    expect(headerSrc).toMatch(/t\("common\.about"\)/);
    expect(headerSrc).toContain("HeaderShoppingContext");
    expect(headerSrc).toContain("border-b border-border/40");
    expect(headerSrc).not.toMatch(/isDirtywineSite/);
    expect(headerSrc).not.toContain("ShopNavSubmenu");
  });
});
