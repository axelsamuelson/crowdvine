import type { Metadata } from "next";
import Link from "next/link";

import {
  GuideShopLinksBlock,
  loadGuideShopLinks,
} from "@/components/guides/guide-shop-links-block";
import { SystembolagetGuideNav } from "@/components/guides/systembolaget-guide-nav";
import { SystembolagetGuideTableRow } from "@/components/guides/systembolaget-guide-table-row";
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
import { wineListName } from "@/lib/guides/systembolaget-wine-name";
import {
  formatReleaseUpdatedLabel,
  formatReleasedWeekHeading,
  formatUpcomingReleaseHeading,
  groupNewGuideWines,
} from "@/lib/guides/systembolaget-release-groups";
import {
  systembolagetGuideTableHeaderClassName,
  systembolagetGuideTableShellClassName,
} from "@/lib/guides/systembolaget-guide-table-cols";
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
  attachGuideScores,
  guideHasVisibleScores,
  type SystembolagetGuideWineWithScores,
} from "@/lib/systembolaget/attach-guide-scores";
import { isSystembolagetGuideScoresEnabled } from "@/lib/systembolaget/guide-scores-flag";
import {
  freshestSyncedAt,
  getGuideWines,
  systembolagetImageUrl,
  systembolagetProductUrl,
} from "@/lib/systembolaget/guide-wines";

const EMPTY_COPY = {
  sv: "Inga nya naturviner just nu. Listan uppdateras när Systembolaget släpper nya viner.",
  en: "No new natural wines right now. The list updates when Systembolaget releases new wines.",
} as const;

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

function SectionLabel({
  label,
  heading,
  headingId,
}: {
  label: string;
  heading: string;
  headingId: string;
}) {
  return (
    <div className="border-t-2 border-foreground pt-6">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <h2 id={headingId} className="mt-2 text-2xl font-semibold tracking-tight md:text-[30px]">
        {heading}
      </h2>
    </div>
  );
}

function WineRows({
  wines,
  locale,
  showScores,
  startIndex,
  showColumnHeader = false,
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  startIndex: number;
  /** Column labels once, in the first Nya box only (mockup). */
  showColumnHeader?: boolean;
}) {
  const cols = { showRank: false as const, showScores };

  return (
    <div className={systembolagetGuideTableShellClassName("mt-4")}>
      {showColumnHeader ? (
        showScores ? (
          <div
            className={systembolagetGuideTableHeaderClassName(cols)}
            aria-hidden
          >
            <span>{locale === "sv" ? "Vin" : "Wine"}</span>
            <span>{locale === "sv" ? "Stil · Region" : "Style · Region"}</span>
            <span>{locale === "sv" ? "Pris" : "Price"}</span>
            <span>Taste</span>
            <span>Value</span>
            <span>Heritage</span>
            <span>Totalt</span>
            <span />
          </div>
        ) : (
          <div
            className={systembolagetGuideTableHeaderClassName(cols)}
            aria-hidden
          >
            <span>{locale === "sv" ? "Vin" : "Wine"}</span>
            <span>{locale === "sv" ? "Stil · Region" : "Style · Region"}</span>
            <span>{locale === "sv" ? "Pris" : "Price"}</span>
            <span />
          </div>
        )
      ) : null}
      <ol className="list-none p-0">
        {wines.map((wine, index) => (
          <li key={wine.id}>
            <SystembolagetGuideTableRow
              wine={wine}
              locale={locale}
              showScores={showScores}
              showRank={false}
              priority={startIndex + index < 3}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

export async function renderSystembolagetReleasesPage(
  content: GuideArticleContent,
  locale: AppLocale,
) {
  const now = new Date();
  const rawWines = await getGuideWines("new", "recommended");
  const scoresFlagOn = isSystembolagetGuideScoresEnabled();
  const wines = attachGuideScores(rawWines);
  const showScores = scoresFlagOn && guideHasVisibleScores(wines);
  const calendar = groupNewGuideWines(wines, now);
  const shown = [
    ...calendar.upcoming.flatMap((group) => group.wines),
    ...calendar.recentByWeek.flatMap((group) => group.wines),
    ...calendar.older,
    ...calendar.undated,
  ];
  const upcomingCount = calendar.upcoming.reduce(
    (sum, group) => sum + group.wines.length,
    0,
  );
  const recentCount = calendar.recentByWeek.reduce(
    (sum, group) => sum + group.wines.length,
    0,
  );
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

  let rowIndex = 0;
  /** Column header only in the first Nya box (mockup). */
  let columnHeaderPending = true;
  const takeColumnHeader = () => {
    if (!columnHeaderPending) return false;
    columnHeaderPending = false;
    return true;
  };
  const isEmpty =
    calendar.upcoming.length === 0 &&
    calendar.recentByWeek.length === 0 &&
    calendar.older.length === 0 &&
    calendar.undated.length === 0;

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

      <div className="mx-auto max-w-[960px] px-4 pt-top-spacing pb-16 md:px-8 md:pt-[calc(var(--top-spacing)+1.5rem)]">
        <GuideBreadcrumbs
          crumbs={[
            { label: copy.home, href: homePathForLocale(locale) },
            { label: copy.hubTitle, href: hubPath },
            { label: content.breadcrumbShort[locale] },
          ]}
        />

        <div>
          <h1 className="mt-6 max-w-[68ch] text-3xl font-bold tracking-tight md:text-4xl">
            {content.h1[locale]}
          </h1>
          <SystembolagetGuideNav
            label={SYSTEMBOLAGET_GUIDE_NAV_LABEL[locale]}
            items={systembolagetGuideNavItems(locale)}
            active="new"
          />
          <p className="mt-6 max-w-[68ch] text-lg leading-relaxed text-muted-foreground">
            {intro}
          </p>

          {!isEmpty ? (
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span>
                {locale === "sv"
                  ? `${upcomingCount} kommande`
                  : `${upcomingCount} upcoming`}
              </span>
              <span aria-hidden>·</span>
              <span>
                {locale === "sv"
                  ? `${recentCount} släppta senaste 60 dagarna`
                  : `${recentCount} released in the last 60 days`}
              </span>
              {showScores ? (
                <>
                  <span aria-hidden>·</span>
                  <span className="uppercase tracking-[0.08em]">
                    {locale === "sv" ? "Skala 0–100" : "Scale 0–100"}
                  </span>
                </>
              ) : null}
            </p>
          ) : null}

          {isEmpty ? (
            <p className="mt-10 text-[17px] leading-[1.75] text-foreground/80">
              {EMPTY_COPY[locale]}
            </p>
          ) : (
            <div className="mt-10 space-y-12">
              {calendar.upcoming.map((group) => {
                const headingId = `releases-upcoming-${group.dateKey}`;
                const start = rowIndex;
                rowIndex += group.wines.length;
                return (
                  <section key={headingId} aria-labelledby={headingId}>
                    <SectionLabel
                      label={locale === "sv" ? "Kommande" : "Upcoming"}
                      heading={formatUpcomingReleaseHeading(
                        group.dateKey,
                        locale,
                      )}
                      headingId={headingId}
                    />
                    <WineRows
                      wines={group.wines}
                      locale={locale}
                      showScores={showScores}
                      startIndex={start}
                      showColumnHeader={takeColumnHeader()}
                    />
                  </section>
                );
              })}

              {calendar.recentByWeek.map((group) => {
                const headingId = `releases-week-${group.isoYear}-${group.isoWeek}`;
                const start = rowIndex;
                rowIndex += group.wines.length;
                return (
                  <section key={headingId} aria-labelledby={headingId}>
                    <SectionLabel
                      label={
                        locale === "sv" ? "Nyligen släppt" : "Recently released"
                      }
                      heading={formatReleasedWeekHeading(group.isoWeek, locale)}
                      headingId={headingId}
                    />
                    <WineRows
                      wines={group.wines}
                      locale={locale}
                      showScores={showScores}
                      startIndex={start}
                      showColumnHeader={takeColumnHeader()}
                    />
                  </section>
                );
              })}

              {calendar.older.length > 0 ? (
                <section aria-labelledby="releases-older">
                  <SectionLabel
                    label={
                      locale === "sv" ? "Tidigare släpp" : "Earlier releases"
                    }
                    heading={
                      locale === "sv"
                        ? "Släppt för mer än 60 dagar sedan"
                        : "Released more than 60 days ago"
                    }
                    headingId="releases-older"
                  />
                  <WineRows
                    wines={calendar.older}
                    locale={locale}
                    showScores={showScores}
                    startIndex={rowIndex}
                    showColumnHeader={takeColumnHeader()}
                  />
                </section>
              ) : null}

              {calendar.undated.length > 0 ? (
                <section aria-labelledby="releases-undated">
                  <SectionLabel
                    label={locale === "sv" ? "Ordervaror" : "Order range"}
                    heading={
                      locale === "sv"
                        ? "Utan släppdatum"
                        : "Without a release date"
                    }
                    headingId="releases-undated"
                  />
                  <WineRows
                    wines={calendar.undated}
                    locale={locale}
                    showScores={showScores}
                    startIndex={rowIndex + calendar.older.length}
                    showColumnHeader={takeColumnHeader()}
                  />
                </section>
              ) : null}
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
