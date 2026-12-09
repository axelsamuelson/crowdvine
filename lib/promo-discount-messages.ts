import type { AppLocale } from "@/lib/i18n/locale";
import { isAppLocale } from "@/lib/i18n/locale";

/** Customer-facing promo validation errors (SV + EN). */
export const PROMO_DISCOUNT_ERRORS = {
  notFound: {
    sv: "Koden finns inte eller är inaktiv.",
    en: "This code does not exist or is inactive.",
  },
  validateFailed: {
    sv: "Kunde inte validera koden.",
    en: "Could not validate the code.",
  },
  expired: {
    sv: "Koden har gått ut.",
    en: "This code has expired.",
  },
  accountMismatch: {
    sv: "Den här koden är inte giltig för ditt konto.",
    en: "This code is not valid for your account.",
  },
  emailMismatch: {
    sv: "Den här rabattkoden är knuten till en annan e-postadress.",
    en: "This discount code is tied to a different email address.",
  },
  emailRequired: {
    sv: "Ange e-postadressen i kassan för att använda den här koden.",
    en: "Enter the checkout email address to use this code.",
  },
  maxUses: {
    sv: "Koden har nått sitt maximala antal användningar.",
    en: "This code has reached its maximum number of uses.",
  },
  alreadyUsed: {
    sv: "Du har redan använt den här koden.",
    en: "You have already used this code.",
  },
} as const;

export type PromoDiscountErrorKey = keyof typeof PROMO_DISCOUNT_ERRORS;

/** Prefer Swedish when locale is unknown — matches prior hardcoded SV errors. */
export function resolvePromoLocale(
  locale: string | null | undefined,
): AppLocale {
  return isAppLocale(locale) ? locale : "sv";
}

export function promoDiscountError(
  key: PromoDiscountErrorKey,
  locale?: string | null,
): string {
  const loc = resolvePromoLocale(locale);
  return PROMO_DISCOUNT_ERRORS[key][loc];
}
