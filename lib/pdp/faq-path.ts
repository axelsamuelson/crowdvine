import type { AppLocale } from "@/lib/i18n/locale";

/** FAQ URLs (Margaux 22/11). FAQ page itself ships in a separate PR. */
export const FAQ_PATH = {
  sv: "/vanliga-fragor",
  en: "/faq",
} as const;

export function faqPath(locale: AppLocale): string {
  return FAQ_PATH[locale];
}
