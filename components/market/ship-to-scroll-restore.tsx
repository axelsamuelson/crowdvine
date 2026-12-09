"use client";

import { useLayoutEffect } from "react";

import { restoreShipToScrollPositionOnce } from "@/lib/market/ship-to-scroll";

/** One-shot scroll restore after Ship-to remaps e.g. /vin → /wine. */
export function ShipToScrollRestore() {
  useLayoutEffect(() => {
    restoreShipToScrollPositionOnce();
  }, []);

  return null;
}
