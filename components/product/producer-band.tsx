import Link from "next/link";
import { ProducerBandViewTracker } from "@/components/product/producer-band-tracker";
import { ProducerBandWineLink } from "@/components/product/producer-band-wine-link";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import type { AppLocale } from "@/lib/i18n/locale";
import { productPublicPath } from "@/lib/i18n/localized-routes";
import {
  buildProducerBandLocationLine,
  producerBandCardWidthClass,
  producerBandCatalogTotal,
  producerBandCopy,
  producerBandGridClass,
  producerBandHref,
  producerBandShowSeeAllLink,
  producerBandTextColSpanClass,
  producerBandWineMetaLine,
  producerBandWinePriceLabel,
  sliceProducerBandWines,
  splitWineTitle,
  type ProducerBandLocationInput,
} from "@/lib/product/producer-band";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

export type ProducerBandProps = {
  producerName: string;
  producerSlug: string | null;
  locale: AppLocale;
  /** Ordered sibling wines (uncapped). Display is sliced to 4. */
  siblingWines: Product[];
  /** Verified producer intro from DB — omit when null/empty. Never invent. */
  intro?: string | null;
  location?: ProducerBandLocationInput | null;
  /** Current PDP product id for existing sibling-list analytics. */
  productId?: string;
  className?: string;
};

function wineImageUrl(product: Product): string {
  const image =
    product.featuredImage ||
    (product.images && product.images.length > 0 ? product.images[0] : null);
  if (!image?.url || /(?:^|\/)default-wine\.png$/i.test(image.url)) {
    return DEFAULT_WINE_IMAGE_PATH;
  }
  return image.url;
}

const producerLinkClassName =
  "inline-flex items-center min-h-[44px] text-[14px] font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2";

/**
 * K8a-final ProducerBand — replaces “Fler viner från {producent}” on the PDP.
 * Light-mode PACT only; uses platform tokens + Geist (no Instrument Serif).
 */
export function ProducerBand({
  producerName,
  producerSlug,
  locale,
  siblingWines,
  intro = null,
  location = null,
  productId,
  className,
}: ProducerBandProps) {
  const name = producerName.trim();
  if (!name) return null;

  const siblingCount = siblingWines.length;
  const displayed = sliceProducerBandWines(siblingWines);
  const catalogTotal = producerBandCatalogTotal(siblingCount);
  const showSeeAll = producerBandShowSeeAllLink(siblingCount);
  const href = producerBandHref(producerSlug, locale);
  const copy = producerBandCopy(locale, name, catalogTotal);
  const locationLine = location
    ? buildProducerBandLocationLine({ ...location, name }, locale)
    : null;
  const introText = intro?.trim() || null;

  const textBlock = (
    <div className={cn(producerBandTextColSpanClass(siblingCount), "min-w-0")}>
      <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-foreground/70">
        {copy.kicker}
      </p>
      <h2
        id="pband-title"
        className="mb-2 text-[22px] font-semibold leading-[26px] tracking-[-0.33px] text-foreground [text-wrap:balance] lg:text-[28px] lg:leading-[32px] lg:tracking-[-0.42px]"
      >
        {name}
      </h2>
      {locationLine ? (
        <p className="mb-4 text-[13px] leading-5 text-muted-foreground">
          {locationLine}
        </p>
      ) : null}
      {introText ? (
        <p className="mb-5 max-w-[60ch] text-[15px] leading-[22px] text-foreground lg:text-[16px] lg:leading-6">
          {introText}
        </p>
      ) : null}
      {siblingCount === 0 ? (
        <p className="mb-4 max-w-[42ch] text-[14px] leading-[22px] text-muted-foreground">
          {copy.empty}
        </p>
      ) : null}
      {href ? (
        <Link href={href} className={producerLinkClassName}>
          {copy.moreAbout}
        </Link>
      ) : null}
    </div>
  );

  const wineCards = displayed.map((wine, index) => {
    const { name: wineName } = splitWineTitle(wine.title);
    const meta = producerBandWineMetaLine(wine, locale);
    const priceLabel = producerBandWinePriceLabel(wine, locale);
    const productHref = productPublicPath(wine.handle, locale);

    return (
      <ProducerBandWineLink
        key={wine.id}
        href={productHref}
        productId={productId}
        clickedProductId={wine.id}
        position={index}
        className="min-w-0"
      >
        <div className="aspect-[4/5] w-full bg-[#faf5ee]">
          {/* Spec: plain <img> with object-contain so the full bottle is visible. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={wineImageUrl(wine)}
            alt={wineName}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <span className="text-[14px] font-semibold leading-[1.3] text-foreground line-clamp-2 ![overflow:clip] [text-wrap:balance]">
            {wineName}
          </span>
          <span className="whitespace-nowrap text-[14px] text-foreground">
            {priceLabel}
          </span>
        </div>
        {meta ? (
          <p className="mt-1 text-[13px] text-muted-foreground">{meta}</p>
        ) : null}
      </ProducerBandWineLink>
    );
  });

  const body = (
    <div
      className={cn(
        "bg-popover rounded-md border border-border p-4",
        producerBandCardWidthClass(siblingCount),
      )}
    >
      <div className={producerBandGridClass(siblingCount)}>
        {textBlock}
        {wineCards}
        {showSeeAll && href ? (
          <div className="col-span-full">
            <Link href={href} className={producerLinkClassName}>
              {copy.seeAll}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <section
      aria-labelledby="pband-title"
      className={cn(
        "col-span-full w-full border-t border-border/60 bg-muted px-4 py-5 md:px-6 md:py-8",
        className,
      )}
      data-testid="producer-band"
    >
      {productId ? (
        <ProducerBandViewTracker productId={productId} itemCount={displayed.length}>
          {body}
        </ProducerBandViewTracker>
      ) : (
        body
      )}
    </section>
  );
}
