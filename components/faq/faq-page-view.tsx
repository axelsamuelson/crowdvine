import { FaqAccordion } from "@/components/faq/faq-accordion";
import { FaqPageViewTracker } from "@/components/faq/faq-page-view-tracker";
import { Footer } from "@/components/layout/footer";
import {
  ARTICLE_GUIDE_H1_CLASS,
  renderArticleRichText,
} from "@/lib/guides/article-guide-shell";
import type { AppLocale } from "@/lib/i18n/locale";
import {
  buildStandaloneFaqPageJsonLd,
  type FaqPageContent,
} from "@/lib/i18n/faq-page-content";

export function FaqPageView({
  content,
  locale,
}: {
  content: FaqPageContent;
  locale: AppLocale;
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
        <div className="mx-auto max-w-[720px] px-6 pt-top-spacing pb-16">
          <h1 className={ARTICLE_GUIDE_H1_CLASS}>{content.h1}</h1>
          <p className="mt-4 text-xl leading-relaxed text-muted-foreground">
            {renderArticleRichText(content.intro, "faq-intro")}
          </p>

          <div className="mt-10">
            <FaqAccordion questions={content.questions} locale={locale} />
          </div>

          <p className="mt-10 text-[17px] leading-[1.75] text-foreground/80">
            {content.closing}
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
