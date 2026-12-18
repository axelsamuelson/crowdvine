import type { Metadata } from "next";
import Link from "next/link";

import { GuideRankTable } from "@/components/guides/guide-rank-table";
import {
  GuideShopLinksBlock,
  loadGuideShopLinks,
} from "@/components/guides/guide-shop-links-block";
import { Footer } from "@/components/layout/footer";
import { renderArticleRichText } from "@/lib/guides/article-guide-shell";
import {
  GuideBreadcrumbs,
  buildGuideBreadcrumbJsonLd,
} from "@/lib/guides/guide-breadcrumbs";
import { guideHomeAbsoluteUrl } from "@/lib/guides/guide-article-crumbs";
import { guideCopy } from "@/lib/guides/guide-copy";
import { countryLabel, regionLabel } from "@/lib/guides/guide-labels";
import { guideHreflang, guidePath } from "@/lib/guides/guide-routes";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import { TOP_100_WINES } from "@/lib/guides/top-100-wines";
import {
  WORLDS_BEST_NATURAL_CHAMPAGNE_PATHS,
  worldsBestNaturalChampagneGuide,
} from "@/lib/guides/worlds-best-natural-champagne";
import type { AppLocale } from "@/lib/i18n/locale";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import { getGuideSeoOwnership } from "@/lib/guides/guide-seo-ownership";
import { getLiveWineRegionCountsMap } from "@/lib/wine-region-live-counts";
import { getWineRegionPageHref } from "@/lib/wine-regions";

export function getChampagneWinesFromTop100() {
  return TOP_100_WINES.filter((wine) => wine.type === "Champagne");
}

export async function buildWorldsBestNaturalChampagneMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const { config, seoBaseUrl } = await getGuideSeoOwnership();
  const pageUrl = `${seoBaseUrl}${WORLDS_BEST_NATURAL_CHAMPAGNE_PATHS[locale]}`;
  const title = categoryPageTitle(
    worldsBestNaturalChampagneGuide.metaTitle[locale],
    config.siteName,
  );
  const description = worldsBestNaturalChampagneGuide.metaDescription[locale];

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
      languages: guideHreflang("naturalChampagne", seoBaseUrl),
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      type: "article",
      locale: locale === "sv" ? "sv_SE" : "en_US",
      images: defaultOpenGraphImages({ siteName: config.siteName }),
    },
    twitter: pageTwitterCard(title, description),
  };
}

export async function renderWorldsBestNaturalChampagnePage(locale: AppLocale) {
  const { seoBaseUrl } = await getGuideSeoOwnership();
  const copy = guideCopy(locale);
  const hubPath = guidePath("hub", locale);
  const champagneGuidePath = guidePath("naturalChampagne", locale);
  const champagnes = getChampagneWinesFromTop100();
  const guide = worldsBestNaturalChampagneGuide;
  const [regionCounts, guideShopLinks] = await Promise.all([
    getLiveWineRegionCountsMap(),
    loadGuideShopLinks(champagneGuidePath, locale),
  ]);
  const champagneRegionHref = getWineRegionPageHref(
    "champagne",
    locale,
    regionCounts,
  );

  const pageUrl = `${seoBaseUrl}${WORLDS_BEST_NATURAL_CHAMPAGNE_PATHS[locale]}`;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.h1[locale],
    description: guide.metaDescription[locale],
    url: pageUrl,
    inLanguage: locale === "sv" ? "sv-SE" : "en-GB",
    dateModified: guide.updated,
    isPartOf: {
      "@type": "WebSite",
      name: "PACT",
      url: seoBaseUrl,
    },
    about: {
      "@type": "Thing",
      name: locale === "sv" ? "Naturlig champagne" : "Natural champagne",
    },
  };

  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd([
    { name: copy.home, item: guideHomeAbsoluteUrl(seoBaseUrl, locale) },
    { name: copy.hubTitle, item: `${seoBaseUrl}${hubPath}` },
    { name: guide.breadcrumbShort[locale] },
  ]);

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: guide.h1[locale],
    description: guide.metaDescription[locale],
    numberOfItems: champagnes.length,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    itemListElement: champagnes.map((wine, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: wine.wine,
    })),
  };

  const furtherLinks = [
    ...guide.links
      .filter((link) => link.label[locale].trim().length > 0)
      .map((link) => ({
        href: link.href[locale],
        label: link.label[locale],
      })),
    ...(champagneRegionHref
      ? [
          {
            href: champagneRegionHref,
            label:
              locale === "sv"
                ? "Naturvin från Champagne – producenter och viner"
                : "Natural wine from Champagne – producers",
          },
        ]
      : []),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleJsonLd),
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

      <div className="mx-auto max-w-3xl px-6 pt-top-spacing pb-16 md:pt-[calc(var(--top-spacing)+1.5rem)]">
        <GuideBreadcrumbs
          crumbs={[
            { label: copy.home, href: homePathForLocale(locale) },
            { label: copy.hubTitle, href: hubPath },
            { label: guide.breadcrumbShort[locale] },
          ]}
        />

        <h1 className="mt-6 text-3xl font-bold tracking-tight md:text-4xl">
          {guide.h1[locale]}
        </h1>

        <div className="mt-6 space-y-4 text-base leading-relaxed text-muted-foreground">
          {guide.intro[locale].map((paragraph, index) => (
            <p key={paragraph.slice(0, 48)}>
              {paragraph.includes("](")
                ? renderArticleRichText(paragraph, `intro-${index}`)
                : paragraph}
            </p>
          ))}
        </div>

        <section className="mt-14">
          <h2 className="mb-4 border-b border-border pb-3 text-xl font-semibold">
            {guide.listHeading[locale](champagnes.length)}
          </h2>
          <GuideRankTable
            columns={[
              {
                key: "rank",
                label: copy.rank,
                className: "w-14 tabular-nums",
              },
              { key: "wine", label: copy.wine },
              { key: "producer", label: copy.producer },
              { key: "region", label: copy.region },
              { key: "country", label: copy.country },
            ]}
            rows={champagnes.map((wine, index) => ({
              rank: index + 1,
              wine: wine.wine,
              producer: wine.producer,
              region: regionLabel(wine.region, locale),
              country: countryLabel(wine.country, locale),
            }))}
          />
        </section>

        <GuideShopLinksBlock
          guidePath={champagneGuidePath}
          locale={locale}
          links={guideShopLinks}
        />

        <nav className="mt-14 space-y-3 border-t border-border pt-8 text-sm">
          {furtherLinks.map((link) => (
            <p key={`${locale}-${link.href}-${link.label}`}>
              <Link
                href={link.href}
                className="underline underline-offset-4 hover:text-foreground"
              >
                {link.label}
              </Link>
            </p>
          ))}
        </nav>
      </div>

      <Footer />
    </>
  );
}
