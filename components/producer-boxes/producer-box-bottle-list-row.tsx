import Image from "next/image";
import Link from "next/link";
import { ApproxShipToPrice } from "@/components/product/approx-ship-to-price";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import type { AppLocale } from "@/lib/i18n/locale";
import { productPublicPath } from "@/lib/i18n/localized-routes";
import {
  featuredImageForProduct,
  PLP_IMAGE_QUALITY,
  resolvePlpImageSrc,
} from "@/lib/shop/plp-image";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

type Props = {
  product: Product;
  title: string;
  typeLabel: string | null;
  priceSek: number;
  priceLabel: string;
  locale: AppLocale;
  className?: string;
};

/**
 * One bottle in the open “Se flaskorna” panel: thumb + name/type + price,
 * styled like the card detail rows (Innehåll / Per flaska / Totalt).
 */
export function ProducerBoxBottleListRow({
  product,
  title,
  typeLabel,
  priceSek,
  priceLabel,
  locale,
  className,
}: Props) {
  const href = productPublicPath(product.handle, locale);
  const image = featuredImageForProduct(product);
  const src = resolvePlpImageSrc(image?.url);
  const isDefault = src === DEFAULT_WINE_IMAGE_PATH;

  return (
    <div
      className={cn(
        "flex items-start gap-3 border-b border-[#bdbdbd] py-2",
        className,
      )}
      data-producer-box-bottle-row={product.id}
    >
      <Link
        href={href}
        className="relative h-8 w-8 shrink-0 overflow-hidden bg-[#faf5ee]"
        aria-hidden
        tabIndex={-1}
      >
        <Image
          src={src}
          alt=""
          fill
          sizes="32px"
          className="object-contain object-center"
          quality={PLP_IMAGE_QUALITY}
          unoptimized={isDefault}
        />
      </Link>

      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className="text-[13px] font-normal leading-5 text-foreground underline-offset-4 hover:underline"
        >
          {title}
        </Link>
        {typeLabel ? (
          <p className="text-[13px] font-normal leading-5 text-muted-foreground">
            {typeLabel}
          </p>
        ) : null}
      </div>

      <p className="shrink-0 text-sm font-normal leading-5 text-foreground tabular-nums">
        <ApproxShipToPrice sek={priceSek}>{priceLabel}</ApproxShipToPrice>
      </p>
    </div>
  );
}

export function ProducerBoxBottleListMissingRow({
  label,
  note,
}: {
  label: string;
  note: string | null;
}) {
  return (
    <div
      className="flex items-start gap-3 border-b border-[#bdbdbd] py-2"
      data-producer-box-bottle-row-missing
    >
      <div className="h-8 w-8 shrink-0 bg-[#faf5ee]" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-normal leading-5 text-foreground">
          {label}
        </p>
        {note ? (
          <p className="text-[13px] font-normal leading-5 text-muted-foreground">
            {note}
          </p>
        ) : null}
      </div>
    </div>
  );
}
