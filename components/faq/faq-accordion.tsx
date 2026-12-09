"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { FaqAnswerBody } from "@/components/faq/faq-answers-markup";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  faqAnchorForQuestion,
  faqQuestionIdFromHash,
  type FaqQuestion,
  type FaqQuestionId,
} from "@/lib/i18n/faq-page-content";
import { cn } from "@/lib/utils";

type FaqAccordionProps = {
  questions: FaqQuestion[];
  locale: AppLocale;
};

function trackFaqQuestionOpened(questionId: string, locale: AppLocale) {
  void AnalyticsTracker.trackEvent({
    eventType: "faq_question_opened",
    eventCategory: "engagement",
    metadata: { question_id: questionId, locale },
  });
}

export function FaqAccordion({ questions, locale }: FaqAccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>([]);

  const openFromHash = useCallback(
    (hash: string, { track }: { track: boolean }) => {
      const questionId = faqQuestionIdFromHash(hash, locale);
      if (!questionId) return;
      setOpenIds((prev) => {
        if (prev.includes(questionId)) return prev;
        if (track) trackFaqQuestionOpened(questionId, locale);
        return [...prev, questionId];
      });
      const anchor = faqAnchorForQuestion(questionId, locale);
      window.requestAnimationFrame(() => {
        document.getElementById(anchor)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    },
    [locale],
  );

  useEffect(() => {
    openFromHash(window.location.hash, { track: true });
    const onHashChange = () => {
      openFromHash(window.location.hash, { track: true });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [openFromHash]);

  const onValueChange = useCallback(
    (next: string[]) => {
      const newlyOpened = next.filter((id) => !openIds.includes(id));
      for (const id of newlyOpened) {
        trackFaqQuestionOpened(id, locale);
      }
      setOpenIds(next);
    },
    [locale, openIds],
  );

  return (
    <AccordionPrimitive.Root
      type="multiple"
      value={openIds}
      onValueChange={onValueChange}
      className="w-full"
      data-testid="faq-accordion"
    >
      {questions.map((item) => {
        const anchor = faqAnchorForQuestion(item.id as FaqQuestionId, locale);
        return (
          <AccordionPrimitive.Item
            key={item.id}
            value={item.id}
            id={anchor}
            className="scroll-mt-24 border-b border-border"
            data-testid={`faq-item-${item.id}`}
            data-faq-anchor={anchor}
          >
            <AccordionPrimitive.Header className="flex">
              <AccordionPrimitive.Trigger
                className={cn(
                  "flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left text-base font-medium text-foreground transition-colors hover:text-foreground/80",
                  "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
                  "[&[data-state=open]>svg]:rotate-90",
                )}
                data-testid={`faq-trigger-${item.id}`}
              >
                <span>{item.question}</span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-foreground transition-transform duration-200 motion-reduce:transition-none"
                  aria-hidden
                />
              </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            <AccordionPrimitive.Content
              // SSR: forceMount keeps answer HTML in the document when closed.
              // Animate via grid 0fr→1fr (~200ms); overflow on the inner wrapper
              // so long answers are not clipped after open.
              forceMount
              className={cn(
                "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
                "data-[state=closed]:grid-rows-[0fr] data-[state=open]:grid-rows-[1fr]",
              )}
              data-testid={`faq-content-${item.id}`}
            >
              <div className="min-h-0 overflow-hidden">
                <FaqAnswerBody question={item} />
              </div>
            </AccordionPrimitive.Content>
          </AccordionPrimitive.Item>
        );
      })}
    </AccordionPrimitive.Root>
  );
}
