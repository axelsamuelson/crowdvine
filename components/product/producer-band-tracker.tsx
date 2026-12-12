"use client";

import { useCallback, type ReactNode } from "react";
import { VisibleOnceTracker } from "@/components/analytics/visible-once-tracker";
import {
  trackPdpRecoClick,
  trackPdpRecoView,
} from "@/lib/analytics/pdp-click-events";

/**
 * Preserves existing sibling-list analytics (`more_from_producer` / `sibling_list`).
 * Does not introduce §11 event names pending Camille approval.
 */
export function ProducerBandViewTracker({
  productId,
  itemCount,
  children,
}: {
  productId: string;
  itemCount: number;
  children: ReactNode;
}) {
  const onVisible = useCallback(() => {
    trackPdpRecoView({
      section: "more_from_producer",
      surface: "sibling_list",
      itemCount,
      productId,
    });
  }, [itemCount, productId]);

  return (
    <VisibleOnceTracker
      onceKey={`pdp_reco_view:more_from_producer:sibling_list:${productId}`}
      onVisible={onVisible}
      threshold={0.5}
    >
      {children}
    </VisibleOnceTracker>
  );
}

export function trackProducerBandWineClick(params: {
  productId: string;
  clickedProductId: string;
  position: number;
}) {
  trackPdpRecoClick({
    section: "more_from_producer",
    surface: "sibling_list",
    clickedProductId: params.clickedProductId,
    position: params.position,
    productId: params.productId,
  });
}
