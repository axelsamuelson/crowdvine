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
 * forceMount keeps producer links + bottle tiles in SSR HTML for SEO;
 * data-[state=closed]:hidden hides them visually when closed.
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
            "group mt-2 justify-center gap-1 py-0 text-[13px] font-medium leading-5 text-foreground",
            // Resting underline on every card; never drop it on hover/focus/open.
            "underline underline-offset-4 decoration-1 hover:underline hover:decoration-2",
            "focus-visible:underline data-[state=open]:underline data-[state=closed]:underline",
            // Hide default lucide chevron; we render ⌄ and rotate it when open.
            "[&>svg]:hidden",
          )}
        >
          {label}
          <span
            aria-hidden
            className="ml-1 inline-block no-underline transition-transform duration-200 group-data-[state=open]:rotate-180"
          >
            ⌄
          </span>
        </AccordionTrigger>
        <AccordionContent
          forceMount
          className="overflow-clip data-[state=closed]:hidden"
          data-producer-box-bottles-panel=""
        >
          <div className="pt-3">{children}</div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
