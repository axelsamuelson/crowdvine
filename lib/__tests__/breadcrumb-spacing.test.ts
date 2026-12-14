import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(resolve(root, rel), "utf8");
}

const MD_GAP = String.raw`md:pt-\[calc\(var\(--top-spacing\)\+1\.5rem\)\]`;

describe("breadcrumb header gap (md+)", () => {
  it("PDP buy column adds 1.5rem under --top-spacing; gallery wrapper stays flush", () => {
    const layout = read("components/product/product-pdp-layout.tsx");
    const wrapper = read(
      "app/product/[handle]/components/desktop-gallery-wrapper.tsx",
    );

    expect(layout).toMatch(new RegExp(MD_GAP));
    expect(layout).not.toMatch(/md:pt-top-spacing/);
    // Mobile buy-column pad unchanged
    expect(layout).toMatch(/max-md:pt-5/);
    // Cream plate still meets the header (no extra gap on gallery)
    expect(wrapper).toMatch(/pt-\[var\(--top-spacing\)\]/);
    expect(wrapper).not.toMatch(
      /pt-\[calc\(var\(--top-spacing\)\+1\.5rem\)\]/,
    );
  });

  it("guide hub / article shell / producers directory use md+ gap only", () => {
    const hub = read("lib/guides/render-guide-hub.tsx");
    const shell = read("lib/guides/article-guide-shell.tsx");
    const producers = read("lib/i18n/producers-directory-page.tsx");
    const producerPage = read("lib/i18n/producer-public-page.tsx");
    const shopCrumb = read("app/vin/components/shop-breadcrumb.tsx");

    expect(hub).toMatch(new RegExp(`pt-top-spacing[\\s\\S]*${MD_GAP}`));
    expect(shell).toMatch(new RegExp(MD_GAP));
    expect(producers).toMatch(new RegExp(MD_GAP));
    // Single producer page + PLP breadcrumb must stay untouched
    expect(producerPage).not.toMatch(
      /pt-\[calc\(var\(--top-spacing\)\+1\.5rem\)\]/,
    );
    expect(shopCrumb).not.toMatch(/whitespace-nowrap/);
    expect(shopCrumb).not.toMatch(/truncate/);
  });

  it("PDP breadcrumbs omit wine title and stay one line at all breakpoints", () => {
    const pdp = read("components/product/product-breadcrumbs.tsx");
    const guides = read("lib/guides/guide-breadcrumbs.tsx");

    expect(pdp).toMatch(/flex-nowrap whitespace-nowrap/);
    expect(pdp).not.toMatch(/md:flex-nowrap md:whitespace-nowrap/);
    expect(pdp).toMatch(/shrink-0/);
    expect(pdp).toMatch(/min-w-0/);
    expect(pdp).toMatch(
      /min-w-0 overflow-clip text-ellipsis whitespace-nowrap/,
    );
    expect(pdp).not.toMatch(/\btruncate\b/);
    expect(pdp).not.toMatch(/overflow-hidden/);
    expect(pdp).not.toMatch(/BreadcrumbPage/);
    expect(pdp).not.toMatch(/title=\{title\}/);
    expect(pdp).toMatch(/mb-4/);
    expect(pdp).toMatch(/md:mb-8/);
    // Guides keep the previous md+ truncate pattern (unchanged by this PR).
    expect(guides).toMatch(/md:flex-nowrap md:whitespace-nowrap/);
    expect(guides).toMatch(/md:truncate/);
  });

  it("PDP BreadcrumbList JSON-LD still includes the wine as the last ListItem", () => {
    const pdpPage = read("lib/i18n/pdp-page.tsx");

    expect(pdpPage).toMatch(/"@type": "BreadcrumbList"/);
    expect(pdpPage).toMatch(/name: product\.title/);
    expect(pdpPage).toMatch(/position: 3/);
  });
});
