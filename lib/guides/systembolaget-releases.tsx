import type { Metadata } from "next";
import Link from "next/link";

import {
  GuideShopLinksBlock,
  loadGuideShopLinks,
} from "@/components/guides/guide-shop-links-block";
import { SystembolagetGuideNav } from "@/components/guides/systembolaget-guide-nav";
import { Footer } from "@/components/layout/footer";
import { newNaturalWinesSystembolagetTitle } from "@/lib/guides/articles/new-natural-wines-systembolaget";
import { ARTICLE_GUIDE_H2_CLASS } from "@/lib/guides/article-guide-shell";
import { buildArticleGuideMeta } from "@/lib/guides/guide-article-seo";
import {
  GuideBreadcrumbs,
  buildGuideBreadcrumbJsonLd,
} from "@/lib/guides/guide-breadcrumbs";
import { guideHomeAbsoluteUrl } from "@/lib/guides/guide-article-crumbs";
import { guideCopy } from "@/lib/guides/guide-copy";
import { buildGuideFaqPageJsonLd } from "@/lib/guides/guide-json-ld";
import { isGuideHrefVisibleFrom } from "@/lib/guides/guide-publication";
import { getGuideSeoOwnership } from "@/lib/guides/guide-seo-ownership";
import { guidePath } from "@/lib/guides/guide-routes";
import {
  RankedWineRow,
  wineNameParts,
} from "@/lib/guides/systembolaget-ranked-list";
import {
  formatIssueWeekHeading,
  formatReleaseUpdatedLabel,
  groupWinesByLaunchIsoWeek,
} from "@/lib/guides/systembolaget-release-groups";
import {
  articlePath,
  articleVisibleForLocale,
  isGuideArticlePublished,
  type GuideArticleContent,
} from "@/lib/guides/guide-types";
import {
  SYSTEMBOLAGET_GUIDE_NAV_LABEL,
  systembolagetGuideNavItems,
} from "@/lib/guides/systembolaget-list-links";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  freshestSyncedAt,
  getGuideWines,
  systembolagetImageUrl,
  systembolagetProductUrl,
  type SystembolagetGuideWine,
} from "@/lib/systembolaget/guide-wines";

const EMPTY_COPY = {
  sv: "Inga nya naturviner just nu. Listan uppdateras när Systembolaget släpper nya viner.",
  en: "No new natural wines right now. The list updates when Systembolaget releases new wines.",
} as const;

function wineListName(wine: SystembolagetGuideWine): string {
  const { producer, secondary } = wineNameParts(wine);
  return secondary ? `${producer} ${secondary}` : producer;
}

function withReleaseTitle(
  content: GuideArticleContent,
  now: Date,
): GuideArticleContent {
  return {
    ...content,
    title: newNaturalWinesSystembolagetTitle(now),
  };
}

export async function buildSystembolagetReleasesMetadata(
  content: GuideArticleContent,
  locale: AppLocale,
): Promise<Metadata> {
  const { config, seoBaseUrl } = await getGuideSeoOwnership();
  const unpublished = !isGuideArticlePublished(content);
  return buildArticleGuideMeta(
    withReleaseTitle(content, new Date()),
    locale,
    seoBaseUrl,
    config.siteName,
    {
      xDefault: "en",
      noindex: unpublished,
      nofollow: unpublished,
    },
  );
}

function limitedQuantityLabel(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string | null {
  if (wine.availability_state !== "limited") return null;
  return locale === "sv" ? "Begränsad mängd" : "Limited quantity";
}

export async function renderSystembolagetReleasesPage(
  content: GuideArticleContent,
  locale: AppLocale,
) {
  // Published curated category "new" only. Weeks are ISO 8601 from
  // product_launch_date (Europe/Stockholm calendar day) — not editorial
  // issue_week on systembolaget_recommendations.
  const wines = await getGuideWines("new", "recommended");
  const issues = groupWinesByLaunchIsoWeek(wines);
  const shown = issues.flatMap((issue) => issue.wines);
  const latestPublishedAt =
    shown
      .map((wine) => wine.first_published_at)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? freshestSyncedAt(shown);
  const { seoBaseUrl } = await getGuideSeoOwnership();
  const copy = guideCopy(locale);
  const hubPath = guidePath("hub", locale);
  const pagePath = articlePath(content, locale);
  const guideShopLinks = await loadGuideShopLinks(pagePath, locale);
  const pageUrl = `${seoBaseUrl}${pagePath}`;
  const intro = content.lede?.[locale] ?? content.hubCard.description[locale];
  const updatedLabel = formatReleaseUpdatedLabel(latestPublishedAt, locale);

  const about =
    content.jsonLdAbout.type === "Person"
      ? {
          "@type": "Person" as const,
          name: content.jsonLdAbout.name,
          ...(content.jsonLdAbout.jobTitle
            ? { jobTitle: content.jsonLdAbout.jobTitle }
            : {}),
        }
      : content.jsonLdAbout.type === "Place"
        ? {
            "@type": "Place" as const,
            name: content.jsonLdAbout.name,
          }
        : {
            "@type": "Thing" as const,
            name: content.jsonLdAbout.name,
          };

  const dateModified =
    latestPublishedAt && latestPublishedAt > (content.updated ?? "")
      ? latestPublishedAt
      : content.updated ?? latestPublishedAt ?? undefined;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: content.h1[locale],
    description: content.meta[locale],
    inLanguage: locale === "sv" ? "sv-SE" : "en",
    mainEntityOfPage: pageUrl,
    url: pageUrl,
    author: { "@type": "Organization", name: "PACT", url: seoBaseUrl },
    publisher: { "@type": "Organization", name: "PACT", url: seoBaseUrl },
    about,
    ...(latestPublishedAt ? { datePublished: latestPublishedAt } : {}),
    ...(dateModified ? { dateModified } : {}),
  };

  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd([
    { name: copy.home, item: guideHomeAbsoluteUrl(seoBaseUrl, locale) },
    { name: copy.hubTitle, item: `${seoBaseUrl}${hubPath}` },
    { name: content.breadcrumbShort[locale] },
  ]);

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: content.h1[locale],
    url: pageUrl,
    numberOfItems: shown.length,
    itemListElement: shown.map((wine, index) => {
      const image = systembolagetImageUrl(wine.image_url, 200);
      return {
        "@type": "ListItem",
        position: index + 1,
        name: wineListName(wine),
        url: systembolagetProductUrl(wine.product_number),
        ...(image ? { image } : {}),
      };
    }),
  };

  const faqs = articleVisibleForLocale(content.faqs ?? [], locale);
  const faqJsonLd = buildGuideFaqPageJsonLd(
    faqs.map((faq) => ({
      question: faq.question[locale],
      answer: faq.answer[locale],
    })),
    { name: content.h1[locale] },
  );

  let cardIndex = 0;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}

      <div className="mx-auto max-w-3xl px-6 pt-top-spacing pb-16 md:pt-[calc(var(--top-spacing)+1.5rem)]">
        <GuideBreadcrumbs
          crumbs={[
            { label: copy.home, href: homePathForLocale(locale) },
            { label: copy.hubTitle, href: hubPath },
            { label: content.breadcrumbShort[locale] },
          ]}
        />

        <div className="max-w-[68ch]">
          <h1 className="mt-6 text-3xl font-bold tracking-tight md:text-4xl">
            {content.h1[locale]}
          </h1>
          <SystembolagetGuideNav
            label={SYSTEMBOLAGET_GUIDE_NAV_LABEL[locale]}
            items={systembolagetGuideNavItems(locale)}
            active="new"
          />
          <p className="mt-6 text-lg leading-relaxed text-muted-foreground">
            {intro}
          </p>

          {issues.length === 0 ? (
            <p className="mt-10 text-[17px] leading-[1.75] text-foreground/80">
              {EMPTY_COPY[locale]}
            </p>
          ) : (
            <div className="mt-10 space-y-12">
              {issues.map((issue) => {
                const headingId = `releases-week-${issue.isoYear}-${issue.isoWeek}`;
                return (
                  <section key={headingId} aria-labelledby={headingId}>
                    <h2 id={headingId} className={ARTICLE_GUIDE_H2_CLASS}>
                      {formatIssueWeekHeading(issue.isoWeek, locale)}
                    </h2>
                    <ol className="mt-6 list-none p-0">
                      {issue.wines.map((wine) => {
                        const priority = cardIndex < 3;
                        cardIndex += 1;
                        return (
                          <li key={wine.id}>
                            <RankedWineRow
                              wine={wine}
                              rank={0}
                              locale={locale}
                              priority={priority}
                              showRank={false}
                              showPrice
                              limitedLabelText={limitedQuantityLabel(
                                wine,
                                locale,
                              )}
                            />
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}
            </div>
          )}

          {updatedLabel ? (
            <p className="mt-6 text-sm text-muted-foreground">{updatedLabel}</p>
          ) : null}

          <GuideShopLinksBlock
            guidePath={pagePath}
            locale={locale}
            links={guideShopLinks}
          />

          {faqs.length > 0 ? (
            <section className="mt-14 border-t border-border pt-14">
              <h2 className={ARTICLE_GUIDE_H2_CLASS}>
                {locale === "sv" ? "Vanliga frågor" : "Frequently asked questions"}
              </h2>
              <div className="mt-6 space-y-8">
                {faqs.map((faq) => (
                  <div key={faq.question[locale]}>
                    <h3 className="text-base font-semibold tracking-tight text-foreground">
                      {faq.question[locale]}
                    </h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">
                      {faq.answer[locale]}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {content.furtherReadingHeading ? (
          <nav className="mt-16 space-y-3 border-t border-border pt-8 text-sm">
            <h2 className="mb-4 text-xl font-semibold text-foreground">
              {content.furtherReadingHeading[locale]}
            </h2>
            {content.internalLinks
              .filter(
                (link) =>
                  link.label[locale].trim().length > 0 &&
                  isGuideHrefVisibleFrom(content, link.href[locale]),
              )
              .map((link) => (
                <p key={`${link.href[locale]}-${link.label[locale]}`}>
                  <Link
                    href={link.href[locale]}
                    className="underline underline-offset-4 hover:text-foreground"
                  >
                    {link.label[locale]}
                  </Link>
                </p>
              ))}
          </nav>
        ) : null}
      </div>

      <Footer />
    </>
  );
}
