import { SystembolagetAvailabilityLabel } from "@/components/guides/systembolaget-availability-label";
import { SystembolagetGuideBottle } from "@/components/guides/systembolaget-guide-bottle";
import { SystembolagetPactLink } from "@/components/guides/systembolaget-pact-link";
import {
  SystembolagetScoreInline,
  SystembolagetScoreTotalPill,
} from "@/components/guides/systembolaget-score-boxes";
import { SystembolagetOrderAssortmentGate } from "@/components/guides/systembolaget-order-assortment-gate";
import { SystembolagetStoreStockLabel } from "@/components/guides/systembolaget-store-stock-label";
import {
  formatGuidePrice,
  formatGuideVolumeMl,
  guideWineStyleLabel,
} from "@/lib/guides/systembolaget-guide-labels";
import { systembolagetGuideTableCols } from "@/lib/guides/systembolaget-guide-table-cols";
import { wineNameParts } from "@/lib/guides/systembolaget-wine-name";
import type { SystembolagetGuideWineWithScores } from "@/lib/systembolaget/attach-guide-scores";
import {
  formatGuideScore,
  hasDisplayableGuideScores,
} from "@/lib/systembolaget/guide-scores";
import { pactLinkForProduct } from "@/lib/systembolaget/guide-pact-links";
import {
  limitedAvailabilityLabel,
  systembolagetProductUrl,
} from "@/lib/systembolaget/guide-wines";
import type { AppLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

function localizePlaceName(name: string, locale: AppLocale): string {
  if (locale === "sv") return name;
  const map: Record<string, string> = {
    Österrike: "Austria",
    Sydafrika: "South Africa",
    Italien: "Italy",
    Frankrike: "France",
    Spanien: "Spain",
    Tyskland: "Germany",
    Portugal: "Portugal",
    Georgien: "Georgia",
    Grekland: "Greece",
    Ungern: "Hungary",
    Slovenien: "Slovenia",
    Kroatien: "Croatia",
    Australien: "Australia",
    "Nya Zeeland": "New Zealand",
    USA: "USA",
    Chile: "Chile",
    Argentina: "Argentina",
  };
  return map[name] ?? name;
}

function isOrderAssortment(text: string | null | undefined): boolean {
  const raw = text?.trim();
  if (!raw) return false;
  return raw.toLocaleLowerCase("sv-SE").startsWith("ordervar");
}

/**
 * Compact row for ranked places 21+ and for the Nya guide.
 * Two separate links (no nested anchors): Systembolaget covers the row;
 * PACT sits in the text column aligned with the wine name.
 */
export function SystembolagetGuideTableRow({
  wine,
  locale,
  showScores,
  rank,
  showRank = true,
  priority = false,
  /** Upcoming releases on Nya must not show store stock labels. */
  showStockLabel = true,
  className,
}: {
  wine: SystembolagetGuideWineWithScores;
  locale: AppLocale;
  showScores: boolean;
  rank?: number;
  showRank?: boolean;
  priority?: boolean;
  showStockLabel?: boolean;
  className?: string;
}) {
  const { producer, secondary } = wineNameParts(wine);
  const price = formatGuidePrice(wine.price);
  const styleDisplay =
    guideWineStyleLabel(wine, locale) || (locale === "sv" ? "Vin" : "Wine");
  const rawOrigin =
    wine.origin_level_1?.trim() || wine.country?.trim() || null;
  const origin = rawOrigin ? localizePlaceName(rawOrigin, locale) : null;
  const volume = formatGuideVolumeMl(wine.volume);
  const limited = limitedAvailabilityLabel(wine.availability_state, locale);
  const orderLabel = isOrderAssortment(wine.assortment_text)
    ? locale === "sv"
      ? "Ordervara"
      : "Order range"
    : null;
  const url = systembolagetProductUrl(wine.product_number);
  const pact = pactLinkForProduct(wine.product_number);
  const scoresVisible = showScores && hasDisplayableGuideScores(wine.scores);
  const scoresMissing = showScores && !scoresVisible;
  const tasteMissing = scoresVisible && wine.scores?.taste == null;
  const missingLabel = locale === "sv" ? "saknas" : "missing";
  const listName = secondary ? `${producer} ${secondary}` : producer;
  const ariaRank =
    showRank && rank != null
      ? locale === "sv"
        ? `Plats ${rank}: ${listName}`
        : `Place ${rank}: ${listName}`
      : listName;

  const mobileMeta = [styleDisplay, price, wine.vintage != null ? String(wine.vintage) : null]
    .filter(Boolean)
    .join(" · ");

  const desktopRegion = [
    origin,
    wine.vintage != null ? String(wine.vintage) : null,
    volume,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={cn(
        "relative border-b border-muted last:border-b-0",
        "md:hover:bg-background",
        className,
      )}
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={ariaRank}
        className={cn(
          "absolute inset-0 z-0 rounded-md",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
        )}
      />

      {/* Mobile */}
      <div className="relative z-[1] flex items-center gap-3 px-3 py-3 pointer-events-none md:hidden">
        {showRank && rank != null ? (
          <span
            className={cn(
              "shrink-0 text-[22px] font-semibold tabular-nums leading-none text-foreground",
              // Fixed 24px matches today's 1–2 digit places. Grow only for 100+.
              rank >= 100 ? "min-w-6" : "w-6",
            )}
          >
            {rank}
          </span>
        ) : null}
        <SystembolagetGuideBottle wine={wine} frame="table" priority={priority} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{producer}</p>
          <p className="text-[14.5px] font-semibold leading-snug text-foreground">
            {secondary ?? producer}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{mobileMeta}</p>
          {scoresVisible && wine.scores ? (
            <SystembolagetScoreInline scores={wine.scores} className="mt-1" />
          ) : null}
          {(limited || orderLabel) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {orderLabel ? (
                <SystembolagetOrderAssortmentGate
                  productId={wine.product_id}
                  enabled={showStockLabel}
                >
                  <SystembolagetAvailabilityLabel>
                    {orderLabel}
                  </SystembolagetAvailabilityLabel>
                </SystembolagetOrderAssortmentGate>
              ) : null}
              {limited ? (
                <SystembolagetAvailabilityLabel>
                  {limited}
                </SystembolagetAvailabilityLabel>
              ) : null}
            </div>
          )}
          {pact ? (
            <div className="pointer-events-auto mt-1.5">
              <SystembolagetPactLink
                link={pact}
                locale={locale}
                className="min-h-0 py-1 text-[13px]"
              />
            </div>
          ) : null}
          {showStockLabel ? (
            <div className="mt-1.5">
              <SystembolagetStoreStockLabel
                productId={wine.product_id}
                variant="table"
              />
            </div>
          ) : null}
        </div>
        {showScores ? (
          <SystembolagetScoreTotalPill
            total={wine.scores?.total ?? null}
            locale={locale}
            missing={scoresMissing || wine.scores?.total == null}
          />
        ) : null}
      </div>

      {/* Desktop */}
      <div
        className={cn(
          "relative z-[1] hidden items-center gap-3 px-4 py-3 pointer-events-none md:grid",
          systembolagetGuideTableCols({ showRank, showScores }),
        )}
      >
        {showRank && rank != null ? (
          <span className="text-lg font-semibold tabular-nums text-foreground">
            {rank}
          </span>
        ) : null}

        <div className="flex min-w-0 items-center gap-3">
          <SystembolagetGuideBottle wine={wine} frame="table" priority={priority} />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{producer}</p>
            <p className="text-sm font-semibold leading-snug text-foreground">
              {secondary ?? producer}
            </p>
            {orderLabel || limited ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {orderLabel ? (
                  <SystembolagetOrderAssortmentGate
                    productId={wine.product_id}
                    enabled={showStockLabel}
                  >
                    <SystembolagetAvailabilityLabel>
                      {orderLabel}
                    </SystembolagetAvailabilityLabel>
                  </SystembolagetOrderAssortmentGate>
                ) : null}
                {limited ? (
                  <SystembolagetAvailabilityLabel>
                    {limited}
                  </SystembolagetAvailabilityLabel>
                ) : null}
              </div>
            ) : null}
            {pact ? (
              <div className="pointer-events-auto mt-1">
                <SystembolagetPactLink
                  link={pact}
                  locale={locale}
                  className="min-h-0 whitespace-nowrap py-0.5 text-[13px]"
                />
              </div>
            ) : null}
            {showStockLabel ? (
              <div className="mt-1">
                <SystembolagetStoreStockLabel
                  productId={wine.product_id}
                  variant="table"
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 text-sm text-muted-foreground">
          <p className="text-foreground">{styleDisplay}</p>
          {desktopRegion ? (
            <p className="break-words">{desktopRegion}</p>
          ) : null}
        </div>

        <p className="whitespace-nowrap text-sm font-medium tabular-nums text-foreground">
          {price ?? "–"}
        </p>

        {showScores ? (
          <>
            <div className="text-[17px] font-semibold tabular-nums text-foreground">
              {tasteMissing ? (
                <>
                  <p className="text-muted-foreground">–</p>
                  <p className="mt-0.5 text-[10.5px] font-normal leading-none text-muted-foreground">
                    {missingLabel}
                  </p>
                </>
              ) : (
                <p>{scoresVisible ? wine.scores!.taste : "–"}</p>
              )}
            </div>
            <p className="text-[17px] font-semibold tabular-nums text-foreground">
              {scoresVisible ? formatGuideScore(wine.scores!.value) : "–"}
            </p>
            <p className="text-[17px] font-semibold tabular-nums text-foreground">
              {scoresVisible ? formatGuideScore(wine.scores!.heritage) : "–"}
            </p>
            <SystembolagetScoreTotalPill
              total={wine.scores?.total ?? null}
              locale={locale}
              missing={!scoresVisible}
              className="justify-self-start"
            />
          </>
        ) : null}

        <span
          aria-hidden
          className="text-sm text-muted-foreground"
        >
          ↗
        </span>
      </div>
    </div>
  );
}
