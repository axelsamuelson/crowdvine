import type { Metadata } from "next";

import { getIsDirtywineSiteFromHeaders } from "@/lib/b2b-site-server";
import { buildRootTwitterMetadata } from "@/lib/seo/default-social";
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";

/**
 * On dirtywine.se, replace the root PACT social title and title template.
 * pactwines.com keeps `base` unchanged.
 */
export async function withDirtywineDocumentMetadata(
  base: Metadata,
): Promise<Metadata> {
  const isDirty = await getIsDirtywineSiteFromHeaders();
  if (!isDirty) return base;

  const pageTitle = typeof base.title === "string" ? base.title : null;
  return {
    ...base,
    title: {
      absolute: pageTitle
        ? `${pageTitle} | ${DIRTY_WINE_CONFIG.siteName}`
        : DIRTY_WINE_CONFIG.defaultTitle,
    },
    description: base.description ?? DIRTY_WINE_CONFIG.defaultDescription,
    openGraph: {
      ...(typeof base.openGraph === "object" ? base.openGraph : {}),
      siteName: DIRTY_WINE_CONFIG.siteName,
      title: pageTitle ?? DIRTY_WINE_CONFIG.siteName,
      description: DIRTY_WINE_CONFIG.defaultDescription,
    },
    twitter: buildRootTwitterMetadata(
      pageTitle ?? DIRTY_WINE_CONFIG.siteName,
      DIRTY_WINE_CONFIG.twitterHandle,
    ),
  };
}
