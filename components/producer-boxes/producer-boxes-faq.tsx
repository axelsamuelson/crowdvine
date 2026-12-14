"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { ProducerBoxTextLink } from "@/lib/producer-boxes/config";
import { cn } from "@/lib/utils";

function LinkedAnswer({
  text,
  link,
}: {
  text: string;
  link?: ProducerBoxTextLink;
}) {
  if (!link) return <>{text}</>;
  const at = text.indexOf(link.phrase);
  if (at < 0) return <>{text}</>;
  const nodes: ReactNode[] = [];
  if (at > 0) nodes.push(text.slice(0, at));
  nodes.push(
    <Link
      key={link.href}
      href={link.href}
      className="text-foreground underline underline-offset-4"
    >
      {link.phrase}
    </Link>,
  );
  const rest = text.slice(at + link.phrase.length);
  if (rest) nodes.push(rest);
  return <>{nodes}</>;
}

export function ProducerBoxesFaq({
  heading,
  items,
}: {
  heading: string;
  items: readonly {
    question: string;
    answer: string;
    link?: ProducerBoxTextLink;
  }[];
}) {
  return (
    <section
      className="mt-12 max-w-2xl border-t border-border pt-10 md:mt-16"
      data-producer-boxes-faq
    >
      <h2 className="mb-6 text-2xl font-semibold text-foreground">{heading}</h2>
      <Accordion type="multiple" className="w-full">
        {items.map((item, index) => (
          <AccordionItem key={item.question} value={`faq-${index}`}>
            <AccordionTrigger className="text-left text-lg font-semibold text-foreground hover:no-underline">
              {item.question}
            </AccordionTrigger>
            {/* forceMount keeps answers in SSR HTML when closed (Margaux SEO). */}
            <AccordionContent
              forceMount
              className={cn(
                "overflow-clip text-sm leading-relaxed text-muted-foreground",
                "data-[state=closed]:hidden",
              )}
            >
              <p>
                <LinkedAnswer text={item.answer} link={item.link} />
              </p>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
