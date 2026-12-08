"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import type { AppLocale } from "@/lib/i18n/locale";
import {
  faqBackToCheckoutLabel,
  shouldShowFaqBackToCheckout,
} from "@/lib/i18n/faq-page-content";

const FAQ_INLINE_LINK_CLASS =
  "underline underline-offset-4 hover:text-foreground";

function FaqBackToCheckoutInner({ locale }: { locale: AppLocale }) {
  const searchParams = useSearchParams();
  if (!shouldShowFaqBackToCheckout(searchParams.get("from") ?? undefined)) {
    return null;
  }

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

/**
 * Shown above the FAQ H1 only when `?from=checkout` is present.
 * Client-side so FAQ routes stay statically renderable (awaiting
 * searchParams on the page made /faq time out during Vercel SSG).
 */
export function FaqBackToCheckout({ locale }: { locale: AppLocale }) {
  return (
    <Suspense fallback={null}>
      <FaqBackToCheckoutInner locale={locale} />
    </Suspense>
  );
}
