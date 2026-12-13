"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Product } from "@/lib/shopify/types";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";

const AddToCartCase = dynamic(
  () => import("./AddToCartCase").then((m) => m.AddToCartCase),
  {
    loading: () => (
      <div className="h-12 w-full animate-pulse rounded-md bg-muted" aria-hidden />
    ),
  },
);

const AddToCartWithSource = dynamic(
  () =>
    import("./add-to-cart-with-source").then((m) => m.AddToCartWithSource),
  {
    loading: () => (
      <div className="h-12 w-full animate-pulse rounded-md bg-muted" aria-hidden />
    ),
  },
);

interface AddToCartConditionalProps {
  product: Product;
  className?: string;
  /** Renders live UI but blocks cart mutations (dev PDP preview). */
  previewDisabled?: boolean;
  /** Rendered beside the B2C Add case CTA. */
  ctaAside?: ReactNode;
  /** Beside ×6 segments (overrides the default (?) help). */
  segmentsAside?: ReactNode;
  /**
   * Show the (?) case-help trigger beside ×6 segments.
   * PDP passes `false`; other callers keep the default (`true`).
   */
  showHelpTrigger?: boolean;
  /** D5c: segments above CTA. */
  segmentsFirst?: boolean;
}

/**
 * Conditionally renders AddToCartWithSource (B2B) or AddToCartCase (B2C)
 * based on whether we're on dirtywine.se (B2B) or pactwines.com (B2C).
 * Both CTAs pull motion/react — deferred so PDP hydration stays lighter.
 */
export function AddToCartConditional({
  product,
  className,
  previewDisabled = false,
  ctaAside,
  segmentsAside,
  showHelpTrigger = true,
  segmentsFirst = false,
}: AddToCartConditionalProps) {
  const isB2B = useB2BPriceMode();

  if (isB2B) {
    return (
      <AddToCartWithSource
        product={product}
        className={className}
        previewDisabled={previewDisabled}
      />
    );
  }

  return (
    <AddToCartCase
      product={product}
      className={className}
      previewDisabled={previewDisabled}
      ctaAside={ctaAside}
      segmentsAside={segmentsAside}
      showHelpTrigger={showHelpTrigger}
      segmentsFirst={segmentsFirst}
      analyticsSource="product"
    />
  );
}
