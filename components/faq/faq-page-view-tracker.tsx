"use client";

import { useEffect, useRef } from "react";

import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import type { AppLocale } from "@/lib/i18n/locale";

/** Fires `faq_page_viewed` once per mount (in addition to site-wide page_view). */
export function FaqPageViewTracker({ locale }: { locale: AppLocale }) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    void AnalyticsTracker.trackEvent({
      eventType: "faq_page_viewed",
      eventCategory: "engagement",
      metadata: { locale },
    });
  }, [locale]);

  return null;
}
