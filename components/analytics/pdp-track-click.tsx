"use client";

import type { ReactNode, MouseEventHandler } from "react";
import {
  trackPdpDeliveryInfoClick,
  trackPdpPriceClick,
  type PdpDeliveryInfoElement,
  type PdpPriceClickElement,
} from "@/lib/analytics/pdp-click-events";

/**
 * Invisible click wrapper for PDP measurement. No layout/style changes —
 * forwards className/children only and never prevents default.
 */
export function PdpTrackClick({
  children,
  className,
  onTrack,
  as: Tag = "span",
}: {
  children: ReactNode;
  className?: string;
  onTrack: () => void;
  as?: "span" | "div" | "p";
}) {
  const onClick: MouseEventHandler<HTMLElement> = () => {
    onTrack();
  };
  return (
    <Tag className={className} onClick={onClick}>
      {children}
    </Tag>
  );
}

export function PdpTrackDeliveryClick({
  element,
  sourceProductId,
  children,
  className,
  as = "span",
}: {
  element: PdpDeliveryInfoElement;
  sourceProductId: string;
  children: ReactNode;
  className?: string;
  as?: "span" | "div" | "p";
}) {
  return (
    <PdpTrackClick
      as={as}
      className={className}
      onTrack={() =>
        trackPdpDeliveryInfoClick({ element, sourceProductId })
      }
    >
      {children}
    </PdpTrackClick>
  );
}

export function PdpTrackPriceClick({
  element,
  sourceProductId,
  children,
  className,
}: {
  element: PdpPriceClickElement;
  sourceProductId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <PdpTrackClick
      className={className}
      onTrack={() => trackPdpPriceClick({ element, sourceProductId })}
    >
      {children}
    </PdpTrackClick>
  );
}
