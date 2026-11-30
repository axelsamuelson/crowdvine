"use client";

import { CartItem } from "@/lib/shopify/types";
import { DEFAULT_OPTION, DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import { createUrl, getColorHex } from "@/lib/utils";
import Link from "next/link";
import { DeleteItemButton } from "./delete-item-button";
import { EditItemQuantityButton } from "./edit-item-quantity-button";
import { cartLineB2bLineTotalExclVat } from "@/lib/b2b/inquiry-price-math";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { useDisplayMoney } from "@/lib/hooks/use-display-money";
import { formatCartLinePrice } from "@/lib/shopping-context/format";
import { ApproxShipToPrice } from "@/components/product/approx-ship-to-price";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { ColorSwatch } from "@/components/ui/color-picker";
import { useProductImages } from "../products/variant-selector";
import { Warehouse } from "lucide-react";
import { BoostBadge } from "@/components/producer/boost-badge";
import { producerDisplayName } from "@/lib/producer-display-name";
import { B2B_PRODUCER_ORDERS_ENABLED } from "@/lib/b2b/flags";
import { resolveWineImageSrc } from "@/lib/cart/wine-image-url";
import { localizeCartDiscountLabel } from "@/lib/cart/discount-label";
import { formatPackingSourceCustomerLabel } from "@/lib/cart/packing-source-display";

type MerchandiseSearchParams = {
  [key: string]: string;
};

interface CartItemProps {
  item: CartItem;
  onCloseCart: () => void;
}

export function CartItemCard({ item, onCloseCart }: CartItemProps) {
  const { locale } = useDisplayMoney();
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const showExclVat = useB2BPriceMode();
  const merchandiseSearchParams = {} as MerchandiseSearchParams;
  const amount = parseFloat(item.cost.totalAmount.amount);
  const displayAmount = showExclVat
    ? cartLineB2bLineTotalExclVat(item.merchandise.product ?? {}, item.quantity)
    : amount;

  item.merchandise.selectedOptions.forEach(({ name, value }) => {
    if (value !== DEFAULT_OPTION) {
      merchandiseSearchParams[name.toLowerCase()] = value.toLowerCase();
    }
  });

  const merchandiseUrl = createUrl(
    paths.product(item.merchandise.product.handle),
    new URLSearchParams(merchandiseSearchParams),
  );

  // Find color option if it exists
  const colorOption = item.merchandise.selectedOptions.find(
    (option) => option.name.toLowerCase() === "color",
  );

  const imgs = useProductImages(
    item.merchandise.product,
    item.merchandise.selectedOptions,
  );

  const [renderImage] = imgs;
  const imageSrc = resolveWineImageSrc(
    renderImage?.url ?? item.merchandise.product.featuredImage?.url,
  );
  const imageAlt =
    renderImage?.altText ||
    item.merchandise.product.featuredImage?.altText ||
    item.merchandise.product.title;

  return (
    <div
      className="cart-item bg-popover rounded-lg px-2 py-1"
      data-cart-item
    >
      <div className="flex flex-row gap-6">
        <div className="relative size-[120px] overflow-hidden rounded-sm shrink-0">
          {/* Same resolver/fallback as checkout — never leave "Ingen bild". */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="size-full object-cover"
            width={240}
            height={240}
            alt={imageAlt}
            src={imageSrc}
            onError={(e) => {
              const el = e.currentTarget;
              if (el.dataset.fallback === "1") return;
              el.dataset.fallback = "1";
              el.src = DEFAULT_WINE_IMAGE_PATH;
            }}
          />

          {/* Color pill overlay */}
          {colorOption && (
            <div className="flex absolute bottom-1 left-1">
              <ColorSwatch
                color={(() => {
                  const color = getColorHex(colorOption.value);
                  return Array.isArray(color)
                    ? [
                        { name: colorOption.value, value: color[0] },
                        { name: colorOption.value, value: color[1] },
                      ]
                    : { name: colorOption.value, value: color };
                })()}
                isSelected={false}
                onColorChange={() => {}} // No-op since this is just for display
                size="sm"
                atLeastOneColorSelected={false}
              />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 2xl:gap-3 flex-1">
          <Link
            href={merchandiseUrl}
            onClick={onCloseCart}
            className="z-30 flex flex-col justify-center"
            prefetch
          >
            <span className="2xl:text-lg font-semibold">
              {item.merchandise.product.title}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const st = String(
                  item.merchandise.product.sourceType ?? "producer",
                )
                  .trim()
                  .toLowerCase();
                const isWholesaler =
                  st === "wholesaler" || st === "wholesale";
                const label = isWholesaler
                  ? formatPackingSourceCustomerLabel({
                      kind: "wholesaler",
                      regions: item.merchandise.product.region
                        ? [item.merchandise.product.region]
                        : [],
                      locale: locale === "en" ? "en" : "sv",
                    })
                  : producerDisplayName({
                      name: item.merchandise.product.producerName,
                      display_name:
                        item.merchandise.product.producerDisplayName,
                    });
                return label ? (
                  <span className="text-sm text-muted-foreground">{label}</span>
                ) : null;
              })()}
              {item.merchandise.product.producerBoostActive === true ? (
                <BoostBadge />
              ) : null}
              {item.source === "warehouse" ? (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                  <Warehouse className="w-3 h-3" />
                  <span>{t("product.warehouse")}</span>
                </span>
              ) : null}
            </div>
          </Link>
          {showExclVat &&
          !B2B_PRODUCER_ORDERS_ENABLED &&
          item.source === "producer" ? (
            <p className="text-sm text-amber-800">{t("cart.producerOrdersPaused")}</p>
          ) : null}
          <div className="flex flex-col">
            <span className="2xl:text-lg font-semibold">
              <ApproxShipToPrice sek={displayAmount}>
                {formatCartLinePrice(
                  displayAmount,
                  item.cost.totalAmount.currencyCode,
                  locale,
                )}
              </ApproxShipToPrice>
            </span>
            {item.discountLabel ? (
              <span className="inline-flex items-center text-xs px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-medium w-fit">
                {localizeCartDiscountLabel(item.discountLabel, locale) ??
                  item.discountLabel}
              </span>
            ) : null}
            {showExclVat && (
              <span className="text-[10px] font-normal text-muted-foreground">
                {t("common.exclVat")}
              </span>
            )}
          </div>
          <div className="flex justify-between items-end mt-auto">
            <div className="flex h-8 flex-row items-center rounded-md border border-neutral-200">
              <EditItemQuantityButton item={item} type="minus" />
              <span className="w-8 text-center text-sm">{item.quantity}</span>
              <EditItemQuantityButton item={item} type="plus" />
            </div>
            <DeleteItemButton item={item} />
          </div>
        </div>
      </div>
    </div>
  );
}
