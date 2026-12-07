import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  dirtywinePublicPathToInternal,
  isDirtywineInternalIsrPath,
  isDirtywinePublicIsrPath,
} from "@/lib/dirtywine/public-isr-rewrite";

describe("dirtywine public ISR rewrite helpers", () => {
  it("maps /, /vin, /wine to internal /dw paths", () => {
    expect(dirtywinePublicPathToInternal("/")).toBe("/dw");
    expect(dirtywinePublicPathToInternal("/vin")).toBe("/dw/vin");
    expect(dirtywinePublicPathToInternal("/wine")).toBe("/dw/wine");
    expect(dirtywinePublicPathToInternal("/produkt/foo")).toBeNull();
    expect(dirtywinePublicPathToInternal("/vin/carignan-naturvin")).toBeNull();
  });

  it("recognises only the public ISR roots", () => {
    expect(isDirtywinePublicIsrPath("/")).toBe(true);
    expect(isDirtywinePublicIsrPath("/vin")).toBe(true);
    expect(isDirtywinePublicIsrPath("/wine")).toBe(true);
    expect(isDirtywinePublicIsrPath("/dw")).toBe(false);
    expect(isDirtywinePublicIsrPath("/vin/foo")).toBe(false);
  });

  it("flags the internal tree for direct-access blocking", () => {
    expect(isDirtywineInternalIsrPath("/dw")).toBe(true);
    expect(isDirtywineInternalIsrPath("/dw/vin")).toBe(true);
    expect(isDirtywineInternalIsrPath("/dw/wine")).toBe(true);
    expect(isDirtywineInternalIsrPath("/vin")).toBe(false);
    expect(isDirtywineInternalIsrPath("/")).toBe(false);
  });
});

describe("middleware dirtywine ISR rewrite wiring", () => {
  const src = readFileSync(resolve(process.cwd(), "middleware.ts"), "utf8");

  it("rewrites dirtywine public ISR paths via the helper", () => {
    expect(src).toMatch(/dirtywinePublicPathToInternal/);
    expect(src).toMatch(/NextResponse\.rewrite/);
    expect(src).toMatch(/isDirtywineInternalIsrPath/);
  });

  it("returns 404 for direct /dw access (no B2B leak on pact)", () => {
    expect(src).toMatch(
      /isDirtywineInternalIsrPath\(pathname\)[\s\S]*?status:\s*404/,
    );
  });

  it("only rewrites shop roots — not produkt/product or /vin/[collection]", () => {
    expect(dirtywinePublicPathToInternal("/produkt/extralucide")).toBeNull();
    expect(dirtywinePublicPathToInternal("/product/extralucide")).toBeNull();
    expect(
      dirtywinePublicPathToInternal("/vin/carignan-naturvin"),
    ).toBeNull();
    expect(src).toMatch(/dirtywinePublicPathToInternal\(pathname\)/);
  });
});
