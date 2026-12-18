import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));

vi.mock("@/lib/shopify", () => ({
  getCollection: vi.fn(),
}));

vi.mock("@/lib/wine-grape-categories", () => ({
  resolveGrapeCategoryBySlug: vi.fn(),
}));

import { getCollection } from "@/lib/shopify";
import { resolveGrapeCategoryBySlug } from "@/lib/wine-grape-categories";
import {
  notFoundUnlessShopSlug,
  resolveShopSlug,
  shopPathSlug,
} from "@/lib/shop/shop-slug-resolution";
import {
  categoryPageRobots,
  NOINDEX_FOLLOW_ROBOTS,
} from "@/lib/seo/noindex-robots";
import { GRAPE_INDEX_MIN_LIVE } from "@/lib/seo/grape-indexability";

const getCollectionMock = vi.mocked(getCollection);
const resolveCategoryMock = vi.mocked(resolveGrapeCategoryBySlug);

describe("shop slug resolution", () => {
  beforeEach(() => {
    getCollectionMock.mockReset();
    resolveCategoryMock.mockReset();
    getCollectionMock.mockResolvedValue(null);
    resolveCategoryMock.mockResolvedValue(undefined);
  });

  it("reads only a single /vin or /wine segment", () => {
    expect(shopPathSlug("/vin/pet-nat", "sv")).toBe("pet-nat");
    expect(shopPathSlug("/wine/pet-nat", "en")).toBe("pet-nat");
    expect(shopPathSlug("/vin", "sv")).toBeNull();
    expect(shopPathSlug("/vin/group/abc", "sv")).toBeNull();
    expect(shopPathSlug("/wine/hors-saison", "sv")).toBeNull();
  });

  it("keeps a valid colour/style category without calling notFound()", async () => {
    resolveCategoryMock.mockResolvedValueOnce({
      slug: "rott-naturvin",
      filter: { color: ["red"] },
    } as never);
    await expect(notFoundUnlessShopSlug("rott-naturvin", "sv")).resolves.toMatchObject({
      kind: "category",
      category: { slug: "rott-naturvin" },
    });
    expect(getCollectionMock).not.toHaveBeenCalled();
  });

  it("keeps a valid producer collection without calling notFound()", async () => {
    resolveCategoryMock.mockResolvedValueOnce(undefined);
    getCollectionMock.mockResolvedValueOnce({
      handle: "chateau-del-ranq",
      title: "Château del Ranq",
    } as never);
    await expect(
      notFoundUnlessShopSlug("chateau-del-ranq", "sv"),
    ).resolves.toMatchObject({ kind: "collection" });
  });

  it("keeps an indexable grape page (live count at threshold) as a category", async () => {
    resolveCategoryMock.mockResolvedValueOnce({
      slug: "carignan",
      filter: { filterGrape: "Carignan" },
    } as never);
    const resolved = await notFoundUnlessShopSlug("carignan", "sv");
    expect(resolved).toMatchObject({
      kind: "category",
      category: { slug: "carignan", filter: { filterGrape: "Carignan" } },
    });
    // Indexable grapes stay indexable (no noindex from the thin-grape flag).
    expect(
      categoryPageRobots("carignan", "sv", undefined, {
        grapeBelowIndexMinimum: false,
      }),
    ).toBeUndefined();
    expect(GRAPE_INDEX_MIN_LIVE).toBe(3);
  });

  it("keeps a thin grape page as 200/noindex — does not call notFound()", async () => {
    resolveCategoryMock.mockResolvedValueOnce({
      slug: "roussanne",
      filter: { filterGrape: "Roussanne" },
    } as never);
    await expect(notFoundUnlessShopSlug("roussanne", "en")).resolves.toMatchObject({
      kind: "category",
      category: { slug: "roussanne" },
    });
    expect(
      categoryPageRobots("roussanne", "en", undefined, {
        grapeBelowIndexMinimum: true,
      }),
    ).toEqual(NOINDEX_FOLLOW_ROBOTS);
  });

  it("treats an unmatched slug as missing and calls notFound()", async () => {
    await expect(resolveShopSlug("not-a-category", "sv")).resolves.toEqual({
      kind: "missing",
    });
    await expect(resolveShopSlug("not-a-category", "en")).resolves.toEqual({
      kind: "missing",
    });
    await expect(notFoundUnlessShopSlug("random-test-slug-123", "sv")).rejects.toThrow(
      "notFound",
    );
    await expect(notFoundUnlessShopSlug("random-test-slug-123", "en")).rejects.toThrow(
      "notFound",
    );
    // No grape directory — these slugs 404 like any unknown collection.
    await expect(notFoundUnlessShopSlug("druvor", "sv")).rejects.toThrow("notFound");
    await expect(notFoundUnlessShopSlug("grapes", "en")).rejects.toThrow("notFound");
  });

  it("avoids Suspense/loading soft-404 wrappers around shop page children", () => {
    // Next.js flushes 200 when a Suspense fallback (loading.tsx or explicit
    // Suspense around children) streams before notFound() runs.
    expect(existsSync(resolve(process.cwd(), "app/vin/loading.tsx"))).toBe(false);
    const clientSrc = readFileSync(
      resolve(process.cwd(), "components/shop/shop-layout-client.tsx"),
      "utf8",
    );
    expect(clientSrc).not.toMatch(/<Suspense[^>]*>\s*\{children\}/);
    expect(clientSrc).toContain("notFound()");
  });
});
