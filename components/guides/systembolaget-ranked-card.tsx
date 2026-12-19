import { SystembolagetAvailabilityLabel } from "@/components/guides/systembolaget-availability-label";
import { SystembolagetGuideBottle } from "@/components/guides/systembolaget-guide-bottle";
import { SystembolagetPactLink } from "@/components/guides/systembolaget-pact-link";
import { SystembolagetScoreBoxes } from "@/components/guides/systembolaget-score-boxes";
import { SystembolagetOrderAssortmentGate } from "@/components/guides/systembolaget-order-assortment-gate";
import { SystembolagetStoreStockLabel } from "@/components/guides/systembolaget-store-stock-label";
import {
  cardStyleBadge,
  formatGuidePrice,
  formatGuideVolumeMl,
} from "@/lib/guides/systembolaget-guide-labels";
import { wineNameParts } from "@/lib/guides/systembolaget-wine-name";
import { resolveRankTokens } from "@/lib/guides/resolve-rank-tokens";
import type { SystembolagetGuideWineWithScores } from "@/lib/systembolaget/attach-guide-scores";
import {
  hasDisplayableGuideScores,
  shouldShowTasteVintageNote,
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

function metaLine(
  wine: SystembolagetGuideWineWithScores,
  locale: AppLocale,
): string {
  const rawOrigin =
    wine.origin_level_1?.trim() || wine.country?.trim() || null;
  const origin = rawOrigin ? localizePlaceName(rawOrigin, locale) : null;
  return [
    wine.vintage != null ? String(wine.vintage) : null,
    origin,
    formatGuideVolumeMl(wine.volume),
  ]
    .filter(Boolean)
    .join(" · ");
}

function assortmentBadge(
  assortmentText: string | null,
  locale: AppLocale,
): string | null {
  const raw = assortmentText?.trim();
  if (!raw) return null;
  const lower = raw.toLocaleLowerCase("sv-SE");
  if (lower.startsWith("ordervar")) {
    return locale === "sv" ? "ORDERVARA" : "ORDER RANGE";
  }
  return null;
}

/**
 * Variant B ranked card (places 1–20). No rank-change arrows at launch.
 * Never display score sources publicly.
 */
export function SystembolagetRankedCard({
  wine,
  rank,
  locale,
  priority,
  showScores,
}: {
  wine: SystembolagetGuideWineWithScores;
  rank: number;
  locale: AppLocale;
  priority: boolean;
  showScores: boolean;
}) {
  const { producer, secondary } = wineNameParts(wine);
  const price = formatGuidePrice(wine.price);
  const meta = metaLine(wine, locale);
  const styleBadge = cardStyleBadge(wine, locale);
  const limited = limitedAvailabilityLabel(wine.availability_state, locale);
  const assortment = assortmentBadge(wine.assortment_text, locale);
  const rawNote =
    locale === "en"
      ? wine.editorial_note_en?.trim() || wine.editorial_note_sv.trim()
      : wine.editorial_note_sv.trim();
  const rawProducerNote =
    locale === "en"
      ? wine.producer_note_en?.trim() || wine.producer_note_sv?.trim() || null
      : wine.producer_note_sv?.trim() || null;
  const producerNote = resolveRankTokens(
    rawProducerNote,
    wine.top_100_producer_name,
  );
  const url = systembolagetProductUrl(wine.product_number);
  const pact = pactLinkForProduct(wine.product_number);
  const scoresVisible = showScores && hasDisplayableGuideScores(wine.scores);
  const showVintageNote =
    scoresVisible &&
    wine.scores != null &&
    shouldShowTasteVintageNote(
      rank,
      wine.scores.tasteSourceVintage,
      wine.vintage,
    );
  const cta =
    locale === "sv" ? "Visa på Systembolaget\u00a0↗" : "View at Systembolaget\u00a0↗";
  const clampNote = rank >= 4;

  return (
    <article
      className={cn(
        "group relative rounded-md bg-popover",
        "md:transition-[box-shadow] md:duration-150",
        "md:hover:shadow-[inset_0_0_0_1px_hsl(var(--foreground))]",
      )}
    >
      <div className="grid md:grid-cols-[268px_minmax(0,1fr)]">
        <div className="relative">
          <div className="absolute left-3 top-3 z-10 md:left-4 md:top-4">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {locale === "sv" ? "Plats" : "Place"}
            </p>
            <p
              className="text-[52px] font-semibold leading-none tabular-nums text-foreground md:text-[60px]"
              aria-label={
                locale === "sv" ? `Plats ${rank}` : `Rank ${rank}`
              }
            >
              {rank}
            </p>
          </div>
          <SystembolagetGuideBottle
            wine={wine}
            priority={priority}
            frame="card"
            styleBadge={styleBadge}
          />
        </div>

        <div className="flex min-w-0 flex-col p-4 md:px-7 md:py-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="m-0 min-w-0 text-[19px] leading-snug tracking-tight md:text-2xl">
              <span className="font-semibold text-foreground">{producer}</span>
              {secondary ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  {secondary}
                </span>
              ) : null}
            </h2>
            {price ? (
              <p className="shrink-0 pt-0.5 text-[17px] font-medium tabular-nums text-foreground md:text-xl">
                {price}
              </p>
            ) : null}
          </div>

          {meta ? (
            <p className="mt-1.5 text-[13.5px] text-muted-foreground">{meta}</p>
          ) : null}

          {(limited || assortment) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {limited ? (
                <SystembolagetAvailabilityLabel>
                  {limited}
                </SystembolagetAvailabilityLabel>
              ) : null}
              {assortment ? (
                <SystembolagetOrderAssortmentGate productId={wine.product_id}>
                  <SystembolagetAvailabilityLabel>
                    {assortment}
                  </SystembolagetAvailabilityLabel>
                </SystembolagetOrderAssortmentGate>
              ) : null}
            </div>
          )}

          {scoresVisible && wine.scores ? (
            <>
              <SystembolagetScoreBoxes scores={wine.scores} locale={locale} />
              {showVintageNote &&
              wine.scores.tasteSourceVintage != null &&
              wine.vintage != null ? (
                <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">
                  {locale === "en" ? (
                    <>
                      Taste score covers vintage{" "}
                      {wine.scores.tasteSourceVintage}
                      <span className="hidden min-[391px]:inline"> · </span>
                      <br className="min-[391px]:hidden" />
                      Systembolaget sells {wine.vintage}
                    </>
                  ) : (
                    <>
                      Taste-betyget gäller årgång{" "}
                      {wine.scores.tasteSourceVintage}
                      <span className="hidden min-[391px]:inline"> · </span>
                      <br className="min-[391px]:hidden" />
                      Systembolaget säljer {wine.vintage}
                    </>
                  )}
                </p>
              ) : null}
            </>
          ) : null}

          {rawNote ? (
            <p
              className={cn(
                "mt-4 text-[15px] leading-[1.6] text-foreground/80",
                clampNote && "line-clamp-3 md:line-clamp-none",
              )}
            >
              {rawNote}
            </p>
          ) : null}

          {producerNote ? (
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              {producerNote}
            </p>
          ) : null}

          <div className="mt-5 flex flex-col items-center gap-2 md:mt-auto md:items-start md:pt-6">
            <SystembolagetStoreStockLabel
              productId={wine.product_id}
              variant="card"
              className="self-center md:self-start"
            />
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={cn(
                "inline-flex h-12 w-full items-center justify-center rounded-md border border-foreground bg-popover px-4 text-[14.5px] font-medium text-foreground md:w-[220px]",
                "transition-colors duration-150",
                "group-hover:bg-foreground group-hover:text-background",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
              )}
            >
              {cta}
            </a>
            {pact ? (
              <SystembolagetPactLink
                link={pact}
                locale={locale}
                className="justify-center text-center md:justify-start md:text-left"
              />
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
