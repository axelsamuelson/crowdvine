"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  useProductImages,
  useSelectedVariant,
} from "@/components/products/variant-selector";
import { Product } from "@/lib/shopify/types";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import { useTranslations } from "@/lib/hooks/use-translations";
import { cn } from "@/lib/utils";

export const DesktopGallery = ({ product }: { product: Product }) => {
  const selectedVariant = useSelectedVariant(product);
  const images = useProductImages(product, selectedVariant?.selectedOptions);
  const zoomTracked = useRef(false);
  const isDirtywineSite = useB2BModeServerHint();
  const { t } = useTranslations();
  const [index, setIndex] = useState(0);
  const plateRef = useRef<HTMLDivElement>(null);

  const validImages = (images || []).filter((image) => image && image.url);
  const total = validImages.length;
  const multi = total > 1;

  const goPrev = useCallback(() => {
    if (!multi) return;
    setIndex((i) => (i - 1 + total) % total);
  }, [multi, total]);

  const goNext = useCallback(() => {
    if (!multi) return;
    setIndex((i) => (i + 1) % total);
  }, [multi, total]);

  useEffect(() => {
    setIndex(0);
  }, [product.id, selectedVariant?.id]);

  useEffect(() => {
    if (!multi || isDirtywineSite) return;
    const el = plateRef.current;
    if (!el) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        goNext();
      }
    };

    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, [multi, isDirtywineSite, goPrev, goNext]);

  if (total === 0) {
    return null;
  }

  const trackZoom = (imageIndex: number) => {
    if (zoomTracked.current) return;
    zoomTracked.current = true;
    void AnalyticsTracker.trackEvent({
      eventType: "image_zoomed",
      eventCategory: "engagement",
      metadata: {
        productId: product.id,
        imageIndex,
      },
    });
  };

  // Dirty Wine: keep vertical stack (no cream carousel chrome).
  if (isDirtywineSite) {
    return (
      <>
        {validImages.map((image, idx) => (
          <Image
            key={`${image.url}-${image.selectedOptions?.map((o) => `${o.name},${o.value}`).join("-") || image.id || image.url}`}
            style={{
              aspectRatio: `${image.width} / ${image.height}`,
            }}
            src={image.url}
            alt={image.altText || product.title}
            width={image.width || 600}
            height={image.height || 600}
            sizes="(max-width: 1200px) 50vw, 600px"
            priority={idx === 0}
            className="w-full cursor-zoom-in object-contain object-center"
            quality={idx === 0 ? 80 : 75}
            onClick={() => trackZoom(idx)}
          />
        ))}
      </>
    );
  }

  const current = validImages[index]!;

  return (
    <div
      ref={plateRef}
      className="relative flex h-full w-full items-center justify-center outline-none"
      tabIndex={multi ? 0 : undefined}
      role={multi ? "group" : undefined}
      aria-roledescription={multi ? "carousel" : undefined}
      aria-label={
        multi
          ? t("product.pdp.galleryLabel", {
              current: index + 1,
              total,
            })
          : undefined
      }
      data-testid="pdp-desktop-gallery"
      data-gallery-index={index}
      data-gallery-count={total}
    >
      <Image
        key={`${current.url}-${index}`}
        src={current.url}
        alt={current.altText || product.title}
        width={current.width || 600}
        height={current.height || 600}
        sizes="(max-width: 1200px) 50vw, 600px"
        priority={index === 0}
        className="h-full w-full cursor-zoom-in object-contain object-center p-0"
        quality={index === 0 ? 80 : 75}
        onClick={() => trackZoom(index)}
      />

      {multi ? (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label={t("product.pdp.galleryPrevious")}
            data-testid="pdp-gallery-prev"
            className={cn(
              "absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center",
              "rounded-full border border-black/10 bg-white/85 text-neutral-900 backdrop-blur-sm",
              "hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
            )}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={t("product.pdp.galleryNext")}
            data-testid="pdp-gallery-next"
            className={cn(
              "absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center",
              "rounded-full border border-black/10 bg-white/85 text-neutral-900 backdrop-blur-sm",
              "hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
            )}
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <div
            className={cn(
              "pointer-events-none absolute bottom-4 right-4 z-10",
              "rounded-full border border-black/10 bg-white/90 px-2.5 py-1",
              "text-[11px] font-medium tracking-[0.06em] tabular-nums text-neutral-900",
              "backdrop-blur-sm",
            )}
            data-testid="pdp-gallery-counter"
            aria-live="polite"
          >
            {index + 1}/{total}
          </div>
        </>
      ) : null}
    </div>
  );
};
