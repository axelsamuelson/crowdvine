import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { middleware } from "@/middleware";

function request(url: string, host: string) {
  return new NextRequest(url, { headers: { host } });
}

describe("dirtywine storefront rewrite", () => {
  it("rewrites dirtywine.se /vin to /_dw/vin", async () => {
    const res = await middleware(request("https://dirtywine.se/vin", "dirtywine.se"));
    expect(res.headers.get("x-middleware-rewrite")).toContain("/_dw/vin");
    expect(res.status).not.toBe(404);
  });

  it("leaves pactwines.com /vin on the public path", async () => {
    const res = await middleware(
      request("https://pactwines.com/vin", "pactwines.com"),
    );
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.status).not.toBe(404);
  });

  it("returns 404 for /_dw/vin on pactwines.com", async () => {
    const res = await middleware(
      request("https://pactwines.com/_dw/vin", "www.pactwines.com"),
    );
    expect(res.status).toBe(404);
  });
});
