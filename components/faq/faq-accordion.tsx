"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronRight } from "lucide-react";
import { useCallback, useState } from "react";

import { renderFaqRichText } from "@/components/faq/faq-rich-text";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import type { AppLocale } from "@/lib/i18n/locale";
import type { FaqQuestion } from "@/lib/i18n/faq-page-content";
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
      {questions.map((item) => (
        <AccordionPrimitive.Item
          key={item.id}
          value={item.id}
          className="border-b border-border"
          data-testid={`faq-item-${item.id}`}
        >
          <AccordionPrimitive.Header className="flex">
            <AccordionPrimitive.Trigger
              className={cn(
                "flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left text-base font-medium text-foreground transition-colors hover:text-foreground/80",
                "[&[data-state=open]>svg]:rotate-90",
              )}
              data-testid={`faq-trigger-${item.id}`}
            >
              <span>{item.question}</span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-foreground transition-transform duration-200"
                aria-hidden
              />
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          <AccordionPrimitive.Content
            // No height keyframe animation: overflow+height anims clip long
            // answers mid-open (and can leave content truncated). Chevron still rotates.
            className="data-[state=closed]:hidden"
            data-testid={`faq-content-${item.id}`}
          >
            <div className="space-y-4 pb-4 text-[17px] leading-[1.75] text-foreground/80">
              {item.answerParagraphs.map((paragraph, index) => (
                <p key={`${item.id}-${index}`}>
                  {renderFaqRichText(paragraph, `${item.id}-${index}`)}
                </p>
              ))}
            </div>
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}
