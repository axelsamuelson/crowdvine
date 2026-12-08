"use client";

import { useEffect } from "react";
import {
  PRODUCER_BOX_LIST_ID,
  producerBoxListViewPageKey,
  releaseProducerBoxListViewOnUnmount,
  trackProducerBoxListViewed,
} from "@/lib/analytics/producer-box-events";

/**
 * Fires product_list_viewed once when the producer-box page is shown.
 * Releases the dedupe lock on unmount so a client-side revisit can fire again
 * (Strict Mode remount still does not double-fire). No visual output.
 */
export function ProducerBoxesViewTracker({
  productIds,
  producerIds,
  boxCount,
  listId,
}: {
  productIds: string[];
  producerIds: string[];
  boxCount: number;
  listId?: string;
}) {
  const productKey = productIds.join(",");
  const producerKey = producerIds.join(",");
  const resolvedListId = listId?.trim() || PRODUCER_BOX_LIST_ID;
  const pageKey = producerBoxListViewPageKey(resolvedListId);

  useEffect(() => {
    trackProducerBoxListViewed({
      productIds: productKey ? productKey.split(",") : [],
      producerIds: producerKey ? producerKey.split(",") : [],
      boxCount,
      listId: resolvedListId,
      pageKey,
    });
    return () => {
      releaseProducerBoxListViewOnUnmount(pageKey);
    };
  }, [productKey, producerKey, boxCount, resolvedListId, pageKey]);

  return null;
}
