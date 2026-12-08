import { FaqAccordion } from "@/components/faq/faq-accordion";
import { FaqBackToCheckout } from "@/components/faq/faq-back-to-checkout";
import { FaqPageViewTracker } from "@/components/faq/faq-page-view-tracker";
import { Footer } from "@/components/layout/footer";
import { renderFaqRichText } from "@/components/faq/faq-rich-text";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  buildStandaloneFaqPageJsonLd,
  type FaqPageContent,
} from "@/lib/i18n/faq-page-content";

/** Same H1 scale as guide articles (Geist), without importing the guide shell. */
const FAQ_H1_CLASS =
  "mt-6 text-3xl font-medium tracking-[-0.02em] md:text-4xl";

export function FaqPageView({
  content,
  locale,
  showBackToCheckout = false,
}: {
  content: FaqPageContent;
  locale: AppLocale;
  showBackToCheckout?: boolean;
}) {
  const jsonLd = buildStandaloneFaqPageJsonLd(content);

  return (
    <>
      <script
        type="application/ld+json"
        data-testid="faq-json-ld"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd),
        }}
      />
      <FaqPageViewTracker locale={locale} />
      <main className="min-h-screen bg-background">
        <div className="mr-auto max-w-[720px] px-6 pt-top-spacing pb-16">
          {showBackToCheckout ? <FaqBackToCheckout locale={locale} /> : null}
          <h1 className={FAQ_H1_CLASS}>{content.h1}</h1>
          <p className="mt-4 text-xl leading-relaxed text-muted-foreground">
            {renderFaqRichText(content.intro, "faq-intro")}
          </p>

          <div className="mt-10">
            <FaqAccordion questions={content.questions} locale={locale} />
          </div>

          <p className="mt-10 text-[17px] leading-[1.75] text-foreground/80">
            {renderFaqRichText(content.closing, "faq-closing")}
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
