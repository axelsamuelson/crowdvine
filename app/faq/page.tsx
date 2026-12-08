import type { Metadata } from "next";

import { FaqPageView } from "@/components/faq/faq-page-view";
import {
  faqPageContentForLocale,
  faqPageUrls,
  shouldShowFaqBackToCheckout,
} from "@/lib/i18n/faq-page-content";
import { PACT_PUBLIC_ORIGIN } from "@/lib/i18n/localized-routes";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import { getSiteConfig } from "@/lib/site-config-server";

const content = faqPageContentForLocale("en");

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const urls = faqPageUrls(PACT_PUBLIC_ORIGIN);
  return {
    title: content.title,
    description: content.description,
    alternates: {
      canonical: urls.en,
      languages: {
        en: urls.en,
        "sv-SE": urls.sv,
        "x-default": urls.xDefault,
      },
    },
    openGraph: {
      title: content.title,
      description: content.description,
      url: urls.en,
      type: "website",
      images: defaultOpenGraphImages({ siteName: config.siteName }),
    },
    twitter: pageTwitterCard(content.title, content.description),
  };
}

export default async function FaqPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string | string[] }>;
}) {
  const params = (await searchParams) ?? {};
  return (
    <FaqPageView
      content={content}
      locale="en"
      showBackToCheckout={shouldShowFaqBackToCheckout(params.from)}
    />
  );
}
