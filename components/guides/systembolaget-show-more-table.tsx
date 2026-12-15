"use client";

import { useState } from "react";

import { SystembolagetGuideTableRow } from "@/components/guides/systembolaget-guide-table-row";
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
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  /** 1-based rank of the first table wine (usually 21). */
  startRank: number;
}) {
  const [visibleCount, setVisibleCount] = useState(
    Math.min(PAGE_SIZE, wines.length),
  );
  const total = wines.length;
  const showingEnd = startRank - 1 + visibleCount;
  const showingStart = startRank;
  const hasMore = visibleCount < total;

  return (
    <div>
      {showScores ? (
        <p className="mb-3 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:hidden">
          {locale === "sv" ? "Skala 0–100" : "Scale 0–100"}
        </p>
      ) : null}

      <div className="overflow-clip rounded-md bg-card">
        {showScores ? (
          <div
            className="hidden border-b border-[#e0e0e0] px-4 py-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:grid md:grid-cols-[48px_minmax(0,1.4fr)_170px_64px_72px_72px_72px_68px_24px] md:gap-3"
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
            className="hidden border-b border-[#e0e0e0] px-4 py-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:grid md:grid-cols-[48px_minmax(0,1fr)_170px_64px_24px] md:gap-3"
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
            const rank = startRank + index;
            const hidden = index >= visibleCount;
            return (
              <li key={wine.id} hidden={hidden} className={hidden ? undefined : undefined}>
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
            className="inline-flex h-12 min-w-[12rem] items-center justify-center rounded-md border border-foreground bg-card px-5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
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
            ? `Visar ${showingStart}–${showingEnd} av ${startRank - 1 + total}`
            : `Showing ${showingStart}–${showingEnd} of ${startRank - 1 + total}`}
        </p>
      </div>
    </div>
  );
}
