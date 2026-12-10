import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { toPublicPathname } from "@/components/routing/public-pathname-bridge";

const require = createRequire(import.meta.url);
const PATHNAME_CONTEXT_MODULE =
  "next/dist/shared/lib/hooks-client-context.shared-runtime";

describe("PublicPathnameBridge", () => {
  it("still resolves Next's PathnameContext module", () => {
    expect(() => require.resolve(PATHNAME_CONTEXT_MODULE)).not.toThrow();

    const src = readFileSync(
      path.resolve(
        __dirname,
        "../../components/routing/public-pathname-bridge.tsx",
      ),
      "utf8",
    );
    expect(src).toContain(PATHNAME_CONTEXT_MODULE);
  });

  it("maps /dw and /_dw storefront paths back to the public URL", () => {
    expect(toPublicPathname("/dw")).toBe("/");
    expect(toPublicPathname("/_dw")).toBe("/");
    expect(toPublicPathname("/dw/vin")).toBe("/vin");
    expect(toPublicPathname("/_dw/vin")).toBe("/vin");
    expect(toPublicPathname("/dw/produkt/foo")).toBe("/produkt/foo");
    expect(toPublicPathname("/vin")).toBe("/vin");
  });
});
