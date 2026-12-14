import Image from "next/image";
import {
  featuredImageForProduct,
  PLP_IMAGE_QUALITY,
  resolvePlpImageSrc,
} from "@/lib/shop/plp-image";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

type PackshotBottle = {
  key: string;
  product?: Product;
  alt: string;
};

type Props = {
  title: string;
  region: string | null;
  bottles: readonly PackshotBottle[];
  className?: string;
};

/**
 * C4b card image area: name + region over a tight single-row packshot of all
 * six bottles on #faf5ee. No per-bottle names or prices here.
 */
export function ProducerBoxPackshot({
  title,
  region,
  bottles,
  className,
}: Props) {
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-[#faf5ee]",
        className,
      )}
      data-producer-box-packshot
    >
      <div className="relative z-10 px-3 pb-1 pt-3 md:px-3.5 md:pt-3.5">
        <p className="text-[11px] font-medium uppercase leading-4 tracking-[0.04em] text-foreground md:text-xs md:leading-4">
          {title}
        </p>
        {region ? (
          <p className="mt-0.5 text-[13px] font-normal leading-5 text-muted-foreground">
            {region}
          </p>
        ) : null}
      </div>

      {/* Mobile ~150px packshot so first CTA clears the 390×844 fold; desktop ~170px. */}
      <div className="relative z-0 flex h-[150px] items-end justify-center gap-0 px-2 pb-2 pt-1 md:h-[170px] md:px-2.5 md:pb-2.5 md:pt-2">
        {bottles.map((bottle, index) => {
          const image = bottle.product
            ? featuredImageForProduct(bottle.product)
            : null;
          const src = resolvePlpImageSrc(image?.url);
          const isDefault = src === DEFAULT_WINE_IMAGE_PATH;
          return (
            <div
              key={bottle.key}
              className="relative flex h-full min-w-0 flex-1 items-end justify-center"
            >
              <Image
                src={src}
                alt={bottle.alt}
                width={image?.width || 300}
                height={image?.height || 600}
                sizes="(max-width: 767px) 16vw, (max-width: 1023px) 8vw, 5vw"
                className="max-h-full w-auto max-w-full object-contain object-bottom"
                quality={PLP_IMAGE_QUALITY}
                priority={index < 6}
                loading={index < 6 ? "eager" : "lazy"}
                unoptimized={isDefault}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
