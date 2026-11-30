import type { GrapeMenuColor } from "@/lib/nav/grape-color-fallback";
import type { AppLocale } from "@/lib/i18n/locale";

export type MenuProducerEntry = {
  id: string;
  handle: string;
  title: string;
  region: string | null;
  wineCount: number;
  /** Sort key for A–Ö (prefix Domaine/Château stripped). */
  sortKey: string;
  letter: string;
};

export type MenuGrapeEntry = {
  name: string;
  hrefSv: string;
  hrefEn: string;
  wineCount: number;
  /** red | white | grey | null when unknown — grey/null only under "Alla". */
  color: GrapeMenuColor | null;
  letter: string;
};

export type MenuBDirectory = {
  producers: MenuProducerEntry[];
  grapes: MenuGrapeEntry[];
  regionCount: number;
  hasGrapeColorData: boolean;
};

export function grapeHref(entry: MenuGrapeEntry, locale: AppLocale): string {
  return locale === "en" ? entry.hrefEn : entry.hrefSv;
}
