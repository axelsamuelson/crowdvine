import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { ShopBreadcrumb } from "@/app/vin/components/shop-breadcrumb";
import { ProducerBoxBottlesDisclosure } from "@/components/producer-boxes/producer-box-bottles-disclosure";
import { ProducerBoxCardC4b } from "@/components/producer-boxes/producer-box-card-c4b";
import { ProducerBoxesFaq } from "@/components/producer-boxes/producer-boxes-faq";
import { ProducerBoxPackshot } from "@/components/producer-boxes/producer-box-packshot";
import {
  ProducerBoxesStickyBuyBar,
  type ProducerBoxStickyEntry,
} from "@/components/producer-boxes/producer-boxes-sticky-buy-bar";
import { ProducerBoxWineTile } from "@/components/producer-boxes/producer-box-wine-tile";
import { ProducerBoxesViewTracker } from "@/components/producer-boxes/producer-boxes-view-tracker";
import type { ProducerBoxAnalyticsLine } from "@/lib/analytics/producer-box-events";
import { PRODUCER_BOX_LIST_ID } from "@/lib/analytics/producer-box-events";
import { GEO_COUNTRY_COOKIE } from "@/lib/analytics/visitor-identity";
import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { SHIP_TO_COOKIE } from "@/lib/checkout/ship-to-gate";
import {
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import { fetchProductsData } from "@/lib/crowdvine/products-data";
import { loadCustomerShippingRates } from "@/lib/customer-shipping-quote-server";
import type { AppLocale } from "@/lib/i18n/locale";
import { producerShopPagePath } from "@/lib/i18n/producer-shop-page";
import { mapProductDataToShopProducts } from "@/lib/map-product-data-to-shop-product";
import { normalizeCountryCode } from "@/lib/market/country-registry";
import { producerBoxProfileCountsLine } from "@/lib/producer-boxes/contents-line";
import {
  PRODUCER_BOX_BOTTLE_COUNT,
  PRODUCER_BOXES_COPY,
  PRODUCER_BOXES_FAQ,
  PRODUCER_BOXES_INTRO_LINKS,
  PRODUCER_BOXES_PUBLISHED,
  producerBoxesIntro,
  type ProducerBoxTextLink,
} from "@/lib/producer-boxes/config";
import { resolveProducerBoxDirectDisplay } from "@/lib/producer-boxes/direct-display-pricing";
import { loadResolvedProducerBoxes } from "@/lib/producer-boxes/load";
import {
  batchAddItems,
  type ResolvedProducerBox,
  type ResolvedProducerBoxWine,
} from "@/lib/producer-boxes/match";
import { buildProducerBoxesJsonLd } from "@/lib/producer-boxes/metadata";
import { formatMoney } from "@/lib/shopping-context/format";
import type { Product } from "@/lib/shopify/types";
import { wineDisplayTitle } from "@/lib/wine-display-title";

function analyticsLinesForBox(
  box: ResolvedProducerBox,
  markupPercent: number,
): ProducerBoxAnalyticsLine[] | null {
  if (!box.purchasable) return null;
  const lines = box.slots.map((slot) => {
    const catalogTitle =
      slot.wineName && slot.vintage
        ? wineDisplayTitle(slot.wineName, slot.vintage)
        : (slot.wineName ?? slot.wineId);
    const catalogSek =
      slot.priceCents != null && Number.isFinite(slot.priceCents)
        ? b2cWholeKronorFromOre(Number(slot.priceCents))
        : 0;
    const unitSek = directBoxUnitPriceSek(catalogSek, markupPercent);
    return {
      productId: slot.wineId,
      productName: catalogTitle,
      quantity: slot.quantity,
      list_price: unitSek,
      unit_price: unitSek,
    };
  });
  if (lines.some((line) => !line.productId || line.quantity < 1)) return null;
  return lines;
}

function slotNote(
  slot: ResolvedProducerBoxWine,
  copy: {
    missing: string;
    unpublished: string;
    notForSale: string;
    wrongProducer: string;
  },
): string | null {
  if (slot.status === "missing" || slot.status === "producer_missing")
    return copy.missing;
  if (slot.status === "unpublished") return copy.unpublished;
  if (slot.status === "not_for_sale") return copy.notForSale;
  if (slot.status === "producer_mismatch") return copy.wrongProducer;
  return null;
}

/**
 * Expanded bottle tile: Direct unit×qty via the same whole-kronor → markup
 * path as checkout (`b2cWholeKronorFromOre` + `directBoxUnitPriceSek`).
 */
function boxCardProduct(
  product: Product,
  slot: ResolvedProducerBoxWine,
  markupPercent: number,
): Product {
  const catalogTitle =
    slot.wineName && slot.vintage
      ? wineDisplayTitle(slot.wineName, slot.vintage)
      : product.title;
  const title =
    slot.quantity > 1 ? `${slot.quantity} x ${catalogTitle}` : catalogTitle;
  const withAlt = <T extends { altText?: string }>(image: T): T => ({
    ...image,
    altText: catalogTitle,
  });

  const catalogUnitSek =
    slot.priceCents != null && Number.isFinite(slot.priceCents)
      ? b2cWholeKronorFromOre(Number(slot.priceCents))
      : Number(product.priceRange?.minVariantPrice?.amount ?? 0);
  const unitSek = directBoxUnitPriceSek(catalogUnitSek, markupPercent);
  const qty = Math.max(1, Math.floor(slot.quantity) || 1);
  const lineSek = unitSek * qty;
  const amount = String(lineSek);
  const currencyCode =
    product.priceRange?.minVariantPrice?.currencyCode ?? "SEK";

  return {
    ...product,
    title,
    featuredImage: product.featuredImage
      ? withAlt(product.featuredImage)
      : product.featuredImage,
    images: product.images.map((image) => withAlt(image)),
    priceRange: {
      ...product.priceRange,
      minVariantPrice: { amount, currencyCode },
      maxVariantPrice: {
        ...(product.priceRange?.maxVariantPrice ?? {
          amount,
          currencyCode,
        }),
        amount,
        currencyCode,
      },
    },
    priceBreakdown: product.priceBreakdown
      ? {
          ...product.priceBreakdown,
          basePriceCents: Math.round(lineSek * 100),
        }
      : {
          costAmount: 0,
          exchangeRate: 1,
          alcoholTaxCents: 0,
          marginPercentage: 0,
          basePriceCents: Math.round(lineSek * 100),
        },
  };
}

/** Same formatter as EN/SV PLP/PDP (`formatMoney` → "1 131 SEK" / "1 131 kr"). */
function formatPageMoney(amount: number, locale: AppLocale): string {
  return formatMoney(amount, "SEK", locale, { round: "round" });
}

function LinkedCopy({
  text,
  links,
}: {
  text: string;
  links: readonly ProducerBoxTextLink[];
}) {
  const nodes: ReactNode[] = [];
  let rest = text;
  links.forEach((link, index) => {
    const at = rest.indexOf(link.phrase);
    if (at < 0) return;
    if (at > 0) nodes.push(rest.slice(0, at));
    nodes.push(
      <Link
        key={`${link.href}-${index}`}
        href={link.href}
        className="text-foreground underline underline-offset-4"
      >
        {link.phrase}
      </Link>,
    );
    rest = rest.slice(at + link.phrase.length);
  });
  if (rest) nodes.push(rest);
  return <>{nodes}</>;
}

function MissingBoxWine({
  label,
  note,
}: {
  label: string;
  note: string | null;
}) {
  return (
    <div className="relative z-10 w-full aspect-[3/4] bg-[#faf5ee] md:aspect-square">
      <div className="absolute inset-0 p-1.5 md:p-2">
        <p
          title={label}
          className="line-clamp-2 text-[8px] font-semibold uppercase leading-tight md:text-[10px] lg:text-[9px]"
        >
          {label}
        </p>
        {note ? (
          <p className="mt-1 text-[7px] uppercase text-muted-foreground md:text-[9px]">
            {note}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Prefer producers.subregion, else region — both from DB only. */
function regionFromBox(box: ResolvedProducerBox): string | null {
  const sub = box.producerSubregion?.trim();
  if (sub) return sub;
  const region = box.producerRegion?.trim();
  return region || null;
}

export async function ProducerBoxesPage({ locale }: { locale: AppLocale }) {
  const copy = PRODUCER_BOXES_COPY[locale];
  const jar = await cookies();
  const shipTo =
    normalizeCountryCode(jar.get(SHIP_TO_COOKIE)?.value) ??
    normalizeCountryCode(jar.get(GEO_COUNTRY_COOKIE)?.value) ??
    "SE";
  const intro = producerBoxesIntro(locale, shipTo);
  const [loaded, rates] = await Promise.all([
    loadResolvedProducerBoxes(),
    loadCustomerShippingRates(),
  ]);
  const markupPercent = getDirectBoxPriceMarkupPercent();
  const jsonLd = buildProducerBoxesJsonLd(locale, loaded.boxes);
  const wineIds = loaded.boxes.flatMap((box) =>
    box.slots.flatMap((slot) => (slot.wineId ? [slot.wineId] : [])),
  );
  const products = wineIds.length
    ? mapProductDataToShopProducts(
        await fetchProductsData({
          ids: wineIds,
          isB2BSite: false,
        }),
      )
    : [];
  const productById = new Map(products.map((product) => [product.id, product]));
  let imageIndex = 0;
  const listProductIds = [
    ...new Set(
      loaded.boxes.flatMap((box) =>
        box.slots.map((slot) => slot.wineId).filter(Boolean),
      ),
    ),
  ];
  const listProducerIds = [
    ...new Set(
      loaded.boxes
        .map((box) => box.producerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const displays = loaded.boxes.map((box) =>
    resolveProducerBoxDirectDisplay({
      slots: box.slots,
      countryCode: shipTo,
      rates,
      locale,
      markupPercent,
    }),
  );

  const stickyBoxes: ProducerBoxStickyEntry[] = loaded.boxes.map((box, i) => {
    const display = displays[i];
    const totalLabel =
      display?.totalSek != null
        ? copy.totalInclShipping.replace(
            "{total}",
            formatPageMoney(display.totalSek, locale),
          )
        : null;
    return {
      boxId: box.definition.id,
      name: box.definition.name[locale],
      totalLabel,
      shippingFallbackLabel: copy.shippingInCheckout,
      items: batchAddItems(box),
      analyticsLines: analyticsLinesForBox(box, markupPercent),
      purchasable: box.purchasable,
    };
  });

  const trustItems = [copy.trustHome, copy.trustWithdrawal, copy.trustSeller];
  const boxCountLabel = copy.boxCount.replace(
    "{count}",
    String(loaded.boxes.length),
  );

  return (
    <>
      <ProducerBoxesViewTracker
        productIds={listProductIds}
        producerIds={listProducerIds}
        boxCount={loaded.boxes.length}
        listId={PRODUCER_BOX_LIST_ID}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd.breadcrumb) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd.collection) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd.faq) }}
      />
      {/* pt-4 = 16px under header on mobile; md:pt-6 = 24px desktop */}
      <div className="p-sides pb-8 pt-4 md:pt-6">
        <div className="mb-3 max-w-2xl md:mb-6">
          {!PRODUCER_BOXES_PUBLISHED ? (
            <p className="mb-4 text-sm text-muted-foreground">{copy.draft}</p>
          ) : null}

          <ShopBreadcrumb
            collections={[]}
            breadcrumbLabel={copy.breadcrumb}
            className="mb-1.5 md:mb-3"
          />

          <h1 className="text-[1.75rem] font-medium leading-8 tracking-[-0.02em] text-[#0a0a0a] md:text-[1.875rem] md:leading-9">
            {copy.h1}
          </h1>

          <p className="mt-2 max-w-2xl text-[15px] font-normal leading-6 text-[#0a0a0a] md:mt-3 md:text-base md:leading-[1.625rem]">
            <LinkedCopy text={intro} links={PRODUCER_BOXES_INTRO_LINKS[locale]} />
          </p>

          <p className="mt-2 max-w-2xl text-[13px] leading-[18px] text-muted-foreground md:mt-4">
            {trustItems.join(" · ")}
          </p>

          {loaded.loadError ? (
            <p className="mt-3 text-sm text-muted-foreground">{copy.loadError}</p>
          ) : null}
        </div>

        {/* Count + featured-only sort label (no new sort logic). */}
        <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-6">
          <p className="text-sm font-medium leading-5 text-foreground">
            {boxCountLabel}
          </p>
          <p className="text-sm font-normal leading-5 text-muted-foreground">
            {copy.sortSelected}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-3 lg:gap-6">
          {loaded.boxes.map((box, boxIndex) => {
            const producerLabel =
              box.producerName ?? box.definition.producerName;
            const producerHref = box.producerFound
              ? producerShopPagePath(producerLabel, locale)
              : null;
            const items = batchAddItems(box);
            const profile =
              producerBoxProfileCountsLine(box.slots, locale) ?? "";
            const display = displays[boxIndex];
            const boxName = box.definition.name[locale];
            const region = regionFromBox(box);

            const bottleCount = box.slots.reduce(
              (sum, slot) => sum + Math.max(0, Math.floor(slot.quantity) || 0),
              0,
            );

            const packshotBottles = box.slots.flatMap((slot) => {
              const product = slot.wineId
                ? productById.get(slot.wineId)
                : undefined;
              const alt =
                slot.wineName && slot.vintage
                  ? wineDisplayTitle(slot.wineName, slot.vintage)
                  : (slot.wineName ?? slot.wineId);
              const copies = Math.max(1, Math.floor(slot.quantity) || 1);
              return Array.from({ length: copies }, (_, i) => ({
                key: `${box.definition.id}-${slot.wineId}-${i}`,
                product,
                alt,
              }));
            });

            return (
              <article
                key={box.definition.id}
                id={`box-${box.definition.id}`}
                className="flex h-full scroll-mt-[72px] flex-col overflow-hidden rounded-md bg-white md:scroll-mt-[112px]"
                data-producer-box-card={box.definition.id}
              >
                <ProducerBoxPackshot
                  title={boxName}
                  region={region}
                  bottles={packshotBottles.slice(0, PRODUCER_BOX_BOTTLE_COUNT)}
                />

                <div className="flex flex-1 flex-col">
                  <ProducerBoxCardC4b
                    boxId={box.definition.id}
                    locale={locale}
                    copy={copy}
                    profile={profile}
                    display={display}
                    bottleCount={
                      bottleCount > 0 ? bottleCount : PRODUCER_BOX_BOTTLE_COUNT
                    }
                    items={items}
                    analyticsLines={analyticsLinesForBox(box, markupPercent)}
                    className="flex-1"
                  />

                  <div className="px-4 pb-4 md:px-5">
                    <ProducerBoxBottlesDisclosure
                      boxId={box.definition.id}
                      label={copy.seeBottles}
                    >
                      <p className="mb-3 text-sm leading-5 text-muted-foreground">
                        {copy.producer}:{" "}
                        {producerHref ? (
                          <a
                            href={producerHref}
                            className="text-foreground underline underline-offset-4"
                          >
                            {producerLabel}
                          </a>
                        ) : (
                          <span>
                            {producerLabel}. {copy.producerMissing}
                          </span>
                        )}
                      </p>

                      <div
                        id={`box-${box.definition.id}-flaskor`}
                        className="scroll-mt-[72px] grid grid-cols-2 gap-0 md:scroll-mt-[112px] md:grid-cols-3"
                        data-producer-box-tile-grid
                      >
                        {box.slots.map((slot) => {
                          const product: Product | undefined = slot.wineId
                            ? productById.get(slot.wineId)
                            : undefined;
                          const index = imageIndex;
                          imageIndex += 1;
                          const note = slotNote(slot, copy);
                          const quantityLabel =
                            slot.quantity > 1
                              ? `${slot.quantity} x ${slot.wineName ?? slot.wineId}`
                              : null;
                          if (!product) {
                            return (
                              <MissingBoxWine
                                key={`${box.definition.id}-${slot.wineId}`}
                                label={
                                  quantityLabel ?? slot.wineName ?? slot.wineId
                                }
                                note={note}
                              />
                            );
                          }
                          return (
                            <ProducerBoxWineTile
                              key={`${product.id}-${slot.quantity}`}
                              product={boxCardProduct(
                                product,
                                slot,
                                markupPercent,
                              )}
                              index={index}
                            />
                          );
                        })}
                      </div>
                    </ProducerBoxBottlesDisclosure>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <ProducerBoxesFaq
          heading={copy.faqHeading}
          items={PRODUCER_BOXES_FAQ[locale]}
        />
      </div>

      <ProducerBoxesStickyBuyBar
        boxes={stickyBoxes}
        addLabel={copy.stickyAdd}
        pendingLabel={copy.adding}
        unavailableLabel={copy.unavailable}
      />
    </>
  );
}
