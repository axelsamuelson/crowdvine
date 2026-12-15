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
} as const;

/**
 * Variant B card score strip: Totalt | Taste | Value | Heritage.
 * Equal weight styling — only Totalt inverts to black.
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
      <div className="grid grid-cols-4 gap-px overflow-clip rounded-md border border-[#e0e0e0] bg-[#e0e0e0]">
        {cells.map((cell) => (
          <div
            key={cell.key}
            className={cn(
              "flex flex-col items-center justify-center px-1 py-2.5 text-center",
              cell.inverted
                ? "bg-foreground text-background"
                : "bg-[#f0f0f0] text-foreground",
            )}
          >
            <span
              className={cn(
                "font-semibold tabular-nums leading-none",
                cell.inverted
                  ? "text-[30px] md:text-[34px]"
                  : "text-[24px] md:text-[28px]",
              )}
            >
              {formatGuideScore(cell.value)}
            </span>
            <span
              className={cn(
                "mt-1 text-[10px] uppercase tracking-[0.08em]",
                cell.inverted ? "text-background/80" : "text-muted-foreground",
              )}
            >
              {LABELS[cell.key][locale]}
            </span>
          </div>
        ))}
      </div>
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
          ? "bg-[#e0e0e0] text-foreground"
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
  return (
    <p
      className={cn(
        "text-[11.5px] leading-snug text-muted-foreground",
        className,
      )}
    >
      <span>
        Taste{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {formatGuideScore(scores.taste)}
        </span>
      </span>
      <span className="mx-1.5">·</span>
      <span>
        Value{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {formatGuideScore(scores.value)}
        </span>
      </span>
      <span className="mx-1.5">·</span>
      <span>
        Heritage{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {formatGuideScore(scores.heritage)}
        </span>
      </span>
    </p>
  );
}
