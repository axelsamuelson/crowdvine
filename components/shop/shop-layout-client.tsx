"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { CompleteOrderRailDynamic } from "@/components/layout/header/complete-order-rail-dynamic";
import { DesktopFilters } from "@/app/vin/components/shop-filters";
import { MobileFilters } from "@/app/vin/components/mobile-filters";
import type { ShopProducerLink } from "@/lib/shop/shop-producer-link";
import type { PriceSourceForFilter } from "@/app/vin/components/competitor-filter";
import { ProductsProvider } from "@/components/shop/products-provider";
import { isGrapeIndexPath } from "@/lib/i18n/grapes-directory";
import { isProducerBoxesPath } from "@/lib/producer-boxes/config";
import { isShopFullBleedPath } from "@/lib/stockholm-delivery-landing/config";

export function ShopLayoutClient({
  children,
  collections,
  priceSources,
  initialFilterCount = 0,
  initialResultsCount = null,
  ssrPathname,
  navigableShopPaths,
  linkableRegionSlugs,
}: {
  children: ReactNode;
  collections: ShopProducerLink[];
  priceSources: PriceSourceForFilter[];
  initialFilterCount?: number;
  /**
   * SSR product count for mobile bar. Pass null when the layout is ISR and
   * cannot read the request pathname — MobileFilters then waits for the
   * product list bridge instead of hydrating 0 → N.
   */
  initialResultsCount?: number | null;
  /** Pathname from the request. The CTA uses it until the client has mounted. */
  ssrPathname: string;
  /** Category paths with products for this site (sitemap emptiness rule). */
  navigableShopPaths?: string[];
  linkableRegionSlugs?: string[];
}) {
  const pathname = usePathname() || ssrPathname;
  // Do not wrap `{children}` in Suspense. A Suspense boundary (or
  // `app/vin/loading.tsx`) flushes HTTP 200 before `notFound()` in
  // `/vin/[collection]` and `/wine/[category]`, which turns unknown slugs
  // into soft 404s (not-found UI with status 200). Filters may still suspend.
  if (isShopFullBleedPath(pathname)) {
    return (
      <ProductsProvider initialServerResultsCount={initialResultsCount}>
        {children}
      </ProductsProvider>
    );
  }

  // Producer-box landing and grape index: no filter column / mobile Filter
  // row — full content width (boxes: Inès 2026-12-14; grapes: Inès 2026-12-18).
  if (isProducerBoxesPath(pathname) || isGrapeIndexPath(pathname)) {
    return (
      <ProductsProvider initialServerResultsCount={initialResultsCount}>
        <div className="flex flex-col">
          <div className="md:hidden sticky top-top-spacing z-40 bg-transparent order-first">
            <div className="px-sides pt-1">
              <CompleteOrderRailDynamic showMobile />
            </div>
          </div>
          <div className="flex flex-col max-md:pb-24">{children}</div>
        </div>
      </ProductsProvider>
    );
  }

  return (
    <ProductsProvider initialServerResultsCount={initialResultsCount}>
      <div className="flex flex-col md:grid grid-cols-12 md:gap-4">
        <Suspense fallback={null}>
          <DesktopFilters
            collections={collections}
            priceSources={priceSources}
            className="col-span-3 max-md:hidden"
            ssrPathname={ssrPathname}
            navigableShopPaths={navigableShopPaths}
            linkableRegionSlugs={linkableRegionSlugs}
          />
        </Suspense>
        <div className="col-span-9 flex flex-col max-md:pb-24">{children}</div>
        <div className="md:hidden sticky top-top-spacing z-40 bg-transparent order-first md:order-none col-span-12">
          <div className="px-sides pt-1">
            <CompleteOrderRailDynamic showMobile />
          </div>
          <Suspense fallback={null}>
            <MobileFilters
              collections={collections}
              priceSources={priceSources}
              initialFilterCount={initialFilterCount}
              resultsCount={initialResultsCount}
              ssrPathname={ssrPathname}
              navigableShopPaths={navigableShopPaths}
              linkableRegionSlugs={linkableRegionSlugs}
            />
          </Suspense>
        </div>
      </div>
    </ProductsProvider>
  );
}
