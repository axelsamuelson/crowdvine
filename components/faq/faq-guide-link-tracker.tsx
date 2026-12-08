"use client";

import { useEffect } from "react";

import {
  trackFaqLinkClicked,
  type FaqLinkSurface,
} from "@/components/faq/faq-tracked-link";
import type { AppLocale } from "@/lib/i18n/locale";
import { faqPathForLocale } from "@/lib/i18n/faq-page-content";

/**
 * Listens for clicks on in-page links to the FAQ (guide further-reading /
 * questions body) and emits `faq_link_clicked` with surface=guide_hemleverans.
 */
export function FaqGuideLinkTracker({ locale }: { locale: AppLocale }) {
  useEffect(() => {
    const faqHref = faqPathForLocale(locale);
    const surface: FaqLinkSurface = "guide_hemleverans";

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;
      try {
        const url = new URL(href, window.location.origin);
        if (url.pathname !== faqHref) return;
      } catch {
        return;
      }
      trackFaqLinkClicked({ surface, locale });
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [locale]);

  return null;
}
