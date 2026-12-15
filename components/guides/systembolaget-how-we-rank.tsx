import type { AppLocale } from "@/lib/i18n/locale";

const COPY = {
  title: { sv: "Så rankar vi", en: "How we rank" },
  body: {
    sv: "Varje vin får tre betyg: Taste, Value och Heritage. De tre betygen väger lika mycket. Totalbetyget är snittet av dem och avgör placeringen i listan.",
    en: "Each wine gets three scores: Taste, Value and Heritage. The three scores weigh equally. The total is their average and sets the place on the list.",
  },
  rows: [
    {
      key: "Taste",
      sv: "Hur gott vinet är i glaset.",
      en: "How good the wine is in the glass.",
    },
    {
      key: "Value",
      sv: "Vad du får för pengarna.",
      en: "What you get for the money.",
    },
    {
      key: "Heritage",
      sv: "Producentens och vinets historia.",
      en: "The producer and the wine's history.",
    },
  ],
  details: {
    sv: "Så räknar vi, i detalj",
    en: "How we calculate, in detail",
  },
  detailsBody: {
    sv: "Totalbetyget är det avrundade snittet av Taste, Value och Heritage (heltal 0–100). Saknas något betyg visas ingen total. Placeringen följer totalbetyget; vid lika snitt behålls den redaktionella ordningen.",
    en: "The total is the rounded mean of Taste, Value and Heritage (integers 0–100). If any score is missing, no total is shown. Placement follows the total; equal means keep the editorial order.",
  },
} as const;

/**
 * Placeholder "Så rankar vi" card. Only render when the scores feature flag
 * is on and the page has visible scores. Copy owned by Margaux.
 */
export function SystembolagetHowWeRank({ locale }: { locale: AppLocale }) {
  return (
    <section
      className="mt-8 rounded-md border border-border bg-popover p-4 md:p-5"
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
          <span>{COPY.details[locale]}</span>
          <span aria-hidden className="text-muted-foreground">
            ▾
          </span>
        </summary>
        <p className="pb-3 text-sm leading-relaxed text-muted-foreground">
          {COPY.detailsBody[locale]}
        </p>
      </details>
    </section>
  );
}
