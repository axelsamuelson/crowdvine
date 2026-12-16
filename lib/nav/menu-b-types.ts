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

/**
 * What the header gets on the server: counts only. The A–Ö producer and grape
 * lists are fetched from /api/menu-directory when the user opens them, so they
 * are not in the server HTML or the RSC payload (link budget, prompt 2).
 */
export type MenuBDirectorySummary = {
  producerCount: number;
  grapeCount: number;
  regionCount: number;
  hasGrapeColorData: boolean;
};

export function summarizeMenuDirectory(directory: MenuBDirectory): MenuBDirectorySummary {
  return {
    producerCount: directory.producers.length,
    grapeCount: directory.grapes.length,
    regionCount: directory.regionCount,
    hasGrapeColorData: directory.hasGrapeColorData,
  };
}
