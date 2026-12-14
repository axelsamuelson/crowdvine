"use client";

import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  producerShopPathFromName,
  shopPathForLocale,
} from "@/lib/i18n/localized-routes";
import { producerBoxesPath } from "@/lib/producer-boxes/config";
import { useTranslations } from "@/lib/hooks/use-translations";
import { producerDisplayName } from "@/lib/producer-display-name";
import { cn } from "@/lib/utils";

interface ProductBreadcrumbsProps {
  title: string;
  producerName?: string | null;
  producerDisplayName?: string | null;
  productType?: string | null;
  className?: string;
}

/** PDP breadcrumbs: Shop → Producer wines → Wine (wine-box type → producer boxes). */
export function ProductBreadcrumbs({
  title,
  producerName,
  producerDisplayName: producerDisplayNameValue,
  productType,
  className,
}: ProductBreadcrumbsProps) {
  const { t, context } = useTranslations();
  const producer = producerName?.trim();
  const shownProducer = producer
    ? producerDisplayName({
        name: producer,
        display_name: producerDisplayNameValue,
      })
    : "";
  const shopPath = shopPathForLocale(context.locale);

  return (
    <Breadcrumb
      data-testid="product-breadcrumbs"
      className={cn("col-span-full mb-4 min-w-0 md:mb-8", className)}
    >
      <BreadcrumbList className="md:flex-nowrap md:whitespace-nowrap">
        <BreadcrumbItem className="md:shrink-0">
          <BreadcrumbLink asChild>
            <Link href={shopPath} prefetch>
              {t("nav.shopAll")}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>

        {productType === "wine-box" ? (
          <>
            <BreadcrumbSeparator className="md:shrink-0" />
            <BreadcrumbItem className="md:shrink-0">
              <BreadcrumbLink asChild>
                <Link href={producerBoxesPath(context.locale)} prefetch>
                  {t("product.wineBoxes")}
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
          </>
        ) : producer ? (
          <>
            <BreadcrumbSeparator className="md:shrink-0" />
            <BreadcrumbItem className="md:shrink-0">
              <BreadcrumbLink asChild>
                <Link
                  href={producerShopPathFromName(producer, context.locale)}
                  prefetch
                >
                  {t("product.pdp.breadcrumbProducerWines", {
                    producer: shownProducer,
                  })}
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
          </>
        ) : null}

        <BreadcrumbSeparator className="md:shrink-0" />
        <BreadcrumbItem className="md:min-w-0">
          <BreadcrumbPage className="md:truncate" title={title}>
            {title}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
