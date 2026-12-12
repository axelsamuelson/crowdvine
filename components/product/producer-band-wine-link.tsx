"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackProducerBandWineClick } from "@/components/product/producer-band-tracker";
import { cn } from "@/lib/utils";

export function ProducerBandWineLink({
  href,
  productId,
  clickedProductId,
  position,
  className,
  children,
}: {
  href: string;
  productId?: string;
  clickedProductId: string;
  position: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={cn(
        "block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
        className,
      )}
      onClick={
        productId
          ? () =>
              trackProducerBandWineClick({
                productId,
                clickedProductId,
                position,
              })
          : undefined
      }
    >
      {children}
    </Link>
  );
}
