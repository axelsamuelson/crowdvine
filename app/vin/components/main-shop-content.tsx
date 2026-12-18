import Link from "next/link";
import {
  grapeIndexPathForLocale,
  grapesDirectoryContentForLocale,
} from "@/lib/i18n/grapes-directory";
import { Suspense } from "react";

import ProductList from "@/app/vin/components/product-list";
import { B2cOnly } from "@/components/commerce/b2c-only";
import { CategoryFaqSection } from "@/components/shop/category-faq-section";
import { CategoryPillLinks } from "@/components/shop/category-pill-links";
import { ShopRegionLinks } from "@/components/shop/shop-region-links";
import { FpackSeoEffects } from "@/components/shop/fpack-seo-effects";
import { mapProductDataToShopProducts } from "@/lib/map-product-data-to-shop-product";
import { getIndexableRegionLinks } from "@/lib/shop/indexable-region-links";
import { getCachedShopProducts } from "@/lib/shop/cached-shop-products";
import { getShopRootStylePillLinks } from "@/lib/shop/style-category-links-server";
import { getShopRootNaturalWineContent } from "@/lib/shop/shop-root-natural-wine-content";
import {
  DEFAULT_B2C_SHOP_SORT,
  storeCatalog,
} from "@/lib/shopify/constants";
import { mapSortKeys } from "@/lib/shopify/utils";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { buildFaqPageJsonLd } from "@/lib/wine-category-faq";

async function ShopRootJsonLd({
  locale,
  isB2BSite,
}: {
  locale: "sv" | "en";
  isB2BSite: boolean;
}) {
  if (isB2BSite) return null;
  const content = getShopRootNaturalWineContent(locale, { isB2BSite });
  const config = getPublicSiteConfig();
  const { sortKey, reverse } = mapSortKeys(DEFAULT_B2C_SHOP_SORT, "product");
  let rawProducts: Awaited<ReturnType<typeof getCachedShopProducts>> = [];
  try {
    rawProducts = await getCachedShopProducts({
      sortKey,
      reverse,
      isB2BSite,
      displayCurrencyCode: "SEK",
      sekToDisplayRate: 1,
      locale,
    });
  } catch (error) {
    console.warn("ShopRootJsonLd: failed to fetch products:", error);
  }
  const mapped = mapProductDataToShopProducts(rawProducts);
  const shopPath = locale === "sv" ? "/vin" : "/wine";
  const productPrefix = locale === "sv" ? "/produkt" : "/product";
  const pageUrl = `${config.baseUrl}${shopPath}`;
  const homeUrl =
    locale === "sv" ? config.baseUrl : `${config.baseUrl}/en`;
  const homeName = locale === "sv" ? "Hem" : "Home";

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: content.h1,
    description: content.intro,
    url: pageUrl,
    numberOfItems: mapped.length,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: homeName,
        item: homeUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: content.h1,
        item: pageUrl,
      },
    ],
  };

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: content.h1,
    url: pageUrl,
    numberOfItems: mapped.length,
    itemListElement: mapped.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.title,
      url: `${config.baseUrl}${productPrefix}/${product.handle}`,
    })),
  };

  const faqJsonLd =
    content.faq.length > 0 ? buildFaqPageJsonLd(content.faq) : null;

  return (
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
  );
}

function ShopRootBelowFold({
  locale,
  isB2BSite,
}: {
  locale: "sv" | "en";
  isB2BSite: boolean;
}) {
  const content = getShopRootNaturalWineContent(locale, { isB2BSite });
  const exploreHref =
    locale === "sv" ? "/vin/rott-naturvin" : "/wine/red-natural-wine";
  const exploreLabel =
    locale === "sv" ? "Rött naturvin" : "Red natural wine";
  const guideHref =
    locale === "sv" ? "/guider/vad-ar-naturvin" : "/guides/what-is-natural-wine";
  const guideLabel =
    locale === "sv" ? "Vad är naturvin?" : "What is natural wine?";
  const deliveryGuideHref =
    locale === "sv"
      ? "/guider/hemleverans-av-naturvin"
      : "/guides/natural-wine-home-delivery";
  const deliveryGuideLabel =
    locale === "sv" ? "Så fungerar hemleverans" : "How home delivery works";
  const tastingHeading =
    locale === "sv" ? "Smakprofil" : "Tasting profile";
  const foodHeading = locale === "sv" ? "Matparning" : "Food pairing";
  const exploreHeading = locale === "sv" ? "Utforska mer" : "Explore more";

  return (
    <div className="p-sides pb-8">
      {content.longDescription ? (
        <div className="mt-16 pt-12">
          <h2 className="mb-6 text-sm font-medium uppercase tracking-widest text-stone-400">
            {content.contentHeading}
          </h2>
          <div className="prose prose-stone prose-sm max-w-2xl">
            {content.longDescription.split("\n\n").map((paragraph) => (
              <p key={paragraph.slice(0, 32)}>{paragraph}</p>
            ))}
          </div>
        </div>
      ) : null}

      {content.tastingProfile.length > 0 ? (
        <div className="mt-12">
          <h2 className="mb-6 text-sm font-medium uppercase tracking-widest text-stone-400">
            {tastingHeading}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {content.tastingProfile.map((item) => (
              <div
                key={item}
                className="rounded-xl border border-stone-100 bg-stone-50 p-4 text-sm leading-snug text-stone-700"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {content.foodPairing ? (
        <div className="mt-12">
          <h2 className="mb-4 text-sm font-medium uppercase tracking-widest text-stone-400">
            {foodHeading}
          </h2>
          <p className="max-w-xl text-sm text-stone-600">{content.foodPairing}</p>
        </div>
      ) : null}

      <div className="mt-12 pt-12">
        <div>
          <h3 className="mb-3 text-sm font-medium text-stone-900">
            {exploreHeading}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Link
              href={exploreHref}
              className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
            >
              {exploreLabel}
            </Link>
            {isB2BSite ? null : (
              <B2cOnly>
                <Link
                  href={guideHref}
                  className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
                >
                  {guideLabel}
                </Link>
                <Link
                  href={deliveryGuideHref}
                  className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
                >
                  {deliveryGuideLabel}
                </Link>
              </B2cOnly>
            )}
          </div>
        </div>
      </div>

      {content.faq.length > 0 ? (
        <CategoryFaqSection h1={content.h1} locale={locale} faq={content.faq} />
      ) : null}
    </div>
  );
}

export async function MainShopContent({
  searchParams,
  locale,
  isB2BSite,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
  locale: "sv" | "en";
  isB2BSite: boolean;
}) {
  const sp = await searchParams;
  const content = getShopRootNaturalWineContent(locale, { isB2BSite });
  const [regionLinks, styleLinks] = await Promise.all([
    getIndexableRegionLinks(locale, { isB2BSite }).catch((error) => {
      console.warn("Failed to resolve shop region links:", error);
      return [] as Awaited<ReturnType<typeof getIndexableRegionLinks>>;
    }),
    getShopRootStylePillLinks(locale, isB2BSite).catch((error) => {
      console.warn("Failed to resolve shop style links:", error);
      return [] as Awaited<ReturnType<typeof getShopRootStylePillLinks>>;
    }),
  ]);
  const styleHeading =
    locale === "sv" ? "Utforska per stil" : "Explore by style";

  return (
    <>
      <Suspense fallback={null}>
        <FpackSeoEffects />
      </Suspense>
      <Suspense fallback={null}>
        <ShopRootJsonLd locale={locale} isB2BSite={isB2BSite} />
      </Suspense>
      <div className="p-sides pt-8">
        <div className="max-w-2xl">
          <h1 className="mb-3 text-3xl font-medium tracking-[-0.02em] text-foreground">
            {content.h1}
          </h1>
          <p className="leading-relaxed text-foreground/75">{content.intro}</p>
        </div>
        <CategoryPillLinks
          heading={styleHeading}
          links={styleLinks}
          ariaLabel={styleHeading}
          testId="shop-style-chips"
          className="mt-4"
        />
        <ShopRegionLinks
          locale={locale}
          links={regionLinks}
          className={isB2BSite ? "mt-4 mb-6" : "mt-4"}
        />
        {isB2BSite ? null : (
          <nav
            className="mt-3 mb-6 w-full min-w-0"
            aria-label={grapesDirectoryContentForLocale(locale).linkLabel}
            data-testid="shop-grape-index-chip"
          >
            {/* Own row below region pills so /vin|/wine do not overflow at 1440 (Inès). */}
            <Link
              href={grapeIndexPathForLocale(locale)}
              prefetch={false}
              className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[#c6c6c6] bg-white px-4 text-sm font-medium tracking-[-0.01em] text-foreground no-underline transition-colors hover:bg-white md:min-h-9 md:px-3.5 md:text-[13px]"
            >
              {grapesDirectoryContentForLocale(locale).linkLabel}
            </Link>
          </nav>
        )}
      </div>
      <ProductList
        collection={storeCatalog.rootCategoryId}
        searchParams={sp}
        locale={locale}
        isB2BSite={isB2BSite}
      />
      <ShopRootBelowFold locale={locale} isB2BSite={isB2BSite} />
    </>
  );
}

export { shopSkeleton } from "./main-shop-content-skeleton";
