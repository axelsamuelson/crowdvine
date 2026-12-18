import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";

import ProductList from "../components/product-list";
import { ProductListShell } from "../components/product-list-shell";
import {
  catalogHasProducts,
  catalogLiveCount,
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
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import { shopCategoryCanonicalUrl } from "@/lib/wine-category-canonical";
import {
  isColorFarmingComboCategory,
  isWineRegionShopCategory,
  localizeGeneratedCategoryCopy,
} from "@/lib/wine-shop-filter-categories";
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
  WINE_CATEGORIES_SV,
  wineCategoryCatalogFilters,
} from "@/lib/wine-categories";
import {
  WINE_COMBO_INDEX_MIN_LIVE,
  wineRegionLabel,
} from "@/lib/wine-regions";
import { getMoreStylesPillLinks } from "@/lib/shop/style-category-links-server";
import { ProducerBoxesPage } from "@/components/producer-boxes/producer-boxes-page";
import { buildProducerBoxesMetadata } from "@/lib/producer-boxes/metadata";
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return WINE_CATEGORIES_SV.map((c) => ({ collection: c.slug }));
}

export async function buildVinCollectionMetadata(
  props: {
    params: Promise<{ collection: string }>;
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
  },
  isB2BSite: boolean,
): Promise<Metadata> {
  const [{ collection: slug }, searchParams] = await Promise.all([
    props.params,
    props.searchParams ?? Promise.resolve({}),
  ]);

  const resolved = await notFoundUnlessShopSlug(slug, "sv");

  if (resolved.kind === "producer-boxes") {
    return buildProducerBoxesMetadata("sv");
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
    const catalogFilters = {
      ...wineCategoryCatalogFilters(category.filter),
      isB2BSite,
    };
    const comboLiveCount = isColorFarmingComboCategory(category)
      ? await catalogLiveCount(catalogFilters, WINE_COMBO_INDEX_MIN_LIVE)
      : null;
    const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
    const hasProducts =
      comboLiveCount == null
        ? await catalogHasProducts(catalogFilters)
        : comboLiveCount > 0;
    const pageUrl = `${origin}/vin/${slug}`;
    const canonicalUrl = shopCategoryCanonicalUrl(slug, "sv", origin);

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
      robots: categoryPageRobots(slug, "sv", searchParams, {
        emptyListing: !hasProducts,
        thinDynamicGrape: isThinDynamicGrapeCategory(category),
        regionBelowIndexMinimum,
        grapeBelowIndexMinimum,
        comboBelowIndexMinimum:
          comboLiveCount != null &&
          comboLiveCount < WINE_COMBO_INDEX_MIN_LIVE,
      }),
      alternates: isB2BSite || grapeBelowIndexMinimum
        ? { canonical: canonicalUrl }
        : {
            canonical: canonicalUrl,
            languages: {
              "sv-SE": pageUrl,
              en: `${PACT_PUBLIC_ORIGIN}/wine/${category.hreflang ?? ""}`,
              "x-default": `${PACT_PUBLIC_ORIGIN}/wine/${category.hreflang ?? ""}`,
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
        locale: "sv_SE",
        images: defaultOpenGraphImages({
          siteName: config.siteName,
          locale: "sv",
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

  const shopUrl = `${origin}${producerShopPagePath(collection.title, "sv")}`;
  const producer = asProducerCollectionData(collection);
  const shopTitle = producerShopPageTitle(
    collection.title,
    "sv",
    collection.displayName,
    isB2BSite ? config.siteName : "PACT",
  );
  const shopDescription = producerShopMetaDescription("sv", {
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
            "sv-SE": shopUrl,
            en: `${PACT_PUBLIC_ORIGIN}${producerShopPagePath(collection.title, "en")}`,
            "x-default": `${PACT_PUBLIC_ORIGIN}${producerShopPagePath(collection.title, "en")}`,
          },
        },
    openGraph: {
      siteName: config.siteName,
      title: shopTitle,
      description: shopDescription,
      url: shopUrl,
      type: "website",
      locale: "sv_SE",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "sv",
      }),
    },
    twitter: pageTwitterCard(shopTitle, shopDescription),
  };
}

export async function generateMetadata(props: {
  params: Promise<{ collection: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  return buildVinCollectionMetadata(props, false);
}

export async function renderVinCollectionPage(
  props: {
    params: Promise<{ collection: string }>;
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
  },
  isB2BSite: boolean,
) {
  const { collection: slug } = await props.params;
  const searchParams = await props.searchParams;

  const resolved = await notFoundUnlessShopSlug(slug, "sv");

  if (resolved.kind === "producer-boxes") {
    return <ProducerBoxesPage locale="sv" />;
  }

  if (resolved.kind === "category") {
    const category = resolved.category;
    const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
    const [config, rawProducts] = await Promise.all([
      Promise.resolve(isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig()),
      fetchProductsData({
        ...wineCategoryCatalogFilters(category.filter),
        isB2BSite,
        locale: "sv",
      }),
    ]);

    const mappedProducts = mapProductDataToShopProducts(rawProducts);

    const wineIds = rawProducts.map((p) => p.id).filter(Boolean);
    const allSourceSlugs = await getCachedAllWineSourceSlugs();
    const wineSourceSlugs = pickWineSourceSlugsForProducts(
      allSourceSlugs,
      wineIds,
    );

    const canonical = shopCategoryCanonicalUrl(slug, "sv", origin);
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

    const itemListJsonLd = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: category.h1,
      url: canonical,
      numberOfItems: mappedProducts.length,
      itemListElement: mappedProducts.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: product.title,
        url: `${origin}/produkt/${product.handle}`,
      })),
    };

    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: SHOP_ROOT_LABEL.sv,
          item: `${config.baseUrl}/vin`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: category.h1,
          item: `${origin}/vin/${slug}`,
        },
      ],
    };

    const colorHub = isColorNaturvinHub(category);
    const regionExploreLinks = colorHub
      ? await getColorHubRegionExploreLinks("sv")
      : undefined;
    const [moreStylesLinks, exploreLinks] = await Promise.all([
      colorHub ? getMoreStylesPillLinks("sv", isB2BSite) : Promise.resolve([]),
      Promise.resolve(
        getCategoryExploreLinks(
          category,
          regionExploreLinks ? { regionLinks: regionExploreLinks } : undefined,
        ),
      ),
    ]);
    const showLanguedocGuideLink =
      colorHub || category.slug === "naturvin-languedoc";
    const regionLabel = category.filter.wineRegion
      ? wineRegionLabel(category.filter.wineRegion, "sv")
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
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(itemListJsonLd),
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
            {category.descriptionLink ? (
              <CategoryPillLinks
                heading="Utforska"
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
                heading="Fler stilar"
                links={moreStylesLinks}
                testId="category-more-styles-pills"
                className="mt-4"
              />
            ) : null}
          </div>

          <ProductListShell
            products={mappedProducts}
            locale="sv"
            collections={[]}
            wineSourceSlugs={wineSourceSlugs}
            breadcrumbLabel={category.h1}
          />

          {isWineRegionShopCategory(category) && regionLabel ? (
            <RegionProducerLinks
              products={mappedProducts}
              locale="sv"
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
                Smakprofil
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
                Passar till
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
                    Utforska mer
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
                    {showLanguedocGuideLink && !isB2BSite ? (
                      <Link
                        href="/guider/naturvin-languedoc"
                        className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
                      >
                        Läs mer om naturvin från Languedoc
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {!isB2BSite && category.faq?.length ? (
            <CategoryFaqSection
              h1={category.h1}
              locale="sv"
              faq={category.faq}
            />
          ) : null}
        </div>
      </>
    );
  }

  const collection = resolved.collection;

  if (collection.handle !== slug) {
    permanentRedirect(`/vin/${collection.handle}`);
  }

  const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
  const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
  const shopHeading = producerShopPageHeading(
    collection.title,
    "sv",
    collection.displayName,
  );
  const shopUrl = `${origin}${producerShopPagePath(collection.title, "sv")}`;
  const producerCollection = asProducerCollectionData(collection);

  // Shop → producer shop PLP only. Profile lives in the editorial block, not crumbs.
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: SHOP_ROOT_LABEL.sv,
        item: `${config.baseUrl}/vin`,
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
        <h1 className="mb-3 text-3xl font-medium tracking-[-0.02em] text-stone-900">{shopHeading}</h1>
      </div>
      <ProductList
        collection={slug}
        searchParams={searchParams}
        breadcrumbLabel={shopHeading}
        isB2BSite={isB2BSite}
      />
      <ProducerShopEditorialBlock
        collection={producerCollection}
        locale="sv"
      />
    </>
  );
}

export default function VinCollectionPage(props: {
  params: Promise<{ collection: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderVinCollectionPage(props, false);
}
