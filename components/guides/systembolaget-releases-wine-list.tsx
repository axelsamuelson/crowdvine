"use client";

import { SystembolagetGuideTableRow } from "@/components/guides/systembolaget-guide-table-row";
import { SystembolagetStoreStockBar } from "@/components/guides/systembolaget-store-stock-bar";
import {
  SystembolagetStoreStockProvider,
  useSystembolagetStoreStock,
} from "@/components/guides/systembolaget-store-stock-context";
import { SystembolagetStoreStockFilterStatus } from "@/components/guides/systembolaget-store-stock-filter-status";
import {
  formatReleasedWeekHeading,
  formatUpcomingReleaseHeading,
  type NewGuideCalendar,
} from "@/lib/guides/systembolaget-release-groups";
import {
  systembolagetGuideTableHeaderClassName,
  systembolagetGuideTableShellClassName,
} from "@/lib/guides/systembolaget-guide-table-cols";
import type { SystembolagetGuideWineWithScores } from "@/lib/systembolaget/attach-guide-scores";
import type { AppLocale } from "@/lib/i18n/locale";

function SectionLabel({
  label,
  heading,
  headingId,
}: {
  label: string;
  heading: string;
  headingId: string;
}) {
  return (
    <div className="border-t-2 border-foreground pt-6">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <h2
        id={headingId}
        className="mt-2 text-2xl font-semibold tracking-tight md:text-[30px]"
      >
        {heading}
      </h2>
    </div>
  );
}

function WineRows({
  wines,
  locale,
  showScores,
  startIndex,
  showColumnHeader = false,
  showStockLabel = true,
}: {
  wines: readonly SystembolagetGuideWineWithScores[];
  locale: AppLocale;
  showScores: boolean;
  startIndex: number;
  showColumnHeader?: boolean;
  showStockLabel?: boolean;
}) {
  const cols = { showRank: false as const, showScores };

  if (wines.length === 0) return null;

  return (
    <div className={systembolagetGuideTableShellClassName("mt-4")}>
      {showColumnHeader ? (
        showScores ? (
          <div
            className={systembolagetGuideTableHeaderClassName(cols)}
            aria-hidden
          >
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
            <span>{locale === "sv" ? "Vin" : "Wine"}</span>
            <span>{locale === "sv" ? "Stil · Region" : "Style · Region"}</span>
            <span>{locale === "sv" ? "Pris" : "Price"}</span>
            <span />
          </div>
        )
      ) : null}
      <ol className="list-none p-0">
        {wines.map((wine, index) => (
          <li key={wine.id}>
            <SystembolagetGuideTableRow
              wine={wine}
              locale={locale}
              showScores={showScores}
              showRank={false}
              priority={startIndex + index < 3}
              showStockLabel={showStockLabel}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function filterGroupWines(
  wines: readonly SystembolagetGuideWineWithScores[],
  filterActive: boolean,
  isInStock: (productNumber: string) => boolean,
): SystembolagetGuideWineWithScores[] {
  if (!filterActive) return [...wines];
  return wines.filter((wine) => isInStock(wine.product_number));
}

function ReleasesWineListBody({
  calendar,
  locale,
  showScores,
}: {
  calendar: NewGuideCalendar<SystembolagetGuideWineWithScores>;
  locale: AppLocale;
  showScores: boolean;
}) {
  const { enabled, inStockOnly, isInStock, stock } =
    useSystembolagetStoreStock();

  const filterActive =
    enabled && inStockOnly && stock.status === "ready";

  const upcoming = calendar.upcoming.map((group) => ({
    ...group,
    wines: filterGroupWines(group.wines, filterActive, isInStock),
  }));
  const recentByWeek = calendar.recentByWeek.map((group) => ({
    ...group,
    wines: filterGroupWines(group.wines, filterActive, isInStock),
  }));
  const older = filterGroupWines(calendar.older, filterActive, isInStock);
  const undated = filterGroupWines(calendar.undated, filterActive, isInStock);

  const totalCount =
    calendar.upcoming.reduce((sum, g) => sum + g.wines.length, 0) +
    calendar.recentByWeek.reduce((sum, g) => sum + g.wines.length, 0) +
    calendar.older.length +
    calendar.undated.length;

  const visibleCount =
    upcoming.reduce((sum, g) => sum + g.wines.length, 0) +
    recentByWeek.reduce((sum, g) => sum + g.wines.length, 0) +
    older.length +
    undated.length;

  let rowIndex = 0;
  let columnHeaderPending = true;
  const takeColumnHeader = () => {
    if (!columnHeaderPending) return false;
    columnHeaderPending = false;
    return true;
  };

  return (
    <>
      <SystembolagetStoreStockBar className="mt-8" />
      <SystembolagetStoreStockFilterStatus
        visibleCount={visibleCount}
        totalCount={totalCount}
      />

      {filterActive && visibleCount === 0 ? null : (
        <div className="mt-10 space-y-12">
          {upcoming.map((group) => {
            if (group.wines.length === 0) return null;
            const headingId = `releases-upcoming-${group.dateKey}`;
            const start = rowIndex;
            rowIndex += group.wines.length;
            return (
              <section key={headingId} aria-labelledby={headingId}>
                <SectionLabel
                  label={locale === "sv" ? "Kommande" : "Upcoming"}
                  heading={formatUpcomingReleaseHeading(group.dateKey, locale)}
                  headingId={headingId}
                />
                <WineRows
                  wines={group.wines}
                  locale={locale}
                  showScores={showScores}
                  startIndex={start}
                  showColumnHeader={takeColumnHeader()}
                  showStockLabel={false}
                />
              </section>
            );
          })}

          {recentByWeek.map((group) => {
            if (group.wines.length === 0) return null;
            const headingId = `releases-week-${group.isoYear}-${group.isoWeek}`;
            const start = rowIndex;
            rowIndex += group.wines.length;
            return (
              <section key={headingId} aria-labelledby={headingId}>
                <SectionLabel
                  label={
                    locale === "sv" ? "Nyligen släppt" : "Recently released"
                  }
                  heading={formatReleasedWeekHeading(group.isoWeek, locale)}
                  headingId={headingId}
                />
                <WineRows
                  wines={group.wines}
                  locale={locale}
                  showScores={showScores}
                  startIndex={start}
                  showColumnHeader={takeColumnHeader()}
                  showStockLabel
                />
              </section>
            );
          })}

          {older.length > 0 ? (
            <section aria-labelledby="releases-older">
              <SectionLabel
                label={
                  locale === "sv" ? "Tidigare släpp" : "Earlier releases"
                }
                heading={
                  locale === "sv"
                    ? "Släppt för mer än 60 dagar sedan"
                    : "Released more than 60 days ago"
                }
                headingId="releases-older"
              />
              <WineRows
                wines={older}
                locale={locale}
                showScores={showScores}
                startIndex={rowIndex}
                showColumnHeader={takeColumnHeader()}
                showStockLabel
              />
            </section>
          ) : null}

          {undated.length > 0 ? (
            <section aria-labelledby="releases-undated">
              <SectionLabel
                label={locale === "sv" ? "Ordervaror" : "Order range"}
                heading={
                  locale === "sv" ? "Utan släppdatum" : "Without a release date"
                }
                headingId="releases-undated"
              />
              <WineRows
                wines={undated}
                locale={locale}
                showScores={showScores}
                startIndex={rowIndex + older.length}
                showColumnHeader={takeColumnHeader()}
                showStockLabel
              />
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}

/**
 * Nya / releases wine list with store stock toggle (below summary, above Kommande).
 * Upcoming rows never show stock labels.
 */
export function SystembolagetReleasesWineList({
  calendar,
  locale,
  showScores,
}: {
  calendar: NewGuideCalendar<SystembolagetGuideWineWithScores>;
  locale: AppLocale;
  showScores: boolean;
}) {
  const productNumbers = [
    ...calendar.upcoming.flatMap((g) => g.wines.map((w) => w.product_number)),
    ...calendar.recentByWeek.flatMap((g) =>
      g.wines.map((w) => w.product_number),
    ),
    ...calendar.older.map((w) => w.product_number),
    ...calendar.undated.map((w) => w.product_number),
  ];

  return (
    <SystembolagetStoreStockProvider
      locale={locale}
      productNumbers={productNumbers}
    >
      <ReleasesWineListBody
        calendar={calendar}
        locale={locale}
        showScores={showScores}
      />
    </SystembolagetStoreStockProvider>
  );
}
