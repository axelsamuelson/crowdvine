import type { GuideArticleContent } from "@/lib/guides/guide-types";
import { isSystembolagetGuideScoresEnabled } from "@/lib/systembolaget/guide-scores-flag";

/**
 * Intro / meta for the parent Bästa list.
 * "efter betyg" / "by rating" only when SYSTEMBOLAGET_GUIDE_SCORES is on
 * (Inès: omit that phrase while scores are hidden in prod).
 * Title, H1, canonical and hreflang stay elsewhere and must not change with
 * intro/meta edits.
 */
export const BEST_NATURAL_WINES_SYSTEMBOLAGET_INTRO = {
  lede: {
    scoresOff: {
      en: "Here we gather all recommended natural wines at Systembolaget in one list, ranked across all styles. The selection is updated continuously based on what is currently available at Systembolaget. The list is independent: PACT does not sell at Systembolaget and earns nothing from what you choose.",
      sv: "Här samlar vi alla rekommenderade naturviner på Systembolaget i en enda lista, rankade över alla stilar. Urvalet uppdateras löpande efter vad som finns i sortimentet. Listan är oberoende: PACT säljer inte på Systembolaget och tjänar ingenting på vad du väljer.",
    },
    scoresOn: {
      en: "Here we gather all recommended natural wines at Systembolaget in one list, ranked by rating across all styles. The selection is updated continuously based on what is currently available at Systembolaget. The list is independent: PACT does not sell at Systembolaget and earns nothing from what you choose.",
      sv: "Här samlar vi alla rekommenderade naturviner på Systembolaget i en enda lista, rankade efter betyg över alla stilar. Urvalet uppdateras löpande efter vad som finns i sortimentet. Listan är oberoende: PACT säljer inte på Systembolaget och tjänar ingenting på vad du väljer.",
    },
  },
  meta: {
    scoresOff: {
      en: "All recommended natural wines at Systembolaget, ranked across all styles. The list is updated continuously based on the current assortment.",
      sv: "Alla rekommenderade naturviner på Systembolaget, rankade över alla stilar. Listan uppdateras löpande efter sortimentet.",
    },
    scoresOn: {
      en: "All recommended natural wines at Systembolaget, ranked by rating across all styles. The list is updated continuously based on the current assortment.",
      sv: "Alla rekommenderade naturviner på Systembolaget, rankade efter betyg över alla stilar. Listan uppdateras löpande efter sortimentet.",
    },
  },
} as const;

/** Resolved lede + meta (+ hub blurb) for the current scores flag state. */
export function bestNaturalWinesSystembolagetIntroCopy(
  scoresEnabled: boolean = isSystembolagetGuideScoresEnabled(),
) {
  const key = scoresEnabled ? "scoresOn" : "scoresOff";
  const meta = BEST_NATURAL_WINES_SYSTEMBOLAGET_INTRO.meta[key];
  return {
    lede: BEST_NATURAL_WINES_SYSTEMBOLAGET_INTRO.lede[key],
    meta,
    /** Hub card reuses meta — same length/intent as the page description. */
    hubDescription: meta,
  } as const;
}

const defaultIntro = bestNaturalWinesSystembolagetIntroCopy(false);

/** Parent list: best natural wines at Systembolaget, across styles. */
export const bestNaturalWinesSystembolagetArticle: GuideArticleContent = {
  updated: "2026-10-12",
  slug: {
    en: "best-natural-wines-systembolaget",
    sv: "basta-naturvinerna-pa-systembolaget",
  },
  title: {
    en: "Natural wine at Systembolaget 2026: the best | PACT Wines",
    sv: "Naturvin på Systembolaget 2026: de bästa | PACT Wines",
  },
  meta: defaultIntro.meta,
  h1: {
    en: "Natural wine at Systembolaget: the best 2026",
    sv: "Naturvin på Systembolaget: de bästa 2026",
  },
  lede: defaultIntro.lede,
  breadcrumbShort: {
    en: "Natural wine at Systembolaget: the best 2026",
    sv: "Naturvin på Systembolaget: de bästa 2026",
  },
  furtherReadingHeading: {
    en: "Further reading",
    sv: "Vidare läsning",
  },
  hubCard: {
    title: {
      en: "Natural wine at Systembolaget: the best 2026",
      sv: "Naturvin på Systembolaget: de bästa 2026",
    },
    description: defaultIntro.hubDescription,
  },
  sections: [
    {
      heading: {
        en: "How we choose",
        sv: "Så har vi valt",
      },
      body: {
        en: [
          "We choose one wine per producer and spread the selection across styles and price levels. The producer must have real credibility in natural wine: organic or biodynamic farming, minimal intervention and a reputation of its own. We have not tasted every wine. The texts rely on the producers' information, Systembolaget's product pages and independent sources. Availability is read from Systembolaget's assortment, so a wine that disappears drops off the list at the next update.",
          "This list is about Systembolaget. We also sell a [natural wine box](/wine/natural-wine-box) of six bottles from one producer in Languedoc.",
        ],
        sv: [
          "Vi väljer ett vin per producent och sprider urvalet över stilar och prisklasser. Producenten ska ha verklig trovärdighet inom naturvin: ekologisk eller biodynamisk odling, minimal intervention och ett eget rykte. Vi har inte smakat alla viner. Texterna bygger på producenternas uppgifter, Systembolagets produktsidor och oberoende källor. Tillgängligheten hämtas från Systembolagets sortiment, så ett vin som försvinner faller bort vid nästa uppdatering.",
          "Listan gäller Systembolaget. Hos oss finns en [naturvinslåda](/vin/naturvin-lada) med sex flaskor från en producent i Languedoc.",
        ],
      },
    },
    {
      heading: {
        en: "What we do not list",
        sv: "Vad vi inte listar",
      },
      body: {
        en: [
          "Large producers that added a \"natural\" label without the farming and cellar discipline, and wines that are merely organic or cheap without a producer story. We name no wines here.",
        ],
        sv: [
          "Stora producenter som lagt till en \"natural\"-etikett utan odlings- och källardisciplin, och viner som bara är ekologiska eller lågt prissatta utan producenthistoria. Vi namnger inga viner här.",
        ],
      },
    },
  ],
  faqs: [
    {
      question: {
        en: "How do I find natural wine at Systembolaget?",
        sv: "Hur hittar jag naturvin på Systembolaget?",
      },
      answer: {
        en: "Search for \"naturvin\" in the assortment or filter on natural wine in the search filter. The results show wines that the producer or supplier itself calls natural wine.",
        sv: "Sök på \"naturvin\" i sortimentet eller filtrera på naturvin i sökfiltret. Träfflistan visar viner som producenten eller leverantören själv kallar naturvin.",
      },
    },
    {
      question: {
        en: "Is there a certification for natural wine?",
        sv: "Finns det en certifiering för naturvin?",
      },
      answer: {
        en: "There is no overarching certification. Formally any producer may call its wine natural wine, which is why we assess the producer and not the label.",
        sv: "Det finns ingen övergripande certifiering. Formellt får alla producenter kalla sitt vin för naturvin, därför bedömer vi producenten och inte etiketten.",
      },
    },
    {
      question: {
        en: "What does natural wine cost at Systembolaget?",
        sv: "Vad kostar naturvin på Systembolaget?",
      },
      answer: {
        en: "The wines on this list cost between {min} and {max} SEK.",
        sv: "Vinerna på den här listan kostar mellan {min} och {max} kr.",
      },
    },
  ],
  internalLinks: [
    {
      label: {
        en: "what is natural wine",
        sv: "vad är naturvin",
      },
      href: {
        en: "/guides/what-is-natural-wine",
        sv: "/guider/vad-ar-naturvin",
      },
    },
    {
      label: {
        en: "Buying natural wine online in Sweden",
        sv: "Köpa naturvin online i Sverige",
      },
      href: {
        en: "/guides/buy-natural-wine-online-sweden",
        sv: "/guider/kopa-naturvin-online",
      },
    },
  ],
  jsonLdAbout: {
    type: "Thing",
    name: "Natural wine",
  },
};

/**
 * Apply scores-flag-gated intro + meta on the parent Bästa article.
 * Other guides are returned unchanged.
 */
export function withBestNaturalWinesSystembolagetScoresCopy(
  content: GuideArticleContent,
  scoresEnabled: boolean = isSystembolagetGuideScoresEnabled(),
): GuideArticleContent {
  if (content.slug.en !== bestNaturalWinesSystembolagetArticle.slug.en) {
    return content;
  }
  const copy = bestNaturalWinesSystembolagetIntroCopy(scoresEnabled);
  return {
    ...content,
    meta: copy.meta,
    lede: copy.lede,
    hubCard: {
      ...content.hubCard,
      description: copy.hubDescription,
    },
  };
}
