"use client";

import { useMemo, useState } from "react";
import { AddToCartCase } from "@/components/cart/AddToCartCase";
import type { AppLocale } from "@/lib/i18n/locale";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

type Props = {
  boxId: string;
  producerId: string;
  producerName: string;
  locale: AppLocale;
  /** Box slot quantities keyed by wine id. */
  initialQuantities: Record<string, number>;
  /** Wine ids in box order (unique). */
  preferredWineIds: string[];
  /** Direct shipping SEK for one 6-bottle box (same as card). */
  shippingSek: number;
  label: string;
  /** Accessible name, e.g. "Ändra urval i lådan Mas des Mesures". */
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
};

/**
 * Secondary “Ändra urval” control inside the open bottles panel.
 * Opens AddToCartCase in change-selection mode for this producer.
 */
export function ProducerBoxChangeSelection({
  boxId,
  producerId,
  producerName,
  locale,
  initialQuantities,
  preferredWineIds,
  shippingSek,
  label,
  ariaLabel,
  disabled = false,
  className,
}: Props) {
  const [open, setOpen] = useState(false);

  const product = useMemo(
    () =>
      stubProducerProduct({
        boxId,
        producerId,
        producerName,
        locale,
      }),
    [boxId, locale, producerId, producerName],
  );

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        disabled={disabled}
        data-producer-box-change-selection={boxId}
        onClick={() => {
          if (disabled) return;
          setOpen(true);
        }}
        className={cn(
          "mt-4 h-12 w-full rounded-md border border-[#bdbdbd] bg-white px-5",
          "text-[15px] font-medium leading-5 text-[#0a0a0a]",
          "hover:border-[#0a0a0a] hover:bg-[#f0f0f0]",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]",
          "disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        {label}
      </button>
      {open ? (
        <AddToCartCase
          product={product}
          sheetOnly
          initialMixedSheetOpen
          changeSelection={{
            initialQuantities,
            preferredWineIds,
            shippingSek,
            producerLabel: producerName,
          }}
          analyticsSource="list"
          onMixedSheetOpenChange={(next) => {
            if (!next) setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function stubProducerProduct(input: {
  boxId: string;
  producerId: string;
  producerName: string;
  locale: AppLocale;
}): Product & { productType: string } {
  const title =
    input.locale === "en"
      ? `${input.producerName} box`
      : `${input.producerName}-låda`;
  return {
    id: `producer-box-${input.boxId}`,
    title,
    handle: `producer-box-${input.boxId}`,
    productType: "wine",
    description: "",
    descriptionHtml: "",
    producerId: input.producerId,
    producerName: input.producerName,
    producerDisplayName: input.producerName,
    availableForSale: true,
    currencyCode: "SEK",
    featuredImage: {
      url: "",
      altText: title,
      width: 1,
      height: 1,
    },
    images: [],
    priceRange: {
      minVariantPrice: { amount: "0", currencyCode: "SEK" },
      maxVariantPrice: { amount: "0", currencyCode: "SEK" },
    },
    options: [],
    variants: [],
    tags: [],
    seo: { title, description: "" },
  };
}
