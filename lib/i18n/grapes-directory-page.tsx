import type { Metadata } from "next";
import Link from "next/link";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  GRAPE_GROUP_ORDER,
  grapeIndexPathForLocale,
  grapeIndexUrls,
  grapesDirectoryContentForLocale,
} from "@/lib/i18n/grapes-directory";
import type { AppLocale } from "@/lib/i18n/locale";
import { localizedPathsForLocale } from "@/lib/i18n/localized-paths";
import { PACT_PUBLIC_ORIGIN } from "@/lib/i18n/localized-routes";
import { grapeHref, type MenuGrapeEntry } from "@/lib/nav/menu-b-types";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import { defaultOpenGraphImages, pageTwitterCard } from "@/lib/seo/default-social";
import { getIndexableGrapes } from "@/lib/seo/grape-indexability";
import { getPublicSiteConfig } from "@/lib/site-config-server";

export async function buildGrapesDirectoryMetadata(locale: AppLocale): Promise<Metadata> {
  const config = getPublicSiteConfig();
  const content = grapesDirectoryContentForLocale(locale);
  const urls = grapeIndexUrls(PACT_PUBLIC_ORIGIN);
  const canonical = locale === "sv" ? urls.sv : urls.en;
  const title = categoryPageTitle(content.title, config.siteName);

  return {
    title,
    description: content.description,
    alternates: {
      canonical,
      languages: {
        en: urls.en,
        "sv-SE": urls.sv,
        "x-default": urls.xDefault,
      },
    },
    openGraph: {
      title,
      description: content.description,
      url: canonical,
      type: "website",
      locale: locale === "sv" ? "sv_SE" : "en_GB",
      images: defaultOpenGraphImages({ siteName: config.siteName, locale }),
    },
    twitter: pageTwitterCard(title, content.description),
  };
}

type GrapeGroup = {
  key: (typeof GRAPE_GROUP_ORDER)[number];
  grapes: MenuGrapeEntry[];
};

function groupGrapes(grapes: MenuGrapeEntry[]): GrapeGroup[] {
  const groups = new Map<(typeof GRAPE_GROUP_ORDER)[number], MenuGrapeEntry[]>();
  for (const grape of grapes) {
    const key = grape.color ?? "other";
    const list = groups.get(key) ?? [];
    list.push(grape);
    groups.set(key, list);
  }
  return GRAPE_GROUP_ORDER.map((key) => ({ key, grapes: groups.get(key) ?? [] })).filter(
    (g) => g.grapes.length > 0,
  );
}

function GrapeGroupSection({
  group,
  locale,
  content,
}: {
  group: GrapeGroup;
  locale: AppLocale;
  content: ReturnType<typeof grapesDirectoryContentForLocale>;
}) {
  return (
    <section aria-labelledby={`druvor-${group.key}`}>
      <h2
        id={`druvor-${group.key}`}
        className="mb-3 text-sm font-semibold uppercase tracking-wide"
      >
        {content.groups[group.key]}
      </h2>
      <ul className="space-y-1.5">
        {group.grapes.map((grape) => (
          <li key={grape.name}>
            <Link
              href={grapeHref(grape, locale)}
              prefetch={false}
              className="flex items-baseline justify-between gap-4 text-sm hover:underline"
            >
              <span className="min-w-0">{grape.name}</span>
              <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                {content.wineCount(grape.wineCount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function renderGrapesDirectoryPage(locale: AppLocale) {
  const content = grapesDirectoryContentForLocale(locale);
  const paths = localizedPathsForLocale(locale);
  const indexPath = grapeIndexPathForLocale(locale);
  const grapes = await getIndexableGrapes().catch(() => [] as MenuGrapeEntry[]);
  const groups = groupGrapes(grapes);
  // xl: three columns — red | white | grey+other stacked (Inès 2026-12-18).
  const primaryGroups = groups.filter(
    (group) => group.key === "red" || group.key === "white",
  );
  const stackedGroups = groups.filter(
    (group) => group.key === "grey" || group.key === "other",
  );

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: content.shopLabel,
        item: `${PACT_PUBLIC_ORIGIN}${paths.shop}`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: content.breadcrumbLabel,
        item: `${PACT_PUBLIC_ORIGIN}${indexPath}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="w-full min-w-0 px-sides pb-16 pt-6">
        <Breadcrumb className="min-w-0">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={paths.shop}>{content.shopLabel}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{content.breadcrumbLabel}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <h1 className="mb-3 mt-6 text-3xl font-medium tracking-[-0.02em]">
          {content.heading}
        </h1>
        <p className="mb-10 max-w-2xl text-muted-foreground">{content.lead}</p>

        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 xl:grid-cols-3">
          {primaryGroups.map((group) => (
            <GrapeGroupSection
              key={group.key}
              group={group}
              locale={locale}
              content={content}
            />
          ))}
          {stackedGroups.length > 0 ? (
            <div className="flex flex-col gap-10">
              {stackedGroups.map((group) => (
                <GrapeGroupSection
                  key={group.key}
                  group={group}
                  locale={locale}
                  content={content}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
