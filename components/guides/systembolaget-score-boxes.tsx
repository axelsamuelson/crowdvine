import {
  formatGuideScore,
  type GuideScores,
} from "@/lib/systembolaget/guide-scores";
import type { AppLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

const LABELS = {
  total: { sv: "TOTALT", en: "TOTAL" },
  taste: { sv: "TASTE", en: "TASTE" },
  value: { sv: "VALUE", en: "VALUE" },
  heritage: { sv: "HERITAGE", en: "HERITAGE" },
  scale: { sv: "BETYG · SKALA 0–100", en: "SCORES · SCALE 0–100" },
  example: { sv: "EXEMPELDATA", en: "SAMPLE DATA" },
  tasteMissing: { sv: "Taste saknas", en: "Taste missing" },
  averageOfTwo: { sv: "Snitt av 2 betyg", en: "Average of 2 scores" },
} as const;

/**
 * Variant B card score strip: Totalt | Taste | Value | Heritage.
 * Equal weight styling — only Totalt inverts to black.
 * Missing Taste uses "Taste saknas" / "Taste missing"; scoreCount 2
 * shows "Snitt av 2 betyg" / "Average of 2 scores" under the total.
 * Never render score sources publicly.
 */
export function SystembolagetScoreBoxes({
  scores,
  locale,
  className,
}: {
  scores: GuideScores;
  locale: AppLocale;
  className?: string;
}) {
  const tasteMissing = scores.taste == null;
  const showAverageOfTwo = scores.scoreCount === 2 && scores.total != null;

  const cells: {
    key: keyof typeof LABELS;
    value: number | null;
    inverted: boolean;
  }[] = [
    { key: "total", value: scores.total, inverted: true },
    { key: "taste", value: scores.taste, inverted: false },
    { key: "value", value: scores.value, inverted: false },
    { key: "heritage", value: scores.heritage, inverted: false },
  ];

  return (
    <div className={cn("mt-4", className)}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          {LABELS.scale[locale]}
        </p>
        {scores.isExample ? (
          <span className="rounded border border-dashed border-border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            {LABELS.example[locale]}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-4 gap-px overflow-clip rounded-md border border-muted bg-muted">
        {cells.map((cell) => {
          const isMissingTaste = cell.key === "taste" && tasteMissing;
          return (
            <div
              key={cell.key}
              className={cn(
                "flex flex-col items-center justify-center px-1 py-2.5 text-center",
                cell.inverted
                  ? "bg-foreground text-background"
                  : "bg-background text-foreground",
              )}
            >
              <span
                className={cn(
                  "font-semibold tabular-nums leading-none",
                  cell.inverted
                    ? "text-[30px] md:text-[34px]"
                    : "text-[24px] md:text-[28px]",
                  isMissingTaste && "text-muted-foreground",
                )}
              >
                {formatGuideScore(cell.value)}
              </span>
              <span
                className={cn(
                  "mt-1 text-[10px] uppercase tracking-[0.08em]",
                  cell.inverted
                    ? "text-background/80"
                    : isMissingTaste
                      ? "normal-case tracking-normal text-muted-foreground"
                      : "text-muted-foreground",
                )}
              >
                {isMissingTaste
                  ? LABELS.tasteMissing[locale]
                  : LABELS[cell.key][locale]}
              </span>
            </div>
          );
        })}
      </div>
      {showAverageOfTwo ? (
        <p className="mt-2 text-[12.5px] font-medium leading-snug text-foreground">
          {LABELS.averageOfTwo[locale]}
          <span className="ml-1.5 tabular-nums">{scores.total}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Compact total pill for table / Nya rows. */
export function SystembolagetScoreTotalPill({
  total,
  locale,
  missing,
  className,
}: {
  total: number | null;
  locale: AppLocale;
  missing?: boolean;
  className?: string;
}) {
  const empty = missing || total == null;
  return (
    <div
      className={cn(
        "flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md md:h-9 md:w-14",
        empty
          ? "bg-muted text-foreground"
          : "bg-foreground text-background",
        className,
      )}
      aria-label={
        empty
          ? locale === "sv"
            ? "Totalt saknas"
            : "Total missing"
          : locale === "sv"
            ? `Totalt ${total}`
            : `Total ${total}`
      }
    >
      <span className="text-base font-semibold tabular-nums leading-none md:text-lg">
        {formatGuideScore(total)}
      </span>
      <span className="mt-0.5 text-[9px] uppercase tracking-[0.06em] opacity-80">
        {LABELS.total[locale]}
      </span>
    </div>
  );
}

/** Inline Taste · Value · Heritage for mobile table rows. */
export function SystembolagetScoreInline({
  scores,
  className,
}: {
  scores: GuideScores;
  className?: string;
}) {
  const tasteDisplay =
    scores.taste == null ? (
      <span className="text-muted-foreground">–</span>
    ) : (
      <span className="font-semibold text-foreground tabular-nums">
        {scores.taste}
      </span>
    );

  return (
    <p
      className={cn(
        "text-[11.5px] leading-snug text-muted-foreground",
        className,
      )}
    >
      <span className="whitespace-nowrap">
        Taste {tasteDisplay}
      </span>
      <span className="mx-1.5">·</span>
      <span className="whitespace-nowrap">
        Value{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {formatGuideScore(scores.value)}
        </span>
      </span>
      <span className="mx-1.5">·</span>
      <span className="whitespace-nowrap">
        Heritage{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {formatGuideScore(scores.heritage)}
        </span>
      </span>
    </p>
  );
}
