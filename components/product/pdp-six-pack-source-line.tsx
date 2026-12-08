"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { emitOnce } from "@/lib/analytics/emit-once";
import { trackPdpDeliveryInfoClick } from "@/lib/analytics/pdp-click-events";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import type { AppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { PdpSixPackSourceResult } from "@/lib/pdp/six-pack-source";
import { cn } from "@/lib/utils";

/**
 * Alternative A (linked source) or B (static fallback) — replaces live minSixMix.
 */
export function PdpSixPackSourceLine({
  locale = "sv",
  source,
  productId,
  className,
}: {
  locale?: AppLocale;
  source: PdpSixPackSourceResult;
  productId?: string;
  className?: string;
}) {
  const isDirtywine = useB2BModeServerHint();
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    emitOnce("six_pack_rule_viewed:pdp_info", () => {
      void AnalyticsTracker.trackEvent({
        eventType: "six_pack_rule_viewed",
        eventCategory: "engagement",
        metadata: { surface: "pdp_info" },
      });
    });
  }, []);

  if (isDirtywine) return null;

  if (source.mode === "fallback") {
    return (
      <p
        className={cn("text-sm text-muted-foreground", className)}
        data-six-pack-rule="pdp_info"
        data-testid="pdp-six-pack-fallback"
        onClick={() => {
          if (!productId) return;
          trackPdpDeliveryInfoClick({ element: "min_six", productId });
        }}
      >
        {translate(locale, "commerce.minSixSameSender")}
      </p>
    );
  }

  // Producer: “… från {name}.” Mixed box: “… i blandlådan från {Region}.” (never “från Blandlåda från”).
  const beforeKey =
    source.linkPreposition === "in"
      ? "commerce.minSixMixInBefore"
      : "commerce.minSixMixFromBefore";
  const before = translate(locale, beforeKey);
  const after = translate(locale, "commerce.minSixMixFromAfter");
  const linkText = source.linkLabel || source.label;

  return (
    <p
      className={cn("text-sm text-muted-foreground", className)}
      data-six-pack-rule="pdp_info"
      data-testid="pdp-six-pack-linked"
    >
      {before}
      <Link
        href={source.href}
        className="relative underline underline-offset-4 hover:text-foreground after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:h-11 after:content-['']"
        onClick={() => {
          // Metadata: source_type is producer|wholesaler only — never company name / label.
          void AnalyticsTracker.trackEvent({
            eventType: "six_pack_source_clicked",
            eventCategory: "engagement",
            metadata: {
              surface: "pdp_info",
              source_type: source.sourceType,
              locale,
            },
          });
          if (productId) {
            trackPdpDeliveryInfoClick({ element: "min_six", productId });
          }
        }}
      >
        {linkText}
      </Link>
      {after}
    </p>
  );
}
