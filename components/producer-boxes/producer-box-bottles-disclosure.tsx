"use client";

import type { ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

type Props = {
  boxId: string;
  label: string;
  children: ReactNode;
  className?: string;
};

/**
 * "Se flaskorna ⌄" disclosure under the card CTA.
 * forceMount keeps producer links + bottle tiles in SSR HTML for SEO.
 */
export function ProducerBoxBottlesDisclosure({
  boxId,
  label,
  children,
  className,
}: Props) {
  return (
    <Accordion
      type="single"
      collapsible
      className={cn("w-full", className)}
      data-producer-box-bottles={boxId}
    >
      <AccordionItem value="bottles" className="border-none">
        <AccordionTrigger
          className={cn(
            "mt-2 justify-center gap-1 py-0 text-[13px] font-medium leading-5 text-foreground",
            "underline underline-offset-4 hover:decoration-2 hover:no-underline",
            "[&>svg]:hidden",
          )}
        >
          {label}
          <span aria-hidden className="ml-1 no-underline">
            ⌄
          </span>
        </AccordionTrigger>
        <AccordionContent
          forceMount
          className={cn(
            "pb-0 pt-3 data-[state=closed]:hidden",
          )}
        >
          {children}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
