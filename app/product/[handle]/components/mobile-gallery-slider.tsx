"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import { Product } from "@/lib/shopify/types";
import {
  useProductImages,
  useSelectedVariant,
} from "@/components/products/variant-selector";
import { cn } from "@/lib/utils";

interface MobileGallerySliderProps {
  product: Product;
}

export function MobileGallerySlider({ product }: MobileGallerySliderProps) {
  const selectedVariant = useSelectedVariant(product);
  const images = useProductImages(product, selectedVariant?.selectedOptions);

  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    dragFree: false,
    loop: false,
  });
  const [selectedIndex, setSelectedIndex] = useState(0);

  const onInit = useCallback(() => {
    // Initialize carousel
  }, []);

  const onSelect = useCallback((emblaApi: { selectedScrollSnap: () => number }) => {
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, []);

  useEffect(() => {
    if (!emblaApi) return;

    onInit();
    onSelect(emblaApi);
    emblaApi.on("reInit", onInit);
    emblaApi.on("select", onSelect);
  }, [emblaApi, onInit, onSelect]);

  const validImages = images.filter((image) => image && image.url);
  const totalImages = validImages.length;

  if (totalImages === 0) return null;

  return (
    <div
      className="relative w-full bg-[#faf5ee]"
      style={{ clipPath: "inset(0)" }}
      data-testid="pdp-mobile-gallery"
      data-gallery-count={totalImages}
    >
      {/* Flush under fixed header (56px / --top-spacing); no extra 12px gray strip */}
      <div
        className="w-full pt-[var(--top-spacing)]"
        data-testid="pdp-mobile-gallery-plate"
      >
        <div
          className="relative aspect-square w-full max-h-[60vh] overflow-hidden"
          ref={emblaRef}
          style={{ overflow: "clip" }}
        >
          <div className="flex h-full">
            {validImages.map((image, index) => (
              <div
                key={`${image.url}-${image.selectedOptions?.map((o, idx) => `${o.name},${o.value}`).join("-") || index}`}
                className="relative h-full w-full min-w-0 flex-shrink-0"
              >
                <Image
                  src={image.url}
                  alt={image.altText || product.title}
                  width={image.width || 600}
                  height={image.height || 600}
                  className={cn(
                    "h-full w-full object-contain object-center p-0",
                  )}
                  sizes="100vw"
                  quality={index === 0 ? 80 : 75}
                  priority={index === 0}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {totalImages > 1 ? (
        <div
          className={cn(
            "pointer-events-none absolute bottom-3 right-3 z-10",
            "rounded-full border border-black/10 bg-white/90 px-2.5 py-1",
            "text-[11px] font-medium tracking-[0.06em] tabular-nums text-neutral-900",
            "backdrop-blur-sm",
          )}
          data-testid="pdp-gallery-counter"
          aria-live="polite"
        >
          {selectedIndex + 1}/{totalImages}
        </div>
      ) : null}
    </div>
  );
}
