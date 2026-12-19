import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(resolve(root, rel), "utf8");
}

describe("Systembolaget store picker mobile UX (Inès iOS Safari fix)", () => {
  const bar = read("components/guides/systembolaget-store-stock-bar.tsx");
  const copy = read("lib/systembolaget/guide-store-stock-ui.ts");

  it("uses text-base (16px) on the search input to prevent iOS auto-zoom", () => {
    expect(bar).toMatch(
      /type="search"[\s\S]{0,400}?text-base text-foreground/,
    );
  });

  it("renders a full-screen opaque mobile sheet with locked top bar", () => {
    expect(bar).toMatch(/fixed inset-0 z-50 flex h-\[100dvh\] flex-col bg-background/);
    expect(bar).toMatch(/shrink-0 border-b border-border px-4 pb-3 pt-4/);
    expect(bar).toMatch(
      /min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-\[env\(safe-area-inset-bottom\)\]/,
    );
    expect(bar).toMatch(/document\.body\.style\.overflow = "hidden"/);
  });

  it("keeps a centered opaque modal on md+", () => {
    expect(bar).toMatch(
      /md:left-1\/2 md:top-1\/2[\s\S]*?md:max-w-\[460px\][\s\S]*?md:-translate-x-1\/2 md:-translate-y-1\/2/,
    );
    expect(bar).toMatch(/bg-foreground\/45/);
  });

  it("only auto-focuses search on fine-pointer desktop (>= 768)", () => {
    expect(bar).toMatch(/\(pointer: fine\)/);
    expect(bar).toMatch(/innerWidth >= 768/);
    expect(bar).toMatch(/shouldAutofocusSearch/);
  });

  it("hides the native WebKit clear control and shows a monochrome clear button", () => {
    expect(bar).toMatch(
      /\[&::-webkit-search-cancel-button\]:appearance-none/,
    );
    expect(bar).toMatch(/copy\.clearSearch/);
    expect(bar).toMatch(/text-muted-foreground hover:text-foreground/);
    expect(copy).toMatch(/clearSearch: "Rensa sökning"/);
    expect(copy).toMatch(/clearSearch: "Clear search"/);
  });

  it("avoids right-edge clipping on city rows via min-w-0 / shrink-0", () => {
    expect(bar).toMatch(/min-w-0 overflow-clip font-medium/);
    expect(bar).toMatch(
      /shrink-0 whitespace-nowrap text-xs text-muted-foreground/,
    );
  });
});
