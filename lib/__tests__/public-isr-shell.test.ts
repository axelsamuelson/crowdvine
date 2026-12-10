import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { resolvePactSiteKey } from "@/lib/middleware/request-headers";
import { fallbackShoppingContext } from "@/lib/shopping-context/defaults";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { PACT_CONFIG } from "@/lib/site-config";

const repoRoot = path.resolve(__dirname, "../..");

function source(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

describe("public ISR shell helpers", () => {
  it("getPublicSiteConfig stays host-neutral (PACT)", () => {
    expect(getPublicSiteConfig()).toEqual(PACT_CONFIG);
  });

  it("fallbackShoppingContext accepts Swedish locale for ISR seed", () => {
    const ctx = fallbackShoppingContext("sv");
    expect(ctx.locale).toBe("sv");
    expect(ctx.currencyCode).toBe("SEK");
  });

  it("keeps B2C shop, home, and PDP pages force-static", () => {
    for (const file of [
      "app/page.tsx",
      "app/en/page.tsx",
      "app/vin/page.tsx",
      "app/wine/page.tsx",
      "app/produkt/[handle]/page.tsx",
      "app/product/[handle]/page.tsx",
    ]) {
      expect(source(file), file).toContain('export const dynamic = "force-static"');
    }
  });

  it("does not hardcode a B2C host inside the shared shop list", () => {
    for (const file of [
      "app/vin/components/product-list.tsx",
      "app/vin/components/main-shop-content.tsx",
    ]) {
      const text = source(file);
      expect(text, file).not.toMatch(/isB2BSite:\s*false/);
      expect(text, file).not.toMatch(/isB2BSite=\{false\}/);
      expect(text, file).not.toMatch(/host\s*=\s*null/);
      expect(text, file).not.toMatch(/host:\s*null/);
    }
  });

  it("resolvePactSiteKey maps dirtywine host", () => {
    expect(resolvePactSiteKey("dirtywine.se", null)).toBe("dirtywine");
    expect(resolvePactSiteKey("www.pactwines.com", null)).toBe("pact");
    expect(
      resolvePactSiteKey("localhost:3000", new URLSearchParams("b2b=1")),
    ).toBe("dirtywine");
  });
});