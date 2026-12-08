"use client";

import Link from "next/link";
import type { ComponentPropsWithoutRef, MouseEvent } from "react";

import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import type { AppLocale } from "@/lib/i18n/locale";
import { faqPathForLocale } from "@/lib/i18n/faq-page-content";
import { cn } from "@/lib/utils";

export type FaqLinkSurface = "pdp" | "checkout" | "footer" | "guide_hemleverans";

type FaqTrackedLinkProps = Omit<
  ComponentPropsWithoutRef<typeof Link>,
  "href" | "onClick"
> & {
  locale: AppLocale;
  surface: FaqLinkSurface;
  href?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
};

export function trackFaqLinkClicked(params: {
  surface: FaqLinkSurface;
  locale: AppLocale;
}) {
  void AnalyticsTracker.trackEvent({
    eventType: "faq_link_clicked",
    eventCategory: "engagement",
    metadata: {
      surface: params.surface,
      locale: params.locale,
    },
  });
}

/** Link to the locale FAQ page with `faq_link_clicked` tracking. */
export function FaqTrackedLink({
  locale,
  surface,
  href,
  className,
  onClick,
  children,
  ...rest
}: FaqTrackedLinkProps) {
  const target = href ?? faqPathForLocale(locale);

  return (
    <Link
      href={target}
      data-faq-surface={surface}
      className={cn(className)}
      onClick={(event) => {
        trackFaqLinkClicked({ surface, locale });
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
