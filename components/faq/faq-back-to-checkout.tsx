import Link from "next/link";

import type { AppLocale } from "@/lib/i18n/locale";
import { faqBackToCheckoutLabel } from "@/lib/i18n/faq-page-content";

const FAQ_INLINE_LINK_CLASS =
  "underline underline-offset-4 hover:text-foreground";

/** Shown above the FAQ H1 only when the visitor arrived with `?from=checkout`. */
export function FaqBackToCheckout({ locale }: { locale: AppLocale }) {
  return (
    <p className="mb-2">
      <Link
        href="/checkout"
        className={FAQ_INLINE_LINK_CLASS}
        data-testid="faq-back-to-checkout"
      >
        {faqBackToCheckoutLabel(locale)}
      </Link>
    </p>
  );
}
