import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  producerShopPathFromName,
  shopPathForLocale,
} from "@/lib/i18n/localized-routes";
import { translate } from "@/lib/i18n/messages";
import { producerBoxesPath } from "@/lib/producer-boxes/config";
import { producerDisplayName } from "@/lib/producer-display-name";
import { cn } from "@/lib/utils";

interface ProductBreadcrumbsProps {
  locale: AppLocale;
  producerName?: string | null;
  producerDisplayName?: string | null;
  productType?: string | null;
  className?: string;
}

/**
 * Visible PDP breadcrumbs: Shop → Producer wines (or wine boxes).
 * The wine title is shown in the H1 only; BreadcrumbList JSON-LD still
 * includes the product as the last ListItem (see lib/i18n/pdp-page.tsx).
 */
export function ProductBreadcrumbs({
  locale,
  producerName,
  producerDisplayName: producerDisplayNameValue,
  productType,
  className,
}: ProductBreadcrumbsProps) {
  const producer = producerName?.trim();
  const shownProducer = producer
    ? producerDisplayName({
        name: producer,
        display_name: producerDisplayNameValue,
      })
    : "";
  const shopPath = shopPathForLocale(locale);

  return (
    <Breadcrumb
      data-testid="product-breadcrumbs"
      className={cn("col-span-full mb-4 min-w-0 md:mb-8", className)}
    >
      <BreadcrumbList className="flex-nowrap whitespace-nowrap">
        <BreadcrumbItem className="shrink-0">
          <BreadcrumbLink href={shopPath}>
            {translate(locale, "nav.shopAll")}
          </BreadcrumbLink>
        </BreadcrumbItem>

        {productType === "wine-box" ? (
          <>
            <BreadcrumbSeparator className="shrink-0" />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbLink
                href={producerBoxesPath(locale)}
                className="min-w-0 overflow-clip text-ellipsis whitespace-nowrap"
              >
                {translate(locale, "product.wineBoxes")}
              </BreadcrumbLink>
            </BreadcrumbItem>
          </>
        ) : producer ? (
          <>
            <BreadcrumbSeparator className="shrink-0" />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbLink
                href={producerShopPathFromName(producer, locale)}
                className="min-w-0 overflow-clip text-ellipsis whitespace-nowrap"
              >
                {translate(locale, "product.pdp.breadcrumbProducerWines", {
                  producer: shownProducer,
                })}
              </BreadcrumbLink>
            </BreadcrumbItem>
          </>
        ) : null}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
