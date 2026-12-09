import { renderFaqRichText } from "@/components/faq/faq-rich-text";
import type { FaqQuestion } from "@/lib/i18n/faq-page-content";

/** Always-rendered answer body (SEO / SSR). Visibility is controlled by the accordion. */
export function FaqAnswerBody({ question }: { question: FaqQuestion }) {
  return (
    <div
      className="space-y-4 pb-4 text-[17px] leading-[1.75] text-foreground/80"
      data-testid={`faq-answer-body-${question.id}`}
    >
      {question.answerParagraphs.map((paragraph, index) => (
        <p key={`${question.id}-${index}`}>
          {renderFaqRichText(paragraph, `${question.id}-${index}`)}
        </p>
      ))}
    </div>
  );
}
