import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";

import ProductList from "@/app/vin/components/product-list";
import { ProductListShell } from "@/app/vin/components/product-list-shell";
import {
  catalogHasProducts,
  fetchProductsData,
} from "@/lib/crowdvine/products-data";
import {
  getCachedAllWineSourceSlugs,
  pickWineSourceSlugsForProducts,
} from "@/lib/external-prices/cached-source-slugs";
import { mapProductDataToShopProducts } from "@/lib/map-product-data-to-shop-product";
import { PACT_PUBLIC_ORIGIN } from "@/lib/i18n/localized-routes";
import { SHOP_ROOT_LABEL } from "@/lib/nav/shop-root-label";
import {
  producerShopPageHeading,
  producerShopPagePath,
} from "@/lib/i18n/producer-shop-page";
import { asProducerCollectionData } from "@/lib/crowdvine/collections-data";
import { ProducerShopEditorialBlock } from "@/components/producer/producer-shop-editorial";
import {
  producerShopMetaDescription,
  producerShopPageTitle,
} from "@/lib/seo/producer-shop-metadata";
import { getCollectionProducts } from "@/lib/shopify";
import { notFoundUnlessShopSlug } from "@/lib/shop/shop-slug-resolution";
import { getShoppingContextFromRequest } from "@/lib/shopping-context/server";
import { fallbackShoppingContext } from "@/lib/shopping-context/defaults";
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import { shopCategoryCanonicalUrl } from "@/lib/wine-category-canonical";
import { localizeGeneratedCategoryCopy } from "@/lib/wine-shop-filter-categories";
import {
  categoryPageRobots,
  emptyListingRobots,
  isThinDynamicGrapeCategory,
} from "@/lib/seo/noindex-robots";
import { shopSearchParamsRobots } from "@/lib/seo/shop-search-robots";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import {
  getCategoryExploreLinks,
  getCategoryLongDescriptionHeading,
  getColorHubRegionExploreLinks,
  isColorNaturvinHub,
} from "@/lib/wine-category-explore-links";
import { buildFaqPageJsonLd } from "@/lib/wine-category-faq";
import { CategoryFaqSection } from "@/components/shop/category-faq-section";
import { CategoryPillLinks } from "@/components/shop/category-pill-links";
import { renderArticleRichText } from "@/lib/guides/article-guide-shell";
import { RegionProducerLinks } from "@/components/shop/region-producer-links";
import { isWineRegionBelowIndexMinimum } from "@/lib/wine-region-live-counts";
import { isGrapeBelowIndexMinimum } from "@/lib/seo/grape-indexability";
import { isGrapeOnlyCategory } from "@/lib/wine-grape-categories";
import {
  WINE_CATEGORIES_EN,
  wineCategoryCatalogFilters,
} from "@/lib/wine-categories";
import { isWineRegionShopCategory } from "@/lib/wine-shop-filter-categories";
import { wineRegionLabel } from "@/lib/wine-regions";
import { getMoreStylesPillLinks } from "@/lib/shop/style-category-links-server";
import { ProducerBoxesPage } from "@/components/producer-boxes/producer-boxes-page";
import { buildProducerBoxesMetadata } from "@/lib/producer-boxes/metadata";
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return WINE_CATEGORIES_EN.map((c) => ({ category: c.slug }));
}

export async function buildWineCategoryMetadata(
  props: {
    params: Promise<{ category: string }>;
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
  },
  isB2BSite: boolean,
): Promise<Metadata> {
  const [{ category: slug }, searchParams] = await Promise.all([
    props.params,
    props.searchParams ?? Promise.resolve({}),
  ]);

  const resolved = await notFoundUnlessShopSlug(slug, "en");

  if (resolved.kind === "producer-boxes") {
    return buildProducerBoxesMetadata("en");
  }

  if (resolved.kind === "category") {
    const category = resolved.category;
    const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
    const regionBelowIndexMinimum =
      isWineRegionShopCategory(category) && category.filter.wineRegion
        ? await isWineRegionBelowIndexMinimum(category.filter.wineRegion)
        : false;
    const grapeBelowIndexMinimum =
      !isB2BSite && isGrapeOnlyCategory(category) && category.filter.filterGrape
        ? await isGrapeBelowIndexMinimum(category.filter.filterGrape)
        : false;
    const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
    const hasProducts = await catalogHasProducts({
      ...wineCategoryCatalogFilters(category.filter),
      isB2BSite,
    });
    const pageUrl = `${origin}/wine/${slug}`;
    const canonicalUrl = shopCategoryCanonicalUrl(slug, "en", origin);

    const title = categoryPageTitle(category.title, config.siteName);
    const socialTitle = isB2BSite
      ? category.title.replace(/\s*\|\s*PACT Wines\s*$/i, ` | ${config.siteName}`)
      : category.title;
    const { metaDescription: generatedDescription } = localizeGeneratedCategoryCopy(
      category,
      config.siteName,
      config.baseUrl === DIRTY_WINE_CONFIG.baseUrl,
    );

    return {
      title,
      description: isB2BSite
        ? DIRTY_WINE_CONFIG.defaultDescription
        : generatedDescription,
      robots: categoryPageRobots(slug, "en", searchParams, {
        emptyListing: !hasProducts,
        thinDynamicGrape: isThinDynamicGrapeCategory(category),
        regionBelowIndexMinimum,
        grapeBelowIndexMinimum,
      }),
      alternates: isB2BSite || grapeBelowIndexMinimum
        ? { canonical: canonicalUrl }
        : {
            canonical: canonicalUrl,
            languages: {
              en: pageUrl,
              "sv-SE": `${PACT_PUBLIC_ORIGIN}/vin/${category.hreflang ?? ""}`,
              "x-default": pageUrl,
            },
          },
      openGraph: {
        siteName: config.siteName,
        title: socialTitle,
        description: isB2BSite
          ? DIRTY_WINE_CONFIG.defaultDescription
          : generatedDescription,
        url: canonicalUrl,
        type: "website",
        locale: "en_US",
        images: defaultOpenGraphImages({
          siteName: config.siteName,
          locale: "en",
        }),
      },
      twitter: pageTwitterCard(
        socialTitle,
        isB2BSite ? DIRTY_WINE_CONFIG.defaultDescription : generatedDescription,
      ),
    };
  }

  const collection = resolved.collection;
  const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
  const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
  const shopUrl = `${origin}${producerShopPagePath(collection.title, "en")}`;
  const producer = asProducerCollectionData(collection);
  const shopTitle = producerShopPageTitle(
    collection.title,
    "en",
    collection.displayName,
    isB2BSite ? config.siteName : "PACT",
  );
  const shopDescription = producerShopMetaDescription("en", {
    producerName: collection.title,
    displayName: collection.displayName,
    region: producer.region,
  });
  const collectionProducts = await getCollectionProducts({
    collection: slug,
    limit: 1,
    isB2BSite,
  });
  const emptyListing = collectionProducts.length === 0;

  return {
    title: { absolute: shopTitle },
    description: shopDescription,
    robots: emptyListing
      ? emptyListingRobots(searchParams)
      : shopSearchParamsRobots(searchParams),
    alternates: isB2BSite
      ? { canonical: shopUrl }
      : {
          canonical: shopUrl,
          languages: {
            "sv-SE": `${PACT_PUBLIC_ORIGIN}${producerShopPagePath(collection.title, "sv")}`,
            en: shopUrl,
            "x-default": shopUrl,
          },
        },
    openGraph: {
      siteName: config.siteName,
      title: shopTitle,
      description: shopDescription,
      url: shopUrl,
      type: "website",
      locale: "en_US",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "en",
      }),
    },
    twitter: pageTwitterCard(shopTitle, shopDescription),
  };
}

interface PageProps {
  params: Promise<{ category: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  return buildWineCategoryMetadata(props, false);
}

export async function renderWineCategoryPage(
  props: PageProps,
  isB2BSite: boolean,
) {
  const { category: slug } = await props.params;
  const searchParams = await props.searchParams;

  const resolved = await notFoundUnlessShopSlug(slug, "en");

  if (resolved.kind === "producer-boxes") {
    return <ProducerBoxesPage locale="en" />;
  }

  if (resolved.kind !== "category") {
    const collection = resolved.collection;

    if (collection.handle !== slug) {
      permanentRedirect(`/wine/${collection.handle}`);
    }

    const shopHeading = producerShopPageHeading(
      collection.title,
      "en",
      collection.displayName,
    );
    const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
    const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
    const shopUrl = `${origin}${producerShopPagePath(collection.title, "en")}`;
    const producerCollection = asProducerCollectionData(collection);

    // Shop → producer shop PLP only. Profile lives in the editorial block, not crumbs.
    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: SHOP_ROOT_LABEL.en,
          item: `${config.baseUrl}/wine`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: shopHeading,
          item: shopUrl,
        },
      ],
    };

    return (
      <>
        {isB2BSite ? null : (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(breadcrumbJsonLd),
            }}
          />
        )}
        <div className="p-sides pt-8">
          <h1 className="mb-3 text-3xl font-medium tracking-[-0.02em] text-stone-900">
            {shopHeading}
          </h1>
        </div>
        <ProductList
          collection={slug}
          searchParams={searchParams}
          breadcrumbLabel={shopHeading}
          isB2BSite={isB2BSite}
        />
        <ProducerShopEditorialBlock
          collection={producerCollection}
          locale="en"
        />
      </>
    );
  }

  const category = resolved.category;

  const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
  const shoppingContext = await getShoppingContextFromRequest({ skipUser: true }).catch(() =>
    fallbackShoppingContext(),
  );

  const rawProducts = await fetchProductsData({
    ...wineCategoryCatalogFilters(category.filter),
    isB2BSite,
    displayCurrencyCode: shoppingContext.currencyCode,
    sekToDisplayRate: shoppingContext.sekToDisplayRate,
    locale: "en",
  });

  const mappedProducts = mapProductDataToShopProducts(rawProducts);

  const wineIds = rawProducts.map((p) => p.id).filter(Boolean);
  const allSourceSlugs = await getCachedAllWineSourceSlugs();
  const wineSourceSlugs = pickWineSourceSlugsForProducts(allSourceSlugs, wineIds);

  const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
  const canonical = shopCategoryCanonicalUrl(slug, "en", origin);
  const { description, metaDescription } = localizeGeneratedCategoryCopy(
    category,
    config.siteName,
    config.baseUrl === DIRTY_WINE_CONFIG.baseUrl,
  );

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: category.h1,
    description: metaDescription,
    url: canonical,
    numberOfItems: rawProducts.length,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: SHOP_ROOT_LABEL.en,
        item: `${config.baseUrl}/wine`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: category.h1,
        item: `${origin}/wine/${slug}`,
      },
    ],
  };

    const colorHub = isColorNaturvinHub(category);
    const regionExploreLinks = colorHub
      ? await getColorHubRegionExploreLinks("en")
      : undefined;
    const [moreStylesLinks, exploreLinks] = await Promise.all([
      colorHub ? getMoreStylesPillLinks("en", isB2BSite) : Promise.resolve([]),
      Promise.resolve(
        getCategoryExploreLinks(
          category,
          regionExploreLinks ? { regionLinks: regionExploreLinks } : undefined,
        ),
      ),
    ]);
    const showLanguedocGuideLink =
      colorHub || category.slug === "languedoc-natural-wine";
  const regionLabel = category.filter.wineRegion
    ? wineRegionLabel(category.filter.wineRegion, "en")
    : null;
  const faqJsonLd =
    category.faq && category.faq.length > 0
      ? buildFaqPageJsonLd(category.faq)
      : null;

  return (
    <>
      {isB2BSite ? null : (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(collectionJsonLd),
            }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(breadcrumbJsonLd),
            }}
          />
          {faqJsonLd ? (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(faqJsonLd),
              }}
            />
          ) : null}
        </>
      )}
      <div className="p-sides py-8">
        <div className="mb-8 max-w-2xl">
          <h1 className="mb-3 text-3xl font-medium tracking-[-0.02em] text-stone-900">
            {category.h1}
          </h1>
          {description.trim() && !isB2BSite ? (
            <p className="leading-relaxed text-stone-600">
              {description.includes("](")
                ? renderArticleRichText(description, "category-description")
                : description}
            </p>
          ) : null}
          {!isB2BSite && category.descriptionLink ? (
            <CategoryPillLinks
              heading="Explore"
              links={[
                {
                  href: category.descriptionLink.href,
                  label: category.descriptionLink.label,
                  slug: "description-link",
                },
              ]}
              testId="category-description-pills"
              className="mt-4"
            />
          ) : null}
          {moreStylesLinks.length > 0 ? (
            <CategoryPillLinks
              heading="More styles"
              links={moreStylesLinks}
              testId="category-more-styles-pills"
              className="mt-4"
            />
          ) : null}
        </div>

        <ProductListShell
          products={mappedProducts}
          locale="en"
          collections={[]}
          wineSourceSlugs={wineSourceSlugs}
          breadcrumbLabel={category.h1}
        />

        {isWineRegionShopCategory(category) && regionLabel ? (
          <RegionProducerLinks
            products={mappedProducts}
            locale="en"
            regionLabel={regionLabel}
          />
        ) : null}

          {!isB2BSite && category.longDescription ? (
          <div className="mt-16 pt-12">
            <h2 className="mb-6 text-sm font-medium uppercase tracking-widest text-stone-400">
              {getCategoryLongDescriptionHeading(category)}
            </h2>
            <div className="prose prose-stone prose-sm max-w-2xl">
              {category.longDescription.split("\n\n").map((paragraph) => (
                <p key={paragraph.slice(0, 32)}>{paragraph}</p>
              ))}
            </div>
          </div>
        ) : null}

        {!isB2BSite && category.tastingProfile?.length ? (
          <div className="mt-12">
            <h2 className="mb-6 text-sm font-medium uppercase tracking-widest text-stone-400">
              Tasting profile
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {category.tastingProfile.map((item, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-stone-100 bg-stone-50 p-4 text-sm leading-snug text-stone-700"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {!isB2BSite && category.foodPairing ? (
          <div className="mt-12">
            <h2 className="mb-4 text-sm font-medium uppercase tracking-widest text-stone-400">
              Food pairing
            </h2>
            <p className="max-w-xl text-sm text-stone-600">
              {category.foodPairing}
            </p>
          </div>
        ) : null}

        {!isB2BSite &&
        (category.aboutText ||
          exploreLinks.length > 0 ||
          showLanguedocGuideLink) && (
          <div className="mt-12 pt-12">
            {category.aboutText ? (
              <p className="mb-8 max-w-xl text-sm text-stone-600">
                {category.aboutText}
              </p>
            ) : null}
            {exploreLinks.length > 0 || showLanguedocGuideLink ? (
              <div>
                <h3 className="mb-3 text-sm font-medium text-stone-900">
                  Explore more
                </h3>
                <div className="flex flex-wrap gap-2">
                  {exploreLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
                    >
                      {link.label}
                    </Link>
                  ))}
                  {showLanguedocGuideLink ? (
                    <Link
                      href="/guides/languedoc-natural-wine"
                      className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
                    >
                      About natural wine from Languedoc
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {!isB2BSite && category.faq?.length ? (
          <CategoryFaqSection h1={category.h1} locale="en" faq={category.faq} />
        ) : null}
      </div>
    </>
  );
}

export default function WineCategoryPage(props: PageProps) {
  return renderWineCategoryPage(props, false);
}
