import type { AppLocale } from "@/lib/i18n/locale";
import { isAppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";

/** Stable codes for client-side rendering with checkout step titles. */
export const PROMO_EMAIL_ERROR_CODES = {
  emailMismatch: "promo_email_mismatch",
  emailRequired: "promo_email_required",
} as const;

export type PromoEmailErrorCode =
  (typeof PROMO_EMAIL_ERROR_CODES)[keyof typeof PROMO_EMAIL_ERROR_CODES];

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

/**
 * Email-lock errors use checkout.stepAddress (same source as the Steg 2 heading)
 * so copy stays in sync if the step is renamed.
 */
export function promoEmailLockError(
  kind: "emailMismatch" | "emailRequired",
  locale?: string | null,
): { error: string; error_code: PromoEmailErrorCode } {
  const loc = resolvePromoLocale(locale);
  const step = translate(loc, "checkout.stepAddress");
  const key =
    kind === "emailMismatch"
      ? "checkout.promoEmailMismatch"
      : "checkout.promoEmailRequired";
  return {
    error: translate(loc, key, { step }),
    error_code: PROMO_EMAIL_ERROR_CODES[kind],
  };
}

export function isPromoEmailErrorCode(
  value: string | null | undefined,
): value is PromoEmailErrorCode {
  return (
    value === PROMO_EMAIL_ERROR_CODES.emailMismatch ||
    value === PROMO_EMAIL_ERROR_CODES.emailRequired
  );
}
