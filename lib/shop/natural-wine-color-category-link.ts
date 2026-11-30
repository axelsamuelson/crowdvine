import type { AppLocale } from "@/lib/i18n/locale";

type NaturalWineColor = "Red" | "White" | "Orange" | "Rose";

const COLOR_CATEGORY_PATHS: Record<
  AppLocale,
  Partial<Record<NaturalWineColor, string>>
> = {
  sv: {
    Red: "/vin/rott-naturvin",
    White: "/vin/vitt-naturvin",
    Orange: "/vin/orange-naturvin",
    Rose: "/vin/rose-naturvin",
  },
  en: {
    Red: "/wine/red-natural-wine",
    White: "/wine/white-natural-wine",
    Orange: "/wine/orange-natural-wine",
    Rose: "/wine/rose-natural-wine",
  },
};

const COLOR_CATEGORY_LABELS: Record<
  AppLocale,
  Partial<Record<NaturalWineColor, string>>
> = {
  sv: {
    Red: "Se alla röda naturviner →",
    White: "Se alla vita naturviner →",
    Orange: "Se alla orange naturviner →",
    Rose: "Se alla rosé naturviner →",
  },
  en: {
    Red: "See all red natural wines →",
    White: "See all white natural wines →",
    Orange: "See all orange natural wines →",
    Rose: "See all rosé natural wines →",
  },
};

export function resolveNaturalWineColorCategoryLink(
  locale: AppLocale,
  options: {
    color?: string | null;
    farming?: string | null;
  },
): { href: string; label: string } | null {
  const color = options.color?.trim();
  if (
    color !== "Red" &&
    color !== "White" &&
    color !== "Orange" &&
    color !== "Rose"
  ) {
    return null;
  }

  const href = COLOR_CATEGORY_PATHS[locale][color];
  const label = COLOR_CATEGORY_LABELS[locale][color];
  if (!href || !label) return null;

  return { href, label };
}
