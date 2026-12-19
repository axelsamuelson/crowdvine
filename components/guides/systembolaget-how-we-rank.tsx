import type { AppLocale } from "@/lib/i18n/locale";

const COPY = {
  title: { sv: "Så rankar vi", en: "How we rank" },
  body: {
    sv: "Varje vin får tre betyg på skalan 0–100: Taste, Value och Heritage. De tre betygen väger lika mycket, och totalbetyget är det avrundade snittet som avgör placeringen i listan. Saknas Taste räknas totalbetyget på de två betyg som finns (minst två av tre krävs).",
    en: "Each wine receives three scores on a 0–100 scale: Taste, Value and Heritage. All three carry equal weight, and the overall score is their rounded average, which sets the ranking. If Taste is missing, the overall score is the average of the two available scores (at least two of three are required).",
  },
  rows: [
    {
      key: "Taste",
      sv: "Hur vinet har tagits emot smakmässigt, omräknat till en gemensam 100-poängsskala utifrån oberoende omdömen och publikbetyg.",
      en: "How the wine has been received in the glass, converted to a shared 100-point scale from independent reviews and audience ratings.",
    },
    {
      key: "Value",
      sv: "Hur mycket kvalitet du får i förhållande till Systembolagets pris per 750 ml.",
      en: "How much quality you get relative to Systembolaget's price per 750 ml.",
    },
    {
      key: "Heritage",
      sv: "Producentens hantverk och ursprung utifrån verifierade fakta om odling, naturlig vinifiering och småskaligt arbete.",
      en: "The producer's craft and origin based on verified facts on farming, natural vinification and small-scale work.",
    },
  ],
  details: {
    sv: "Så räknar vi, i detalj",
    en: "How we calculate, in detail",
  },
  detailsParagraphs: {
    sv: [
      'Alla tre delbetyg anges som heltal från 0 till 100 och väger lika tungt. Totalbetyget är det avrundade medelvärdet av de betyg som finns för vinet. Minst två av tre betyg krävs; när Taste saknas märks totalbetyget med "Snitt av 2 betyg". Vid lika totalbetyg avgör först det oavrundade snittet, och därefter rankas viner med tre betyg före viner med två.',
      "Taste bygger på samlade oberoende omdömen och publikbetyg omräknade till 0–100. Om underlaget gäller en annan årgång än den aktuella på Systembolaget anges det under kortet, och om underlaget inte räcker lämnas Taste blankt.",
      "Value beräknas utifrån vinets kvalitet i förhållande till Systembolagets pris per 750 ml. Det gör att tillgängliga vardagsviner kan ranka lika högt som dyrare flaskor.",
      "Heritage bedöms utifrån verifierade uppgifter om odlingsmetod och eventuell certifiering, naturlig vinifiering (som spontanjäsning och minimala tillsatser) samt producentens historik och småskaliga arbete.",
    ],
    en: [
      'All three sub-scores are whole numbers from 0 to 100 with equal weight. The overall score is the rounded average of the scores available for the wine. At least two of three scores are required; when Taste is missing, the overall score is marked "Average of 2 scores". If two wines share the same rounded total, the unrounded average decides first, followed by wines with three scores ahead of wines with two.',
      "Taste draws on independent reviews and audience ratings converted to a 0–100 scale. When the underlying data covers a different vintage than the one currently at Systembolaget, this is noted beneath the card; when there is not enough data, Taste is left blank.",
      "Value is calculated from the wine's quality relative to Systembolaget's price per 750 ml. This allows everyday natural wines to rank alongside higher-priced bottles.",
      "Heritage is based on verified information on farming and any certification, natural vinification (such as spontaneous fermentation and minimal additives), and the producer's track record and small-scale work.",
    ],
  },
} as const;

/**
 * "Så rankar vi" / "How we rank" explainer. Only render when the scores
 * feature flag is on and the page has visible scores. Copy: Margaux
 * (approved Inès + Alex SEO/AEO). Uses native details/summary for SSR HTML.
 */
export function SystembolagetHowWeRank({ locale }: { locale: AppLocale }) {
  return (
    <section
      className="mt-6 rounded-md border border-border bg-popover p-4 md:mt-8 md:p-5"
      aria-labelledby="how-we-rank-heading"
    >
      <h2
        id="how-we-rank-heading"
        className="text-base font-semibold tracking-tight text-foreground"
      >
        {COPY.title[locale]}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">
        {COPY.body[locale]}
      </p>
      <dl className="mt-4 space-y-2">
        {COPY.rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 text-sm"
          >
            <dt className="font-medium text-foreground">{row.key}</dt>
            <dd className="text-muted-foreground">{row[locale]}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-4 border-t border-border pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-foreground marker:content-none [&::-webkit-details-marker]:hidden">
          <span className="tracking-normal">{COPY.details[locale]}</span>
          <span aria-hidden className="text-muted-foreground">
            ▾
          </span>
        </summary>
        <div className="space-y-3 pb-3 text-sm leading-relaxed text-muted-foreground">
          {COPY.detailsParagraphs[locale].map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </details>
    </section>
  );
}
