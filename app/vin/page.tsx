import type { Metadata } from "next";
import { Suspense } from "react";

import {
  MainShopContent,
  shopSkeleton,
} from "@/app/vin/components/main-shop-content";
import {
  defaultOpenGraphImages,
  pageTwitterCard,
} from "@/lib/seo/default-social";
import {
  SV_SHOP_ROOT_DOCUMENT_TITLE,
  SV_SHOP_ROOT_META_DESCRIPTION,
} from "@/lib/shop/shop-root-natural-wine-content";
import { getPublicSiteConfig } from "@/lib/site-config-server";
import { PACT_PUBLIC_ORIGIN } from "@/lib/i18n/localized-routes";

// force-static + revalidate → CDN ISR. Do not await searchParams (dynamic).
export const dynamic = "force-static";
export const revalidate = 300;

export function generateMetadata(): Metadata {
  const config = getPublicSiteConfig();
  const pageUrl = `${PACT_PUBLIC_ORIGIN}/vin`;
  const title = SV_SHOP_ROOT_DOCUMENT_TITLE;
  const description = SV_SHOP_ROOT_META_DESCRIPTION;

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: pageUrl,
      languages: {
        "sv-SE": `${PACT_PUBLIC_ORIGIN}/vin`,
        en: `${PACT_PUBLIC_ORIGIN}/wine`,
        "x-default": `${PACT_PUBLIC_ORIGIN}/wine`,
      },
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      type: "website",
      locale: "sv_SE",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "sv",
      }),
    },
    twitter: pageTwitterCard(title, description),
  };
}

export default function VinPage() {
  return (
    <Suspense fallback={shopSkeleton}>
      <MainShopContent
        searchParams={Promise.resolve({})}
        locale="sv"
        isB2BSite={false}
      />
    </Suspense>
  );
}
