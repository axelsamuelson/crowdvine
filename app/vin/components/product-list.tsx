import {
  getCollectionProducts,
  getProducts,
} from "@/lib/shopify";
import type {
  Product,
  ProductCollectionSortKey,
  ProductSortKey,
} from "@/lib/shopify/types";
import { ProductListShell } from "./product-list-shell";
import { mapSortKeys } from "@/lib/shopify/utils";
import {
  DEFAULT_B2B_SHOP_SORT,
  DEFAULT_B2C_SHOP_SORT,
} from "@/lib/shopify/constants";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  getCachedProductViewStatsByWineId,
  productViewStatsFromRecord,
  sortProductsByPopularity,
} from "@/lib/analytics/product-view-stats";
import {
  getCachedAllWineSourceSlugs,
  pickWineSourceSlugsForProducts,
} from "@/lib/external-prices/cached-source-slugs";
import { getCachedShopCollections } from "@/lib/shop/cached-layout-data";
import { getCachedShopProducts } from "@/lib/shop/cached-shop-products";
import { toShopProducerLinks } from "@/lib/shop/shop-producer-link";

function sortProductsByStock(products: Product[], inStockFirst: boolean): Product[] {
  return [...products].sort((a, b) => {
    const stockA = (a as any).b2bStock ?? null;
    const stockB = (b as any).b2bStock ?? null;
    const aInStock = stockA != null && stockA > 0;
    const bInStock = stockB != null && stockB > 0;
    if (aInStock === bInStock) return 0;
    return inStockFirst ? (aInStock ? -1 : 1) : (bInStock ? -1 : 1);
  });
}

interface ProductListProps {
  collection: string;
  searchParams?: { [key: string]: string | string[] | undefined };
  breadcrumbLabel?: string;
  producerProfileHref?: string;
  producerProfileLabel?: string;
  /** Path locale for ISR shells (avoids cookies()/headers()). */
  locale?: AppLocale;
  isB2BSite: boolean;
}

async function fetchProductsForList(params: {
  collection: string;
  producers: string[];
  isRootCollection: boolean;
  query?: string;
  sortKey: ProductSortKey | ProductCollectionSortKey;
  reverse: boolean;
  isB2BSite: boolean;
  displayCurrencyCode: string;
  sekToDisplayRate: number;
  canUseProductCache: boolean;
  locale: "sv" | "en";
}): Promise<Product[]> {
  const {
    collection,
    producers,
    isRootCollection,
    query,
    sortKey,
    reverse,
    isB2BSite,
    displayCurrencyCode,
    sekToDisplayRate,
    canUseProductCache,
    locale,
  } = params;

  const currencyParams = { displayCurrencyCode, sekToDisplayRate };

  if (producers.length > 0) {
    const allProducts: Product[] = [];
    for (const producerHandle of producers) {
      try {
        const producerProducts = await getCollectionProducts({
          collection: producerHandle,
          query,
          sortKey: sortKey as ProductCollectionSortKey,
          reverse,
          isB2BSite,
          locale,
          ...currencyParams,
        });
        allProducts.push(...producerProducts);
      } catch (error) {
        console.warn(
          `Error fetching products for producer ${producerHandle}:`,
          error,
        );
      }
    }
    return allProducts;
  }

  if (isRootCollection) {
    if (canUseProductCache && !isB2BSite) {
      const data = await getCachedShopProducts({
        sortKey: sortKey as ProductSortKey,
        reverse,
        isB2BSite,
        displayCurrencyCode,
        sekToDisplayRate,
        locale,
      });
      return data as Product[];
    }

    return getProducts({
      sortKey: sortKey as ProductSortKey,
      query,
      reverse,
      isB2BSite,
      locale,
      ...currencyParams,
    });
  }

  return getCollectionProducts({
    collection,
    query,
    sortKey: sortKey as ProductCollectionSortKey,
    reverse,
    isB2BSite,
    locale,
    ...currencyParams,
  });
}

export default async function ProductList({
  collection,
  searchParams,
  breadcrumbLabel,
  producerProfileHref,
  producerProfileLabel,
  locale = "sv",
  isB2BSite,
}: ProductListProps) {
  const resolvedSearchParams = searchParams ?? {};
  // Search (`?q=`) is applied client-side with ranking (see shop-product-search).
  // Keep the full catalog fetch so clearing search does not require a refetch.
  const query =
    typeof resolvedSearchParams.q === "string"
      ? resolvedSearchParams.q
      : undefined;
  let sort =
    typeof resolvedSearchParams.sort === "string"
      ? resolvedSearchParams.sort
      : undefined;

  const productCurrencyParams = {
    displayCurrencyCode: "SEK",
    sekToDisplayRate: 1,
  };

  if (!sort) {
    sort = isB2BSite ? DEFAULT_B2B_SHOP_SORT : DEFAULT_B2C_SHOP_SORT;
  }

  const producers =
    typeof resolvedSearchParams.producers === "string"
      ? resolvedSearchParams.producers.split(",").filter(Boolean)
      : [];

  const isRootCollection =
    collection === "joyco-root" ||
    collection === "all-wines" ||
    collection === "frontpage" ||
    !collection;

  const isStockSort = sort === "in-stock" || sort === "out-of-stock";
  const isPopularSort = sort === "most-popular";
  const effectiveSort = isStockSort || isPopularSort ? undefined : sort;
  const { sortKey, reverse } = isRootCollection
    ? mapSortKeys(effectiveSort, "product")
    : mapSortKeys(effectiveSort, "collection");

  const canUseProductCache =
    isRootCollection && producers.length === 0 && !isStockSort;

  let products: Product[] = [];
  let collections: Awaited<ReturnType<typeof getCachedShopCollections>> = [];
  let wineSourceSlugs: Record<string, string[]> = {};

  try {
    const [fetchedProducts, fetchedCollections, viewStatsRecord, allSourceSlugs] =
      await Promise.all([
        fetchProductsForList({
          collection,
          producers,
          isRootCollection,
          // Intentionally omit `query` — search filters/ranks on the client.
          sortKey,
          reverse,
          isB2BSite,
          ...productCurrencyParams,
          canUseProductCache,
          locale,
        }),
        getCachedShopCollections(),
        isPopularSort
          ? getCachedProductViewStatsByWineId().catch((error) => {
              // Do not fail the PLP when aggregates miss; unstable_cache keeps
              // the previous success when the loader throws.
              console.warn("[product-view-stats]", error);
              return null;
            })
          : Promise.resolve(null),
        getCachedAllWineSourceSlugs(),
      ]);

    products = fetchedProducts;
    collections = fetchedCollections;

    if (isStockSort) {
      products = sortProductsByStock(products, sort === "in-stock");
    }

    const lager = resolvedSearchParams.lager;
    const inStockOnly =
      isB2BSite &&
      (lager === "1" || (Array.isArray(lager) && lager.includes("1")));
    if (inStockOnly) {
      products = products.filter((product) => {
        const stock = product.b2bStock;
        return typeof stock === "number" && stock > 0;
      });
    }

    if (isPopularSort && viewStatsRecord) {
      products = sortProductsByPopularity(
        products,
        productViewStatsFromRecord(viewStatsRecord),
      );
    }

    const wineIds = products.map((p) => p.id).filter(Boolean);
    wineSourceSlugs = pickWineSourceSlugsForProducts(allSourceSlugs, wineIds);
  } catch (error) {
    console.error("Error fetching product list data:", error);
    products = [];
  }

  return (
    <ProductListShell
      products={products}
      locale={locale}
      collections={toShopProducerLinks(collections)}
      selectedProducers={producers}
      collectionHandle={collection}
      wineSourceSlugs={wineSourceSlugs}
      searchQuery={query ?? ""}
      breadcrumbLabel={breadcrumbLabel}
      producerProfileHref={producerProfileHref}
      producerProfileLabel={producerProfileLabel}
    />
  );
}
