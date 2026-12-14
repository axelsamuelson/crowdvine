"use client";

import Image from "next/image";
import { HoverPrefetchLink } from "@/components/ui/hover-prefetch-link";
import { MemberPrice } from "@/components/ui/member-price";
import { PriceViewTracker } from "@/components/analytics/price-view-tracker";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { useTranslations } from "@/lib/hooks/use-translations";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import { producerDisplayName } from "@/lib/producer-display-name";
import {
  featuredImageForProduct,
  PLP_IMAGE_QUALITY,
  resolvePlpImageSrc,
} from "@/lib/shop/plp-image";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

/** next/image sizes for 2-col / 3-col (md) / 6-col (lg+) box grids. */
export const PRODUCER_BOX_TILE_IMAGE_SIZES =
  "(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 17vw";

type Props = {
  product: Product;
  index?: number;
};

/**
 * Compact bottle tile for naturvinslåda grids.
 * Header (name + producer | price) is reserved above the image so text never
 * overlaps the bottle. Names wrap on word boundaries only (max 2 lines), then
 * ellipsis + title attribute — never mid-word breaks.
 */
export function ProducerBoxWineTile({ product, index = 0 }: Props) {
  const { t, context } = useTranslations();
  const paths = useLocalizedPaths();
  const productHref = paths.product(product.handle);
  const listPriceSek = getProductListPriceSek(product);
  const shownProducerName = producerDisplayName({
    name: product.producerName,
    display_name: product.producerDisplayName,
  });
  const imageToShow = featuredImageForProduct(product);
  const imageUrl = resolvePlpImageSrc(imageToShow?.url);
  const isDefaultWine = imageUrl === DEFAULT_WINE_IMAGE_PATH;
  const isAboveFold = index < 6;
  const amount = product.priceRange.minVariantPrice.amount;
  const currencyCode = product.priceRange.minVariantPrice.currencyCode;

  return (
    <div
      className={cn(
        "relative z-10 flex w-full flex-col aspect-[3/4] bg-[#faf5ee] md:aspect-square",
      )}
      data-producer-box-wine-tile={product.id}
    >
      {/* Reserved header — name/producer/price never overlay the bottle. */}
      <div className="relative z-10 shrink-0 px-1.5 pb-1 pt-1.5 md:px-2 md:pb-1.5 md:pt-2">
        <div className="flex w-full items-start gap-2">
          <div className="min-w-0 flex-1 overflow-hidden">
            <p
              lang={context.locale}
              title={product.title}
              className={cn(
                "line-clamp-2 break-normal text-[8px] font-semibold uppercase leading-tight",
                "md:text-[10px] lg:text-[9px] xl:text-[10px]",
              )}
              style={{ overflowWrap: "normal", wordBreak: "normal" }}
            >
              {product.title}
            </p>
            {shownProducerName ? (
              <p
                title={shownProducerName}
                className="mt-0.5 line-clamp-1 break-normal text-[7px] font-normal leading-tight text-muted-foreground md:text-[9px] lg:text-[8px]"
                style={{ overflowWrap: "normal", wordBreak: "normal" }}
              >
                {shownProducerName}
              </p>
            ) : null}
          </div>
          <PriceViewTracker
            productId={product.id}
            productName={product.title}
            source="list"
            listPrice={
              listPriceSek ?? (Number(amount) || undefined)
            }
            currency={currencyCode}
            className="w-[4.25rem] shrink-0 text-right md:w-[4.75rem] lg:w-[4.25rem]"
          >
            <MemberPrice
              amount={amount}
              currencyCode={currencyCode}
              basePriceSek={listPriceSek ?? undefined}
              className="whitespace-nowrap text-[9px] font-semibold normal-case tabular-nums md:text-[11px] lg:text-[10px] xl:text-[11px]"
              showBadge={false}
              compactOnMobile
            />
          </PriceViewTracker>
        </div>
      </div>

      <HoverPrefetchLink
        href={productHref}
        className="relative min-h-0 flex-1 focus-visible:outline-none"
        aria-label={t("shop.viewProductAria", {
          title: product.title,
          price: `${amount} ${currencyCode}`,
        })}
      >
        <span className="absolute inset-0 flex items-center justify-center p-2 md:p-3 lg:p-2">
          <Image
            src={imageUrl}
            alt={imageToShow?.altText || product.title}
            width={imageToShow?.width || 600}
            height={imageToShow?.height || 600}
            sizes={PRODUCER_BOX_TILE_IMAGE_SIZES}
            className="max-h-full max-w-full object-contain"
            quality={PLP_IMAGE_QUALITY}
            priority={isAboveFold}
            loading={isAboveFold ? "eager" : "lazy"}
            fetchPriority={index < 2 ? "high" : isAboveFold ? "auto" : "low"}
            placeholder={imageToShow?.thumbhash ? "blur" : undefined}
            blurDataURL={imageToShow?.thumbhash}
            unoptimized={isDefaultWine}
          />
        </span>
      </HoverPrefetchLink>
    </div>
  );
}
