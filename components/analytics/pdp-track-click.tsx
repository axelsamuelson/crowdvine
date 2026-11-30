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
  productId,
  children,
  className,
  as = "span",
}: {
  element: PdpDeliveryInfoElement;
  productId: string;
  children: ReactNode;
  className?: string;
  as?: "span" | "div" | "p";
}) {
  return (
    <PdpTrackClick
      as={as}
      className={className}
      onTrack={() => trackPdpDeliveryInfoClick({ element, productId })}
    >
      {children}
    </PdpTrackClick>
  );
}

export function PdpTrackPriceClick({
  element,
  productId,
  children,
  className,
}: {
  element: PdpPriceClickElement;
  productId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <PdpTrackClick
      className={className}
      onTrack={() => trackPdpPriceClick({ element, productId })}
    >
      {children}
    </PdpTrackClick>
  );
}
