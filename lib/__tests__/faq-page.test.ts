import { describe, expect, it } from "vitest";

import {
  buildStandaloneFaqPageJsonLd,
  FAQ_FROM_GUIDE_LINK_LABEL,
  FAQ_QUESTION_IDS,
  faqAnswerPlainText,
  faqPageContentForLocale,
  faqPageUrls,
  faqPathForLocale,
  switchFaqPath,
} from "@/lib/i18n/faq-page-content";
import { isPublicAppPath } from "@/lib/auth/public-paths";
import { htmlLangForPath } from "@/lib/i18n/html-lang";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import { getLocalizedPath } from "@/lib/i18n/get-localized-path";
import { naturalWineHomeDeliveryArticle } from "@/lib/guides/articles/natural-wine-home-delivery";

describe("FAQ page content", () => {
  it("exposes seven questions with stable question_id values", () => {
    const sv = faqPageContentForLocale("sv");
    const en = faqPageContentForLocale("en");
    expect(sv.questions.map((q) => q.id)).toEqual([...FAQ_QUESTION_IDS]);
    expect(en.questions.map((q) => q.id)).toEqual([...FAQ_QUESTION_IDS]);
    expect(sv.questions).toHaveLength(7);
    expect(en.questions).toHaveLength(7);
  });

  it("keeps Camille-approved Swedish titles and opening copy", () => {
    const sv = faqPageContentForLocale("sv");
    expect(sv.h1).toBe("Vanliga frågor");
    expect(sv.title).toBe("Vanliga frågor");
    expect(sv.intro).toContain("köpvillkoren");
    expect(sv.intro).toContain("/villkor");
    expect(sv.questions[0]?.question).toBe("Hur beställer jag?");
    expect(sv.questions[1]?.question).toBe(
      "Hur fungerar lådorna om 6 flaskor?",
    );
    expect(sv.questions[6]?.question).toBe("Behöver jag ett konto?");
    expect(sv.closing).toBe(
      "Hittar du inte svaret? Mejla customer@pactwines.com.",
    );
  });

  it("keeps Camille-approved English titles and opening copy", () => {
    const en = faqPageContentForLocale("en");
    expect(en.h1).toBe("Frequently asked questions");
    expect(en.title).toBe("Frequently asked questions");
    expect(en.intro).toContain("terms of purchase");
    expect(en.intro).toContain("/terms");
    expect(en.questions[0]?.question).toBe("How do I order?");
    expect(en.closing).toBe(
      "Can't find the answer? Email customer@pactwines.com.",
    );
  });

  it("links delivery and price answers to the home-delivery guide (Margaux)", () => {
    const sv = faqPageContentForLocale("sv");
    const en = faqPageContentForLocale("en");
    const deliverySv = sv.questions.find((q) => q.id === "delivery_options");
    const priceSv = sv.questions.find((q) => q.id === "what_price_includes");
    const deliveryEn = en.questions.find((q) => q.id === "delivery_options");
    const priceEn = en.questions.find((q) => q.id === "what_price_includes");

    expect(deliverySv?.answerParagraphs.join(" ")).toContain(
      "[Så fungerar hemleverans](/guider/hemleverans-av-naturvin)",
    );
    expect(priceSv?.answerParagraphs.join(" ")).toContain(
      "[Så fungerar hemleverans](/guider/hemleverans-av-naturvin)",
    );
    expect(deliveryEn?.answerParagraphs.join(" ")).toContain(
      "[How home delivery works](/guides/natural-wine-home-delivery)",
    );
    expect(priceEn?.answerParagraphs.join(" ")).toContain(
      "[How home delivery works](/guides/natural-wine-home-delivery)",
    );
  });

  it("builds parseable FAQPage JSON-LD matching visible plain text", () => {
    for (const locale of ["sv", "en"] as const) {
      const content = faqPageContentForLocale(locale);
      const jsonLd = buildStandaloneFaqPageJsonLd(content);
      const serialized = JSON.stringify(jsonLd);
      const parsed = JSON.parse(serialized) as {
        "@type": string;
        mainEntity: Array<{
          "@type": string;
          name: string;
          acceptedAnswer: { "@type": string; text: string };
        }>;
      };

      expect(parsed["@type"]).toBe("FAQPage");
      expect(parsed.mainEntity).toHaveLength(7);
      for (let i = 0; i < 7; i += 1) {
        const question = content.questions[i]!;
        const entity = parsed.mainEntity[i]!;
        expect(entity["@type"]).toBe("Question");
        expect(entity.name).toBe(question.question);
        expect(entity.acceptedAnswer["@type"]).toBe("Answer");
        expect(entity.acceptedAnswer.text).toBe(faqAnswerPlainText(question));
        expect(entity.acceptedAnswer.text).not.toContain("](");
        expect(entity.acceptedAnswer.text).not.toMatch(/\*[^*]+\*/);
      }
    }
  });

  it("uses Sweden-first paths, hreflang pair, and public access", () => {
    expect(faqPathForLocale("sv")).toBe("/vanliga-fragor");
    expect(faqPathForLocale("en")).toBe("/faq");
    expect(switchFaqPath("/vanliga-fragor", "en")).toBe("/faq");
    expect(switchFaqPath("/faq", "sv")).toBe("/vanliga-fragor");
    expect(getLocalizedPath("/vanliga-fragor", "en")).toBe("/faq");
    expect(getLocalizedPath("/faq", "sv")).toBe("/vanliga-fragor");
    expect(localeFromShopPath("/vanliga-fragor")).toBe("sv");
    expect(localeFromShopPath("/faq")).toBe("en");
    expect(htmlLangForPath("/faq")).toBe("en");
    expect(htmlLangForPath("/vanliga-fragor")).toBe("sv");
    expect(isPublicAppPath("/vanliga-fragor")).toBe(true);
    expect(isPublicAppPath("/faq")).toBe(true);

    const urls = faqPageUrls("https://pactwines.com");
    expect(urls.sv).toBe("https://pactwines.com/vanliga-fragor");
    expect(urls.en).toBe("https://pactwines.com/faq");
    expect(urls.xDefault).toBe("https://pactwines.com/vanliga-fragor");
  });

  it("adds Margaux-approved FAQ link from the home-delivery guide without renaming existing labels", () => {
    const faqLink = naturalWineHomeDeliveryArticle.internalLinks.find(
      (link) =>
        link.href.sv === "/vanliga-fragor" || link.href.en === "/faq",
    );
    expect(faqLink?.label.sv).toBe(FAQ_FROM_GUIDE_LINK_LABEL.sv);
    expect(faqLink?.label.en).toBe(FAQ_FROM_GUIDE_LINK_LABEL.en);
    expect(naturalWineHomeDeliveryArticle.title.sv).toBe(
      "Hemleverans av naturvin: så fungerar det",
    );
    expect(naturalWineHomeDeliveryArticle.h1.sv).toBe(
      "Så fungerar hemleverans av naturvin",
    );
    const buyLink = naturalWineHomeDeliveryArticle.internalLinks.find(
      (link) => link.href.sv === "/guider/kopa-naturvin-online",
    );
    expect(buyLink?.label.sv).toBe("Köp naturvin online →");
  });
});
