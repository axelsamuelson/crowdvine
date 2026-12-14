import type { Metadata } from "next";

import { GuideHubBrowse } from "@/components/guides/guide-hub-browse";
import {
  GuideShopLinksBlock,
  loadGuideShopLinks,
} from "@/components/guides/guide-shop-links-block";
import { Footer } from "@/components/layout/footer";
import {
  GuideBreadcrumbs,
  buildGuideBreadcrumbJsonLd,
} from "@/lib/guides/guide-breadcrumbs";
import { guideHomeAbsoluteUrl } from "@/lib/guides/guide-article-crumbs";
import { guideCopy } from "@/lib/guides/guide-copy";
import { withIndexableShopRegionSection } from "@/lib/guides/guide-hub-region-section";
import { guideHreflang, guidePath } from "@/lib/guides/guide-routes";
import type { AppLocale } from "@/lib/i18n/locale";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import { getIndexableRegionLinks } from "@/lib/shop/indexable-region-links";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import { getGuideSeoOwnership } from "@/lib/guides/guide-seo-ownership";

export async function buildGuideHubMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const { config, seoBaseUrl } = await getGuideSeoOwnership();
  const copy = guideCopy(locale);
  const pageUrl = `${seoBaseUrl}${guidePath("hub", locale)}`;
  const title = categoryPageTitle(copy.hubMetaTitle, config.siteName);

  return {
    title,
    description: copy.hubMetaDescription,
    alternates: {
      canonical: pageUrl,
      languages: guideHreflang("hub", seoBaseUrl),
    },
    openGraph: {
      title,
      description: copy.hubMetaDescription,
      url: pageUrl,
      type: "website",
      images: defaultOpenGraphImages({ siteName: config.siteName }),
    },
    twitter: pageTwitterCard(title, copy.hubMetaDescription),
  };
}

export async function renderGuideHubPage(locale: AppLocale) {
  const { seoBaseUrl } = await getGuideSeoOwnership();
  const copy = guideCopy(locale);
  const hubGuidePath = guidePath("hub", locale);
  const [shopRegionLinks, guideShopLinks] = await Promise.all([
    getIndexableRegionLinks(locale),
    loadGuideShopLinks(hubGuidePath, locale),
  ]);
  const sections = withIndexableShopRegionSection(
    copy.hubSections,
    locale,
    shopRegionLinks,
  );

  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd([
    { name: copy.home, item: guideHomeAbsoluteUrl(seoBaseUrl, locale) },
    { name: copy.hubTitle },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd),
        }}
      />

      <div className="pt-top-spacing pb-16 md:pt-[calc(var(--top-spacing)+1.5rem)]">
        <div className="px-sides">
          <GuideBreadcrumbs
            crumbs={[
              { label: copy.home, href: homePathForLocale(locale) },
              { label: copy.hubTitle },
            ]}
          />
        </div>

        <GuideHubBrowse
          hubTitle={copy.hubTitle}
          hubIntro={copy.hubIntro}
          sections={sections}
          labels={{
            clear: copy.hubClear,
            all: copy.hubAll,
            filter: copy.hubFilter,
          }}
        />

        <div className="mx-auto mt-14 max-w-3xl px-sides">
          <GuideShopLinksBlock
            guidePath={hubGuidePath}
            locale={locale}
            links={guideShopLinks}
          />
        </div>
      </div>

      <Footer />
    </>
  );
}
