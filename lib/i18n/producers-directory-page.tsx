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
import { Footer } from "@/components/layout/footer";
import { ProducersDirectoryMapLazy } from "@/components/producer/producers-directory-map-lazy";
import { fetchIndexableProducersFromDb } from "@/lib/crowdvine/indexable-producers";
import type { AppLocale } from "@/lib/i18n/locale";
import { localizedPathsForLocale } from "@/lib/i18n/localized-paths";
import { PACT_PUBLIC_ORIGIN } from "@/lib/i18n/localized-routes";
import {
  producersDirectoryContentForLocale,
  producersDirectoryPathForLocale,
  producersDirectoryUrls,
} from "@/lib/i18n/producers-directory";
import { filterProducersForDirectoryLocale } from "@/lib/i18n/producers-directory-visibility";
import {
  extractWineText,
  type WineLocale,
} from "@/lib/i18n/wine-locale";
import { generateProducerSlug } from "@/lib/producer-handle";
import { producerDisplayName } from "@/lib/producer-display-name";
import { categoryPageTitle } from "@/lib/seo/category-page-title";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import { fetchB2BPalletAssortment } from "@/lib/b2b-pallet-stock";
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type ProducerListRow = {
  id: string;
  name: string;
  display_name?: string | null;
  region: string | null;
  subregion: string | null;
  certification: string | null;
  short_description: Record<string, string> | string | null;
  lat: number | null;
  lon: number | null;
};

function producerInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export async function buildProducersDirectoryMetadata(
  locale: AppLocale,
  isB2BSite = false,
): Promise<Metadata> {
  const config = isB2BSite ? DIRTY_WINE_CONFIG : getPublicSiteConfig();
  const content = producersDirectoryContentForLocale(locale);
  const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : PACT_PUBLIC_ORIGIN;
  const urls = producersDirectoryUrls(origin);
  const canonical = locale === "sv" ? urls.sv : urls.en;

  const title = categoryPageTitle(content.title, config.siteName);

  return {
    title,
    description: content.description,
    alternates: isB2BSite
      ? { canonical }
      : {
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
      images: defaultOpenGraphImages({ siteName: config.siteName }),
    },
    twitter: pageTwitterCard(title, content.description),
  };
}

async function fetchProducerIdsWithLiveWines(
  producerIds: string[],
): Promise<Set<string>> {
  if (producerIds.length === 0) return new Set();

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wines")
    .select("producer_id")
    .eq("is_live", true)
    .in("producer_id", producerIds);

  if (error || !data) return new Set();

  return new Set(
    data
      .map((row) => row.producer_id as string | null)
      .filter((id): id is string => Boolean(id)),
  );
}

async function fetchProducerIdsOnB2BPallets(): Promise<Set<string>> {
  const sb = getSupabaseAdmin();
  const assortment = await fetchB2BPalletAssortment(sb);
  if (assortment.wineIds.length === 0) return new Set();

  const { data, error } = await sb
    .from("wines")
    .select("producer_id")
    .in("id", assortment.wineIds);

  if (error || !data) return new Set();

  return new Set(
    data
      .map((row) => row.producer_id as string | null)
      .filter((id): id is string => Boolean(id)),
  );
}

export async function renderProducersDirectoryPage(
  locale: AppLocale,
  isB2BSite = false,
) {
  const content = producersDirectoryContentForLocale(locale);
  const paths = localizedPathsForLocale(locale);
  const directoryPath = producersDirectoryPathForLocale(locale);
  const wineLocale: WineLocale = locale === "en" ? "en" : "sv";

  const producersRaw = await fetchIndexableProducersFromDb(
    "id, name, display_name, region, subregion, certification, short_description, lat, lon",
  );

  const producersUnfiltered = producersRaw as ProducerListRow[];
  const palletProducerIds = isB2BSite
    ? await fetchProducerIdsOnB2BPallets()
    : null;
  const liveWineProducerIds =
    locale === "en" && !isB2BSite
      ? await fetchProducerIdsWithLiveWines(
          producersUnfiltered.map((producer) => producer.id),
        )
      : new Set<string>();
  const producers = isB2BSite
    ? producersUnfiltered.filter((producer) =>
        palletProducerIds?.has(producer.id),
      )
    : filterProducersForDirectoryLocale(
        producersUnfiltered,
        locale === "en" ? "en" : "sv",
        liveWineProducerIds,
      );

  const mapProducers = producers.map((producer) => {
    const slug = generateProducerSlug(producer.name);
    return {
      id: producer.id,
      name: producerDisplayName(producer),
      href: paths.producer(slug),
      lat: producer.lat,
      lon: producer.lon,
      region: producer.region,
      subregion: producer.subregion,
    };
  });

  const origin = isB2BSite ? DIRTY_WINE_CONFIG.baseUrl : "https://pactwines.com";
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: content.shopLabel,
        item: `${origin}${paths.shop}`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: content.breadcrumbLabel,
        item: `${origin}${directoryPath}`,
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
      <div className="grid min-h-screen grid-cols-1 pt-top-spacing md:pt-[calc(var(--top-spacing)+1.5rem)] lg:grid-cols-2">
        <div className="w-full min-w-0 px-6 pb-12 lg:px-10 xl:px-14">
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="md:flex-nowrap md:whitespace-nowrap">
              <BreadcrumbItem className="md:shrink-0">
                <BreadcrumbLink asChild>
                  <Link href={paths.shop}>{content.shopLabel}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="md:shrink-0" />
              <BreadcrumbItem className="md:min-w-0">
                <BreadcrumbPage
                  className="md:truncate"
                  title={content.breadcrumbLabel}
                >
                  {content.breadcrumbLabel}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <h1 className="mb-2 mt-6 text-3xl font-medium tracking-[-0.02em]">
            {content.heading}
          </h1>
          <p className="mb-10 text-muted-foreground">
            {content.countLabel(producers.length)}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {producers.map((producer) => {
              const slug = generateProducerSlug(producer.name);
              const bio = extractWineText(
                producer.short_description,
                wineLocale,
                { fallback: wineLocale === "sv" },
              );
              const shownName = producerDisplayName(producer);
              const initials = producerInitials(shownName);

              return (
                <Link
                  key={producer.id}
                  href={paths.producer(slug)}
                  className="group overflow-hidden rounded-xl border bg-white transition-colors hover:border-zinc-400"
                >
                  <div className="flex h-24 items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950">
                    <span className="text-2xl font-bold text-white opacity-30">
                      {initials}
                    </span>
                  </div>

                  <div className="p-4">
                    <h2 className="text-base font-semibold group-hover:underline">
                      {shownName}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {producer.region}
                      {producer.subregion ? ` · ${producer.subregion}` : ""}
                    </p>
                    {bio ? (
                      <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                        {bio}
                      </p>
                    ) : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="sticky top-top-spacing h-[calc(100vh-var(--top-spacing))] max-lg:hidden">
          <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-zinc-800 to-zinc-950">
            <ProducersDirectoryMapLazy
              producers={mapProducers}
              className="h-full w-full"
            />
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
