import type { Metadata } from "next";
import { Suspense } from "react";

import {
  MainShopContent,
  shopSkeleton,
} from "@/app/vin/components/main-shop-content";
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const canonical = `${DIRTY_WINE_CONFIG.baseUrl}/vin`;
  return {
    title: { absolute: "Sortiment | Dirty Wine" },
    description: DIRTY_WINE_CONFIG.defaultDescription,
    alternates: { canonical },
    openGraph: {
      title: "Sortiment | Dirty Wine",
      description: DIRTY_WINE_CONFIG.defaultDescription,
      url: canonical,
      type: "website",
      locale: "sv_SE",
    },
  };
}

export default function DirtyWineVinPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <Suspense fallback={shopSkeleton}>
      <MainShopContent
        searchParams={props.searchParams ?? Promise.resolve({})}
        locale="sv"
        isB2BSite
      />
    </Suspense>
  );
}
