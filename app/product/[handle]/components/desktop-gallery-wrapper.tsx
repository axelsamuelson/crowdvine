"use client";

import { ReactNode } from "react";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import { cn } from "@/lib/utils";

interface DesktopGalleryWrapperProps {
  children: ReactNode;
}

/**
 * Desktop/tablet PDP wine image column (≥768).
 * PACT §9b: sticky full-viewport plate under the header, cream edge-to-edge.
 * Dirty Wine keeps a simpler scrollable column (no cream plate).
 */
export function DesktopGalleryWrapper({ children }: DesktopGalleryWrapperProps) {
  const isDirtywineSite = useB2BModeServerHint();

  if (isDirtywineSite) {
    return (
      <div
        className={cn(
          "relative col-span-7 col-start-6 hidden w-full overflow-y-auto md:block",
          "2xl:col-span-8 2xl:col-start-5",
        )}
        style={{ touchAction: "pan-y", overscrollBehavior: "auto" }}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        // col 6–12 (7/12); ≥1536 col 5–12 (8/12). Stretch with the buy column
        // so sticky can travel until the product block ends (above ProducerBand).
        "relative col-span-7 col-start-6 hidden w-full self-stretch md:block",
        "2xl:col-span-8 2xl:col-start-5",
        // Cream meets the opaque header — no muted gray strip above the plate.
        "bg-[#faf5ee] pt-[var(--top-spacing)]",
      )}
      data-testid="pdp-desktop-gallery-column"
    >
      <div
        data-testid="pdp-wine-gallery-plate"
        className={cn(
          "sticky top-[var(--top-spacing)] h-[calc(100vh-var(--top-spacing))] max-h-[calc(100vh-var(--top-spacing))]",
          "rounded-none bg-[#faf5ee]",
        )}
      >
        {children}
      </div>
    </div>
  );
}
