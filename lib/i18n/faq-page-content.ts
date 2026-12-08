import { articleLinkText } from "@/lib/guides/guide-types";
import { homeDeliveryGuidePath } from "@/lib/guides/home-delivery-guide";
import type { AppLocale } from "@/lib/i18n/locale";

/** Event metadata `question_id` values — not customer-facing. */
export const FAQ_QUESTION_IDS = [
  "how_to_order",
  "six_bottle_rule",
  "delivery_options",
  "what_price_includes",
  "when_charged",
  "where_we_deliver",
  "need_account",
] as const;

export type FaqQuestionId = (typeof FAQ_QUESTION_IDS)[number];

/**
 * Locale-facing URL hash anchors (stable; used for deep-links from checkout).
 * Distinct from event metadata `question_id` values above.
 */
export const FAQ_QUESTION_ANCHORS: Record<
  AppLocale,
  Record<FaqQuestionId, string>
> = {
  sv: {
    how_to_order: "bestalla",
    six_bottle_rule: "lador",
    delivery_options: "leveranssatt",
    what_price_includes: "priset",
    when_charged: "debitering",
    where_we_deliver: "leveransomrade",
    need_account: "konto",
  },
  en: {
    how_to_order: "how-to-order",
    six_bottle_rule: "six-bottle-boxes",
    delivery_options: "delivery-options",
    what_price_includes: "whats-included",
    when_charged: "when-charged",
    where_we_deliver: "where-we-deliver",
    need_account: "need-account",
  },
};

export function faqAnchorForQuestion(
  questionId: FaqQuestionId,
  locale: AppLocale,
): string {
  return FAQ_QUESTION_ANCHORS[locale][questionId];
}

/** Resolve `#anchor` (with or without leading #) to a question id for the locale. */
export function faqQuestionIdFromHash(
  hash: string,
  locale: AppLocale,
): FaqQuestionId | null {
  const raw = hash.replace(/^#/, "").trim().toLowerCase();
  if (!raw) return null;
  const anchors = FAQ_QUESTION_ANCHORS[locale];
  for (const id of FAQ_QUESTION_IDS) {
    if (anchors[id] === raw) return id;
  }
  // Also accept internal question_id for resilient deep-links.
  if ((FAQ_QUESTION_IDS as readonly string[]).includes(raw)) {
    return raw as FaqQuestionId;
  }
  return null;
}

/** Checkout → FAQ delivery question (same tab deep-link). */
export function faqCheckoutDeepLink(locale: AppLocale): string {
  const path = faqPathForLocale(locale);
  const anchor = faqAnchorForQuestion("delivery_options", locale);
  return `${path}?from=checkout#${anchor}`;
}

export function faqBackToCheckoutLabel(locale: AppLocale): string {
  return locale === "sv" ? "← Tillbaka till kassan" : "← Back to checkout";
}

export function shouldShowFaqBackToCheckout(
  from: string | string[] | undefined,
): boolean {
  const value = Array.isArray(from) ? from[0] : from;
  return value === "checkout";
}

export type FaqQuestion = {
  id: FaqQuestionId;
  question: string;
  /** Answer paragraphs; markdown links/italics rendered in UI. */
  answerParagraphs: string[];
};

export type FaqPageContent = {
  title: string;
  description: string;
  h1: string;
  intro: string;
  closing: string;
  questions: FaqQuestion[];
};

function guideLinkMarkdown(locale: AppLocale): string {
  const href = homeDeliveryGuidePath(locale);
  if (locale === "sv") {
    return `[Så fungerar hemleverans](${href})`;
  }
  return `[How home delivery works](${href})`;
}

function buildSvContent(): FaqPageContent {
  const guide = guideLinkMarkdown("sv");
  return {
    title: "Vanliga frågor",
    description:
      "Så här beställer du naturvin från PACT. Priser och frakt är i svenska kronor och inkluderar moms.",
    h1: "Vanliga frågor",
    intro:
      "Så här beställer du naturvin från PACT. Priser och frakt är i svenska kronor och inkluderar moms. Den juridiska texten finns i [köpvillkoren](/villkor).",
    closing:
      "Hittar du inte svaret? Mejla [customer@pactwines.com](mailto:customer@pactwines.com).",
    questions: [
      {
        id: "how_to_order",
        question: "Hur beställer jag?",
        answerParagraphs: [
          "Välj viner i butiken och lägg dem i varukorgen. Vinerna packas i lådor om 6 flaskor hos samma avsändare (en producent eller en grossist), så antalet flaskor från samma avsändare ska vara 6, 12, 18 och så vidare. Du kan blanda olika viner i samma låda, och en order kan innehålla flera lådor.",
          "Gå till kassan, fyll i leveransadressen och välj delad pall eller direktleverans. Du betalar med kort. Du behöver inte skapa ett konto. Du måste ha fyllt 20 år; legitimation kontrolleras vid leverans.",
        ],
      },
      {
        id: "six_bottle_rule",
        question: "Hur fungerar lådorna om 6 flaskor?",
        answerParagraphs: [
          "Du kan blanda olika viner i samma låda, så länge de kommer från samma avsändare — en producent eller en grossist. Den lådan måste vara full: 6, 12, 18 flaskor och så vidare. Du kan inte fylla en låda med viner som packas hos olika avsändare, men du kan köpa flera lådor i samma order. Varukorgen visar om en låda inte är full.",
        ],
      },
      {
        id: "delivery_options",
        question: "Vilka leveranssätt finns?",
        answerParagraphs: [
          "Två sätt, du väljer i kassan.",
          "*Delad pall* — lägre flaskpris. Frakt 99 kr per order inkl. moms. Inget debiteras nu. Kortet debiteras först när pallen stänger. Leverans inom 30 dagar efter stängningen, normalt 2–3 veckor. Fram till att pallen stänger kan du avbryta utan kostnad. Har du ett konto gör du det där, annars mejlar du [customer@pactwines.com](mailto:customer@pactwines.com).",
          "*Direktleverans* — med UPS Standard. Flaskpriset är 5 % högre än pallpriset, avrundat till hela kronor. Frakt 149 kr inkl. moms per låda om 6 flaskor. Kortet debiteras när du köper. Leverans normalt inom 5–10 arbetsdagar från att ordern är bekräftad och betald. UPS kontrollerar vid överlämningen att du har fyllt 20 år.",
          `Läs mer i ${guide}.`,
        ],
      },
      {
        id: "what_price_includes",
        question: "Vad ingår i priset?",
        answerParagraphs: [
          "Flaskpriset du ser i butiken är priset vid delad pall och inkluderar moms. Frakt tillkommer i kassan: 99 kr per order vid delad pall, eller 149 kr per låda om 6 flaskor vid direktleverans. Vid direktleverans är dessutom flaskpriset 5 % högre. Inga andra avgifter tillkommer. Exempel: 6 flaskor à 496 kr blir 3 075 kr med delad pall (frakt 99 kr) och 3 275 kr med direktleverans (6 × 521 kr + 149 kr).",
          `Läs mer i ${guide}.`,
        ],
      },
      {
        id: "when_charged",
        question: "När debiteras mitt kort?",
        answerParagraphs: [
          "Det beror på leveranssättet. Vid delad pall: inget debiteras nu, kortet debiteras först när pallen stänger. Vid direktleverans: kortet debiteras när du köper. Vi tar bara betalt med kort.",
        ],
      },
      {
        id: "where_we_deliver",
        question: "Levererar ni i hela Sverige?",
        answerParagraphs: [
          "Vi levererar i Sverige. I kassan ser du vilka leveranssätt som finns för ditt postnummer. Vinet lämnas bara ut till dig som har beställt, mot legitimation, och du måste ha fyllt 20 år.",
        ],
      },
      {
        id: "need_account",
        question: "Behöver jag ett konto?",
        answerParagraphs: [
          "Nej. Du kan handla som gäst. Ett konto behövs inte för att beställa.",
        ],
      },
    ],
  };
}

function buildEnContent(): FaqPageContent {
  const guide = guideLinkMarkdown("en");
  return {
    title: "Frequently asked questions",
    description:
      "This is how you order natural wine from PACT. Prices and shipping are in Swedish kronor and include VAT.",
    h1: "Frequently asked questions",
    intro:
      "This is how you order natural wine from PACT. Prices and shipping are in Swedish kronor and include VAT. The legal terms are in the [terms of purchase](/terms).",
    closing:
      "Can't find the answer? Email [customer@pactwines.com](mailto:customer@pactwines.com).",
    questions: [
      {
        id: "how_to_order",
        question: "How do I order?",
        answerParagraphs: [
          "Choose wines in the shop and add them to your cart. The wines are packed in boxes of 6 bottles at the same sender (a producer or a wholesaler), so the number of bottles from the same sender must be 6, 12, 18 and so on. You can mix different wines in the same box, and one order can include several boxes.",
          "Go to checkout, enter your delivery address and choose shared pallet or direct delivery. You pay by card. You do not need to create an account. You must be at least 20 years old; ID is checked on delivery.",
        ],
      },
      {
        id: "six_bottle_rule",
        question: "How do the boxes of 6 work?",
        answerParagraphs: [
          "You can mix different wines in the same box, as long as they come from the same sender — a producer or a wholesaler. That box has to be full: 6, 12, 18 bottles and so on. You cannot fill one box with wines packed at different senders, but you can buy several boxes in the same order. The cart shows if a box is not yet full.",
        ],
      },
      {
        id: "delivery_options",
        question: "What are the delivery options?",
        answerParagraphs: [
          "Two options, chosen at checkout.",
          "*Shared pallet* — lower bottle price. Shipping is SEK 99 per order incl. VAT. Nothing is charged now. Your card is charged only when the pallet closes. Delivery within 30 days after closing, normally 2–3 weeks. Until the pallet closes you can cancel free of charge. If you have an account you can do it there; otherwise email [customer@pactwines.com](mailto:customer@pactwines.com).",
          "*Direct delivery* — with UPS Standard. The bottle price is 5% higher than the pallet price, rounded to whole kronor. Shipping is SEK 149 incl. VAT per box of 6 bottles. Your card is charged when you buy. Delivery is normally 5–10 business days from when the order is confirmed and paid. UPS checks at handover that you are 20 or older.",
          `Read more in ${guide}.`,
        ],
      },
      {
        id: "what_price_includes",
        question: "What is included in the price?",
        answerParagraphs: [
          "The bottle price you see in the shop is the shared-pallet price and includes VAT. Shipping is added at checkout: SEK 99 per order for shared pallet, or SEK 149 per box of 6 bottles for direct delivery. With direct delivery the bottle price is also 5% higher. No other fees are added. Example: 6 bottles at SEK 496 come to SEK 3,075 with shared pallet (SEK 99 shipping) and SEK 3,275 with direct delivery (6 × SEK 521 + SEK 149).",
          `Read more in ${guide}.`,
        ],
      },
      {
        id: "when_charged",
        question: "When is my card charged?",
        answerParagraphs: [
          "It depends on the delivery method. Shared pallet: nothing is charged now; your card is charged only when the pallet closes. Direct delivery: your card is charged when you buy. We only accept card payments.",
        ],
      },
      {
        id: "where_we_deliver",
        question: "Do you deliver throughout Sweden?",
        answerParagraphs: [
          "We deliver in Sweden. At checkout you will see which delivery options are available for your postal code. The wine is only handed over to you as the person who ordered, against ID, and you must be 20 or older.",
        ],
      },
      {
        id: "need_account",
        question: "Do I need an account?",
        answerParagraphs: [
          "No. You can check out as a guest. An account is not required to place an order.",
        ],
      },
    ],
  };
}

const FAQ_CONTENT_SV = buildSvContent();
const FAQ_CONTENT_EN = buildEnContent();

export function faqPathForLocale(locale: AppLocale): "/vanliga-fragor" | "/faq" {
  return locale === "sv" ? "/vanliga-fragor" : "/faq";
}

export function faqPageContentForLocale(locale: AppLocale): FaqPageContent {
  return locale === "sv" ? FAQ_CONTENT_SV : FAQ_CONTENT_EN;
}

export function faqPageUrls(baseUrl: string): {
  en: string;
  sv: string;
  xDefault: string;
} {
  return {
    en: `${baseUrl}/faq`,
    sv: `${baseUrl}/vanliga-fragor`,
    // Match other bilingual pages (about/legal): x-default → English.
    xDefault: `${baseUrl}/faq`,
  };
}

export function switchFaqPath(
  pathname: string,
  newLocale: AppLocale,
): string | null {
  if (pathname === "/faq" && newLocale === "sv") return "/vanliga-fragor";
  if (pathname === "/vanliga-fragor" && newLocale === "en") return "/faq";
  return null;
}

/** Plain answer text for FAQPage JSON-LD (matches visible copy, no markdown). */
export function faqAnswerPlainText(question: FaqQuestion): string {
  return question.answerParagraphs
    .map((paragraph) =>
      articleLinkText(paragraph)
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .join(" ");
}

export function buildStandaloneFaqPageJsonLd(content: FaqPageContent) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: content.questions.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faqAnswerPlainText(item),
      },
    })),
  };
}

/** Margaux-approved guide → FAQ link labels (do not reuse as guide title). */
export const FAQ_FROM_GUIDE_LINK_LABEL = {
  sv: "Vanliga frågor om att beställa",
  en: "FAQ about ordering",
} as const;
