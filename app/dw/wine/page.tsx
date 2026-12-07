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
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";

/** Separate ISR cache from pactwines.com `/wine`. */
export const dynamic = "force-static";
export const revalidate = 300;

export function generateMetadata(): Metadata {
  const config = DIRTY_WINE_CONFIG;
  const pageUrl = `${config.baseUrl}/wine`;
  const title = `Natural wine for Stockholm restaurants | ${config.siteName}`;
  const description = config.defaultDescription;

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: pageUrl,
      languages: {
        "sv-SE": `${config.baseUrl}/vin`,
        en: `${config.baseUrl}/wine`,
        "x-default": `${config.baseUrl}/wine`,
      },
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      type: "website",
      locale: "en_US",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "en",
      }),
    },
    twitter: pageTwitterCard(title, description),
  };
}

export default function DirtyWineWinePage() {
  return (
    <Suspense fallback={shopSkeleton}>
      <MainShopContent
        searchParams={Promise.resolve({})}
        locale="en"
        isB2BSite
      />
    </Suspense>
  );
}
