"use client";

import { useState } from "react";

import { SystembolagetGuideTableRow } from "@/components/guides/systembolaget-guide-table-row";
import {
  systembolagetGuideTableHeaderClassName,
  systembolagetGuideTableShellClassName,
} from "@/lib/guides/systembolaget-guide-table-cols";
import type { SystembolagetGuideWineWithScores } from "@/lib/systembolaget/attach-guide-scores";
import type { AppLocale } from "@/lib/i18n/locale";

const PAGE_SIZE = 20;

/**
 * Places 21+ table. All rows stay in the HTML (later pages use `hidden`)
 * so crawlers see the full list. "Visa 20 viner till" reveals the next page.
 */
export function SystembolagetShowMoreTable({
  wines,
  locale,
  showScores,
  startRank,
  ranks,
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  /** 1-based rank of the first table wine (usually 21). Used when `ranks` is omitted. */
  startRank: number;
  /**
   * Optional explicit ranks (same length as `wines`) so in-stock filtering can
   * skip ranks without renumbering.
   */
  ranks?: readonly number[];
}) {
  const [visibleCount, setVisibleCount] = useState(
    Math.min(PAGE_SIZE, wines.length),
  );
  const total = wines.length;
  const firstRank = ranks?.[0] ?? startRank;
  const lastVisibleRank =
    ranks?.[Math.min(visibleCount, total) - 1] ??
    startRank - 1 + Math.min(visibleCount, total);
  const overallLast =
    ranks && ranks.length > 0
      ? ranks[ranks.length - 1]!
      : startRank - 1 + total;
  const hasMore = visibleCount < total;
  const cols = { showRank: true, showScores };

  return (
    <div>
      {showScores ? (
        <p className="mb-3 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:hidden">
          {locale === "sv" ? "Skala 0–100" : "Scale 0–100"}
        </p>
      ) : null}

      <div className={systembolagetGuideTableShellClassName()}>
        {showScores ? (
          <div
            className={systembolagetGuideTableHeaderClassName(cols)}
            aria-hidden
          >
            <span>{locale === "sv" ? "Plats" : "Place"}</span>
            <span>{locale === "sv" ? "Vin" : "Wine"}</span>
            <span>{locale === "sv" ? "Stil · Region" : "Style · Region"}</span>
            <span>{locale === "sv" ? "Pris" : "Price"}</span>
            <span>Taste</span>
            <span>Value</span>
            <span>Heritage</span>
            <span>Totalt</span>
            <span />
          </div>
        ) : (
          <div
            className={systembolagetGuideTableHeaderClassName(cols)}
            aria-hidden
          >
            <span>{locale === "sv" ? "Plats" : "Place"}</span>
            <span>{locale === "sv" ? "Vin" : "Wine"}</span>
            <span>{locale === "sv" ? "Stil · Region" : "Style · Region"}</span>
            <span>{locale === "sv" ? "Pris" : "Price"}</span>
            <span />
          </div>
        )}

        <ol className="list-none p-0">
          {wines.map((wine, index) => {
            const rank = ranks?.[index] ?? startRank + index;
            const hidden = index >= visibleCount;
            return (
              <li key={wine.id} hidden={hidden}>
                <SystembolagetGuideTableRow
                  wine={wine}
                  locale={locale}
                  showScores={showScores}
                  rank={rank}
                  showRank
                />
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-6">
        {hasMore ? (
          <button
            type="button"
            className="inline-flex h-12 min-w-[12rem] items-center justify-center rounded-md border border-foreground bg-popover px-5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
            onClick={() =>
              setVisibleCount((current) =>
                Math.min(current + PAGE_SIZE, total),
              )
            }
          >
            {locale === "sv" ? "Visa 20 viner till" : "Show 20 more wines"}
          </button>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {locale === "sv"
            ? `Visar ${firstRank}–${lastVisibleRank} av ${overallLast}`
            : `Showing ${firstRank}–${lastVisibleRank} of ${overallLast}`}
        </p>
      </div>
    </div>
  );
}
