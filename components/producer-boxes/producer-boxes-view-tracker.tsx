"use client";

import { useEffect } from "react";
import { trackProducerBoxListViewed } from "@/lib/analytics/producer-box-events";

/**
 * Fires product_list_viewed once when the producer-box page is shown.
 * No visual output.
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

  useEffect(() => {
    trackProducerBoxListViewed({
      productIds: productKey ? productKey.split(",") : [],
      producerIds: producerKey ? producerKey.split(",") : [],
      boxCount,
      listId,
    });
  }, [productKey, producerKey, boxCount, listId]);

  return null;
}
