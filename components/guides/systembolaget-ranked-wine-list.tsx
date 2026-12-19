"use client";

import { SystembolagetRankedCard } from "@/components/guides/systembolaget-ranked-card";
import { SystembolagetShowMoreTable } from "@/components/guides/systembolaget-show-more-table";
import { SystembolagetStoreStockBar } from "@/components/guides/systembolaget-store-stock-bar";
import {
  SystembolagetStoreStockProvider,
  useSystembolagetStoreStock,
} from "@/components/guides/systembolaget-store-stock-context";
import { SystembolagetStoreStockFilterStatus } from "@/components/guides/systembolaget-store-stock-filter-status";
import type { SystembolagetGuideWineWithScores } from "@/lib/systembolaget/attach-guide-scores";
import { stockProductIdsForGuideWines } from "@/lib/systembolaget/guide-store-stock-ui";
import type { AppLocale } from "@/lib/i18n/locale";

const RANKED_CARD_LIMIT = 20;

function RankedWineListBody({
  wines,
  locale,
  showScores,
  showFacts,
  anchorIds,
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  showFacts: boolean;
  anchorIds: ReadonlyMap<number, string> | null;
}) {
  const { enabled, inStockOnly, isInStock, stock } = useSystembolagetStoreStock();

  const filterActive =
    enabled && inStockOnly && stock.status === "ready";

  const ranked = wines.map((wine, index) => ({
    wine,
    rank: index + 1,
  }));

  const visible = filterActive
    ? ranked.filter(({ wine }) => isInStock(wine.product_id))
    : ranked;

  const cardEntries = visible.filter(({ rank }) => rank <= RANKED_CARD_LIMIT);
  const tableEntries = visible.filter(({ rank }) => rank > RANKED_CARD_LIMIT);
  const showTable = wines.length > RANKED_CARD_LIMIT;

  return (
    <>
      <SystembolagetStoreStockBar className="mb-6" />
      <SystembolagetStoreStockFilterStatus
        visibleCount={visible.length}
        totalCount={wines.length}
      />

      {filterActive && visible.length === 0 ? null : (
        <>
          {showTable || cardEntries.length > 0 ? (
            <div className="mb-4 mt-4 flex items-baseline justify-between gap-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {locale === "sv"
                  ? `Plats 1–${Math.min(RANKED_CARD_LIMIT, wines.length)}`
                  : `Places 1–${Math.min(RANKED_CARD_LIMIT, wines.length)}`}
              </p>
            </div>
          ) : null}
          <ol className="list-none space-y-6 p-0 md:space-y-8">
            {cardEntries.map(({ wine, rank }) => (
              <li
                key={wine.id}
                id={showFacts ? anchorIds?.get(wine.id) : undefined}
              >
                <SystembolagetRankedCard
                  wine={wine}
                  rank={rank}
                  locale={locale}
                  priority={rank <= 3}
                  showScores={showScores}
                />
              </li>
            ))}
          </ol>
          {showTable && tableEntries.length > 0 ? (
            <section className="mt-12">
              <div className="border-t-2 border-foreground pt-6">
                <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {locale === "sv"
                    ? `Plats ${RANKED_CARD_LIMIT + 1}–${wines.length}`
                    : `Places ${RANKED_CARD_LIMIT + 1}–${wines.length}`}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground md:text-[30px]">
                  {locale === "sv"
                    ? "Fler viner värda att känna till"
                    : "More wines worth knowing"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {showScores
                    ? locale === "sv"
                      ? "Samma betyg, mindre text."
                      : "Same scores, less text."
                    : locale === "sv"
                      ? "Samma urval, mer kompakt."
                      : "Same selection, more compact."}
                </p>
              </div>
              <div className="mt-6">
                <SystembolagetShowMoreTable
                  wines={tableEntries.map(({ wine }) => wine)}
                  ranks={tableEntries.map(({ rank }) => rank)}
                  locale={locale}
                  showScores={showScores}
                  startRank={RANKED_CARD_LIMIT + 1}
                />
              </div>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

/**
 * Client wine list for ranked Systembolaget guides: stock toggle bar +
 * cards (1–20) + compact table (21+), with optional in-stock filtering
 * that preserves original rank numbers.
 */
export function SystembolagetRankedWineList({
  wines,
  locale,
  showScores,
  showFacts = false,
  anchorIds,
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  showFacts?: boolean;
  /** Serialized as Array for RSC → client boundary. */
  anchorIds?: ReadonlyArray<[number, string]> | null;
}) {
  const productIds = stockProductIdsForGuideWines(wines);
  const anchorMap =
    anchorIds && anchorIds.length > 0 ? new Map(anchorIds) : null;

  return (
    <SystembolagetStoreStockProvider
      locale={locale}
      productIds={productIds}
    >
      <RankedWineListBody
        wines={wines}
        locale={locale}
        showScores={showScores}
        showFacts={showFacts}
        anchorIds={anchorMap}
      />
    </SystembolagetStoreStockProvider>
  );
}
