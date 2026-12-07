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

/** Separate ISR cache from pactwines.com `/vin`. */
export const dynamic = "force-static";
export const revalidate = 300;

export function generateMetadata(): Metadata {
  const config = DIRTY_WINE_CONFIG;
  const pageUrl = `${config.baseUrl}/vin`;
  // Absolute title — root layout template is still PACT (`| PACT Wines`).
  const title = `Naturvin för restauranger i Stockholm | ${config.siteName}`;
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
      locale: "sv_SE",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "sv",
      }),
    },
    twitter: pageTwitterCard(title, description),
  };
}

export default function DirtyWineVinPage() {
  return (
    <Suspense fallback={shopSkeleton}>
      <MainShopContent
        searchParams={Promise.resolve({})}
        locale="sv"
        isB2BSite
      />
    </Suspense>
  );
}
