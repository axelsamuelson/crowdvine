import { pickPopularProducerCollections } from "@/lib/analytics/producer-ctr";
import { getMenuBDirectory } from "@/lib/nav/menu-b-directory";
import { getShopMegaMenu } from "@/lib/nav/shop-mega-menu";
import { getShopNavSubmenu } from "@/lib/nav/shop-submenu";
import { toHeaderProducerLinks } from "@/lib/shop/shop-producer-link";
import { ConditionalHeader } from "./conditional-header";

/**
 * Server wrapper that only loads cacheable collection popularity + Meny B
 * directory data. Dirtywine / pathname hiding stays client-side so this
 * remains ISR-safe.
 */
export async function ConditionalHeaderServer({
  collections,
}: {
  collections: Array<{ id: string; handle: string; title: string }>;
}) {
  const [popularCollections, directory, shopSubmenu] = await Promise.all([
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
    getShopNavSubmenu().catch((error) => {
      console.error("[header] shop submenu", error);
      return { sv: [], en: [] };
    }),
  ]);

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
      shopSubmenu={shopSubmenu}
      shopMega={shopMega}
      menuDirectory={directory}
    />
  );
}
