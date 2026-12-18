import { pickPopularProducerCollections } from "@/lib/analytics/producer-ctr";
import { getMenuBDirectory } from "@/lib/nav/menu-b-directory";
import { getShopMegaMenu } from "@/lib/nav/shop-mega-menu";
import { isGrapeEntryIndexable } from "@/lib/seo/grape-indexability";
import { toHeaderProducerLinks } from "@/lib/shop/shop-producer-link";
import { ConditionalHeader } from "./conditional-header";

/**
 * Server wrapper that only loads cacheable collection popularity + Meny B
 * directory data. Dirty Wine storefront chrome is rendered from `app/dw`.
 * Other Dirty Wine routes pick the host on the client so this stays ISR-safe.
 */
export async function ConditionalHeaderServer({
  collections,
}: {
  collections: Array<{ id: string; handle: string; title: string }>;
}) {
  const [popularCollections, fullDirectory] = await Promise.all([
    pickPopularProducerCollections(collections),
    getMenuBDirectory().catch((error) => {
      console.error("[header] menu-b directory", error);
      return {
        producers: [],
        grapes: [],
        regionCount: 0,
        hasGrapeColorData: false,
      };
    }),
  ]);

  // Only indexable grape pages in the menu (Axel 2026-12-15).
  const directory = {
    ...fullDirectory,
    grapes: fullDirectory.grapes.filter(isGrapeEntryIndexable),
  };

  const headerProducers = toHeaderProducerLinks(popularCollections);
  const popularProducersSv = headerProducers.map((p) => ({
    href: `/vin/${p.handle}`,
    label: p.title,
  }));
  const popularProducersEn = headerProducers.map((p) => ({
    href: `/wine/${p.handle}`,
    label: p.title,
  }));

  const shopMega = await getShopMegaMenu({
    popularProducersSv,
    popularProducersEn,
    producerCount: directory.producers.length,
    grapeCount: directory.grapes.length,
  }).catch((error) => {
    console.error("[header] shop mega menu", error);
    return { sv: [], en: [] };
  });

  return (
    <ConditionalHeader
      popularCollections={headerProducers}
      shopMega={shopMega}
      menuDirectory={directory}
    />
  );
}
