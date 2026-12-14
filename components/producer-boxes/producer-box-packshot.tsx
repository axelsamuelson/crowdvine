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
 * C4b card image area: name + region above a tight single-row packshot.
 * Square packshot assets are shown in a tall frame with object-cover center
 * so the bottle fills ~95% of the row height (sides of the 1:1 image crop).
 *
 * Mobile row height is capped (178px) so the first-card CTA stays above the
 * 390×844 fold (CTA bottom ≤ 834) even when the profile wraps. Desktop ~170px.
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

      {/*
        Tall frames + object-cover: square assets crop left/right, bottle fills height.
        Mobile 178px: profile may wrap to two nowrap lines at 390; keeps
        first CTA bottom ≤ 834 on 390×844. Desktop ~170px as in mockup.
      */}
      <div
        className="relative z-0 flex h-[178px] items-stretch justify-center gap-0 px-1.5 pb-2 pt-0 md:h-[170px] md:px-2 md:pb-2.5"
        data-producer-box-packshot-row
      >
        {bottles.map((bottle, index) => {
          const image = bottle.product
            ? featuredImageForProduct(bottle.product)
            : null;
          const src = resolvePlpImageSrc(image?.url);
          const isDefault = src === DEFAULT_WINE_IMAGE_PATH;
          return (
            <div
              key={bottle.key}
              className="relative h-full min-w-0 flex-1 overflow-hidden"
              data-producer-box-packshot-bottle
            >
              <Image
                src={src}
                alt={bottle.alt}
                fill
                sizes="(max-width: 767px) 16vw, (max-width: 1023px) 8vw, 5vw"
                className="object-cover object-center"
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
