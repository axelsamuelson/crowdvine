import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/nav/dirtywine-menu", () => ({
  getDirtyWineMenu: vi.fn(async () => ({
    total: 2,
    inStock: 1,
    colours: [{ label: "Rött", href: "/vin/rott-naturvin", count: 2 }],
    producers: [],
  })),
}));

describe("GET /api/dw/menu", () => {
  it("is no-store on dirtywine.se and 404 on pactwines.com", async () => {
    const { GET } = await import("@/app/api/dw/menu/route");

    const pact = await GET(
      new Request("https://pactwines.com/api/dw/menu", {
        headers: { host: "pactwines.com" },
      }),
    );
    expect(pact.status).toBe(404);
    expect(pact.headers.get("cache-control")).toBe("no-store");

    const dirty = await GET(
      new Request("https://dirtywine.se/api/dw/menu", {
        headers: { host: "dirtywine.se" },
      }),
    );
    expect(dirty.status).toBe(200);
    expect(dirty.headers.get("cache-control")).toBe("no-store");
    await expect(dirty.json()).resolves.toMatchObject({ total: 2, inStock: 1 });
  });
});
