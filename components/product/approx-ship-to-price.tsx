"use client";

import { useEffect, useState, type ReactNode } from "react";

import { formatShipToLocalPrice } from "@/lib/market/approx-ship-to-price";
import { effectiveShipToCountry } from "@/lib/market/ship-to-client";

/**
 * Server HTML is the SEK child. After hydration, a non-SE Ship to swaps in
 * the local amount as the main price (no SEK parenthesis beside it).
 */
export function ApproxShipToPrice({
  sek,
  children,
}: {
  sek: number;
  children: ReactNode;
}) {
  const [local, setLocal] = useState<string | null>(null);

  useEffect(() => {
    setLocal(formatShipToLocalPrice(sek, effectiveShipToCountry()));
  }, [sek]);

  if (!local) return <>{children}</>;

  return (
    <span data-ship-to-price suppressHydrationWarning>
      {local}
    </span>
  );
}
