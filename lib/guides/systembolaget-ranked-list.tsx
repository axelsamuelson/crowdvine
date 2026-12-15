import Link from "next/link";

import {
  GuideShopLinksBlock,
  loadGuideShopLinks,
} from "@/components/guides/guide-shop-links-block";
import { SystembolagetBottleImage } from "@/components/guides/systembolaget-bottle-image";
import { SystembolagetHowWeRank } from "@/components/guides/systembolaget-how-we-rank";
import { SystembolagetRankStatusBadge } from "@/components/guides/systembolaget-rank-status-badge";
import { SystembolagetRankedCard } from "@/components/guides/systembolaget-ranked-card";
import { SystembolagetShowMoreTable } from "@/components/guides/systembolaget-show-more-table";
import { Footer } from "@/components/layout/footer";
import {
  attachGuideScores,
  guideHasVisibleScores,
  orderWinesForGuideDisplay,
} from "@/lib/systembolaget/attach-guide-scores";
import { isSystembolagetGuideScoresEnabled } from "@/lib/systembolaget/guide-scores-flag";
import {
  ARTICLE_GUIDE_BODY_CLASS,
  ARTICLE_GUIDE_H1_CLASS,
  ARTICLE_GUIDE_H2_CLASS,
  renderArticleRichText,
} from "@/lib/guides/article-guide-shell";
import { buildArticleGuideMeta } from "@/lib/guides/guide-article-seo";
import {
  GuideBreadcrumbs,
  buildGuideBreadcrumbJsonLd,
} from "@/lib/guides/guide-breadcrumbs";
import { guideHomeAbsoluteUrl } from "@/lib/guides/guide-article-crumbs";
import { guideCopy } from "@/lib/guides/guide-copy";
import { isGuideHrefVisibleFrom } from "@/lib/guides/guide-publication";
import { guidePath } from "@/lib/guides/guide-routes";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import { SystembolagetGuideNav } from "@/components/guides/systembolaget-guide-nav";
import {
  SYSTEMBOLAGET_BY_STYLE_HEADING,
  SYSTEMBOLAGET_GUIDE_NAV_LABEL,
  siblingSystembolagetLists,
  systembolagetGuideNavItems,
  systembolagetListHref,
  systembolagetListLabel,
} from "@/lib/guides/systembolaget-list-links";
import {
  buildGuideAuthorPersonJsonLd,
  buildGuideFaqPageJsonLd,
  guideArticleAuthorRef,
  guideAuthorPersonId,
} from "@/lib/guides/guide-json-ld";
import {
  articleParagraphs,
  articlePath,
  articleVisibleForLocale,
  isGuideArticlePublished,
  type GuideArticleBlock,
  type GuideArticleContent,
} from "@/lib/guides/guide-types";
import type { AppLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { getGuideSeoOwnership } from "@/lib/guides/guide-seo-ownership";
import { resolveRankTokens } from "@/lib/guides/resolve-rank-tokens";
import {
  formatPlacementBadge,
  formatSyncedAtLabel,
  freshestSyncedAt,
  getGuideWines,
  limitedAvailabilityLabel,
  primaryStyleLabel,
  systembolagetProductUrl,
  type GuideWineCategory,
  type SystembolagetGuideWine,
} from "@/lib/systembolaget/guide-wines";
import type { Metadata } from "next";
import {
  normalizeGuideWineName,
  stripLeadingProducerFromBold,
  wineListName,
  wineNameParts,
} from "@/lib/guides/systembolaget-wine-name";

export {
  normalizeGuideWineName,
  stripLeadingProducerFromBold,
  wineNameParts,
} from "@/lib/guides/systembolaget-wine-name";

/** Stable fragment id from the visible wine name, e.g. luc-faller-macerat-pinot-gris. */
export function slugifyGuideAnchor(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss")
    .toLocaleLowerCase("sv-SE")
    .replace(/&/g, " och ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function wineAnchorId(wine: SystembolagetGuideWine): string {
  return slugifyGuideAnchor(wineListName(wine)) || `vin-${wine.id}`;
}

/** Unique ids for the current list. A repeated name keeps the product number. */
export function wineAnchorIds(
  wines: readonly SystembolagetGuideWine[],
): Map<number, string> {
  const bases = wines.map((wine) => wineAnchorId(wine));
  const counts = new Map<string, number>();
  for (const id of bases) counts.set(id, (counts.get(id) ?? 0) + 1);
  const result = new Map<number, string>();
  wines.forEach((wine, index) => {
    const base = bases[index] ?? `vin-${wine.id}`;
    result.set(
      wine.id,
      (counts.get(base) ?? 0) > 1 ? `${base}-${wine.product_number}` : base,
    );
  });
  return result;
}

/**
 * Link a shortlist mention when it is a unique run of words from a ranked
 * wine's name. Names that are not on the current list stay plain text.
 */
export function linkNamedWines(
  text: string,
  wines: readonly SystembolagetGuideWine[],
): string {
  const ids = wineAnchorIds(wines);
  const named = wines.map((wine) => ({
    id: ids.get(wine.id) ?? wineAnchorId(wine),
    words: wineListName(wine).split(/\s+/).filter(Boolean),
  }));
  const candidates: { phrase: string; id: string }[] = [];
  for (const wine of named) {
    for (let start = 0; start < wine.words.length; start += 1) {
      for (let length = wine.words.length - start; length >= 2; length -= 1) {
        const phrase = wine.words.slice(start, start + length).join(" ");
        const owners = named.filter((item) => {
          const haystack = foldAnchorText(item.words.join(" ")).folded;
          return haystack.includes(foldAnchorText(phrase).folded);
        });
        if (owners.length === 1 && owners[0]?.id === wine.id) {
          candidates.push({ phrase, id: wine.id });
        }
      }
    }
  }
  candidates.sort((a, b) => b.phrase.length - a.phrase.length);
  const hits: { start: number; end: number; id: string }[] = [];
  const foldedText = foldAnchorText(text);
  for (const candidate of candidates) {
    const needle = foldAnchorText(candidate.phrase).folded;
    let from = 0;
    while (from < foldedText.folded.length) {
      const index = foldedText.folded.indexOf(needle, from);
      if (index < 0) break;
      const foldedEnd = index + needle.length;
      const start = foldedText.start[index] ?? 0;
      const end = foldedText.end[foldedEnd - 1] ?? start;
      const beforeOk = start === 0 || !/[\p{L}\p{N}]/u.test(text[start - 1] ?? "");
      const afterOk = end >= text.length || !/[\p{L}\p{N}]/u.test(text[end] ?? "");
      const overlaps = hits.some((hit) => start < hit.end && end > hit.start);
      if (beforeOk && afterOk && !overlaps) {
        hits.push({ start, end, id: candidate.id });
      }
      from = foldedEnd;
    }
  }
  hits.sort((a, b) => b.start - a.start);
  let linked = text;
  for (const hit of hits) {
    const label = text.slice(hit.start, hit.end);
    linked = `${linked.slice(0, hit.start)}[${label}](#${hit.id})${linked.slice(hit.end)}`;
  }
  return linked;
}

/** Lowercase and strip accents so "Koráb" matches the database spelling "Korab". */
function foldAnchorText(value: string): { folded: string; start: number[]; end: number[] } {
  let folded = "";
  const start: number[] = [];
  const end: number[] = [];
  for (let index = 0; index < value.length; ) {
    const char = String.fromCodePoint(value.codePointAt(index) ?? 0);
    const next = index + char.length;
    const piece = char.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("sv-SE");
    for (const foldedChar of piece) {
      folded += foldedChar;
      start.push(index);
      end.push(next);
    }
    index = next;
  }
  return { folded, start, end };
}

/** Bottle size for the meta line; omit standard 750 ml to keep the line short. */
export function formatBottleVolume(
  volumeMl: number | null | undefined,
  locale: AppLocale,
): string | null {
  if (volumeMl == null || !Number.isFinite(volumeMl) || volumeMl <= 0) {
    return null;
  }
  const ml = Math.round(volumeMl);
  if (ml === 750) return null;
  if (ml === 1000) return locale === "sv" ? "1 liter" : "1 litre";
  if (ml >= 1000 && ml % 1000 === 0) {
    const litres = ml / 1000;
    return locale === "sv" ? `${litres} liter` : `${litres} litres`;
  }
  return `${ml} ml`;
}

function wineMetaParts(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string[] {
  const rawOrigin =
    wine.origin_level_1?.trim() || wine.country?.trim() || null;
  const origin = rawOrigin ? localizePlaceName(rawOrigin, locale) : null;
  return [
    wine.vintage != null ? String(wine.vintage) : null,
    origin,
    formatBottleVolume(wine.volume, locale),
  ].filter((part): part is string => Boolean(part));
}

/** Systembolaget product geography is Swedish; map common labels for EN UI. */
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

/** Assortment channel as a quiet label (not part of the meta line). */
function assortmentLabel(
  assortmentText: string | null,
  locale: AppLocale,
): string | null {
  const raw = assortmentText?.trim();
  if (!raw) return null;
  const lower = raw.toLocaleLowerCase("sv-SE");

  // Both locales use uppercase + tracking in the card label.
  if (lower.startsWith("ordervar")) {
    return locale === "sv" ? "ORDERVARA" : "ORDER RANGE";
  }
  if (lower.includes("tillfälligt")) {
    return locale === "sv" ? "TILLFÄLLIGT SORTIMENT" : "TEMPORARY RANGE";
  }
  if (lower.startsWith("fast ")) {
    return locale === "sv" ? "FAST SORTIMENT" : "FIXED RANGE";
  }
  if (lower.startsWith("webblansering")) {
    return locale === "sv" ? "WEBBLANSERINGAR" : "ONLINE RELEASE";
  }
  if (lower.includes("lokalt") && lower.includes("småskaligt")) {
    return locale === "sv" ? "LOKALT & SMÅSKALIGT" : "LOCAL & SMALL-SCALE";
  }
  if (lower.startsWith("säsong") || lower === "sasong") {
    return locale === "sv" ? "SÄSONG" : "SEASONAL";
  }

  return locale === "sv"
    ? raw.toLocaleUpperCase("sv-SE")
    : raw.toLocaleUpperCase("en-GB");
}

function assortmentFact(
  assortmentText: string | null,
  locale: AppLocale,
): string | null {
  const raw = assortmentText?.trim();
  if (!raw) return null;
  const lower = raw.toLocaleLowerCase("sv-SE");
  if (lower.startsWith("ordervar")) {
    return locale === "sv" ? "beställningsvara" : "order assortment";
  }
  if (lower.includes("tillfälligt")) {
    return locale === "sv" ? "tillfälligt sortiment" : "temporary range";
  }
  if (lower.startsWith("fast ")) {
    return locale === "sv" ? "fast sortiment" : "fixed range";
  }
  if (lower.startsWith("webblansering")) {
    return locale === "sv" ? "webblansering" : "online release";
  }
  return raw;
}

function regionFact(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string | null {
  const parts = [wine.origin_level_1, wine.country]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .map((part) => localizePlaceName(part, locale));
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLocaleLowerCase("sv-SE");
    if (unique.some((item) => item.toLocaleLowerCase("sv-SE") === key)) continue;
    unique.push(part);
  }
  return unique.length > 0 ? unique.join(", ") : null;
}

function alcoholFact(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string | null {
  if (wine.alcohol_percentage == null) return null;
  const value = Number(wine.alcohol_percentage);
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  const number =
    locale === "sv" ? String(rounded).replace(".", ",") : String(rounded);
  return `${number} %`;
}

export function wineFactRows(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): { term: string; description: string }[] {
  const label = (sv: string, en: string) => (locale === "sv" ? sv : en);
  const rows: { term: string; description: string }[] = [];
  const region = regionFact(wine, locale);
  if (region) {
    rows.push({ term: label("Region", "Region"), description: region });
  }
  if (wine.vintage != null) {
    rows.push({
      term: label("Årgång", "Vintage"),
      description: String(wine.vintage),
    });
  }
  const grapes = (wine.grapes ?? []).map((grape) => grape.trim()).filter(Boolean);
  if (grapes.length > 0) {
    rows.push({
      term: label("Druva", "Grape"),
      description: grapes.join(", "),
    });
  }
  const alcohol = alcoholFact(wine, locale);
  if (alcohol) {
    rows.push({
      term: label("Alkohol", "Alcohol"),
      description: alcohol,
    });
  }
  const bottle = formatBottleVolume(wine.volume, locale);
  if (bottle) {
    rows.push({
      term: label("Flaska", "Bottle"),
      description: bottle,
    });
  }
  const assortment = assortmentFact(wine.assortment_text, locale);
  if (assortment) {
    rows.push({
      term: label("Sortiment", "Assortment"),
      description: assortment,
    });
  }
  if (wine.is_organic === true) {
    rows.push({
      term: label("Odling", "Farming"),
      description: label(
        "ekologisk (enligt Systembolaget)",
        "organic (according to Systembolaget)",
      ),
    });
  }
  return rows;
}

/**
 * Date for "Senast granskad". The later of the article date and the wines'
 * last_reviewed_at. The Systembolaget sync timestamp is not included.
 */
export function editorialReviewedDate(
  updated: string | null | undefined,
  wines: readonly Pick<SystembolagetGuideWine, "last_reviewed_at">[],
): string | null {
  let best: string | null = updated ?? null;
  for (const wine of wines) {
    const reviewed = wine.last_reviewed_at;
    if (!reviewed) continue;
    if (!best || reviewed > best) best = reviewed;
  }
  return best;
}

function reviewedByline(byline: string, reviewed: string | null): string {
  if (!reviewed) return byline;
  const day = reviewed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return byline;
  if (/(Senast granskad:|Last reviewed:)/.test(byline)) {
    return byline.replace(
      /(Senast granskad:|Last reviewed:)\s*\d{4}-\d{2}-\d{2}/,
      `$1 ${day}`,
    );
  }
  return byline;
}

function SectionBlocks({
  blocks,
  locale,
  sectionIndex,
  linkWines,
}: {
  blocks: readonly GuideArticleBlock[];
  locale: AppLocale;
  sectionIndex: number;
  linkWines?: readonly SystembolagetGuideWine[];
}) {
  const text = (value: string) =>
    linkWines && linkWines.length > 0 ? linkNamedWines(value, linkWines) : value;
  return (
    <>
      {blocks.map((block, blockIndex) => {
        if (block.type === "list") {
          const items = block.items[locale].filter((item) => item.trim());
          if (items.length === 0) return null;
          return (
            <ul
              key={`list-${blockIndex}`}
              className="list-disc space-y-2 pl-5"
            >
              {items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  {renderArticleRichText(
                    text(item),
                    `s${sectionIndex}b${blockIndex}i${itemIndex}`,
                  )}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "paragraphs") {
          return articleParagraphs(block.body, locale).map(
            (paragraph, paragraphIndex) => (
              <p key={`p-${blockIndex}-${paragraphIndex}`}>
                {renderArticleRichText(
                  text(paragraph),
                  `s${sectionIndex}b${blockIndex}p${paragraphIndex}`,
                )}
              </p>
            ),
          );
        }
        return null;
      })}
    </>
  );
}

function formatPrice(price: number | null): string | null {
  if (price === null || price === undefined) return null;
  return `${price} kr`;
}

function formatAmount(price: number): string {
  const asInt = Math.round(price);
  if (Math.abs(price - asInt) < 0.001) return String(asInt);
  return String(price);
}

/** Fill {min}/{max} from rendered wine prices. Empty lists keep a range-free answer. */
export function answerWithPriceRange(
  template: string,
  wines: readonly Pick<SystembolagetGuideWine, "price">[],
  locale: AppLocale,
): string {
  if (!template.includes("{min}") && !template.includes("{max}")) return template;
  const prices: number[] = [];
  for (const wine of wines) {
    if (wine.price == null) continue;
    const value = Number(wine.price);
    if (Number.isFinite(value)) prices.push(value);
  }
  if (prices.length === 0) {
    return locale === "sv"
      ? "Prisintervallet visas när listan har viner."
      : "The price range appears when the list has wines.";
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return template
    .replaceAll("{min}", formatAmount(min))
    .replaceAll("{max}", formatAmount(max));
}

export function RankedWineRow({
  wine,
  rank,
  locale,
  priority,
  showRank = true,
  showMovement = true,
  showPrice = true,
  launchLabel,
  limitedLabelText,
  showFacts = false,
  anchorId,
  headingClassName,
}: {
  wine: SystembolagetGuideWine;
  rank: number;
  locale: AppLocale;
  priority: boolean;
  /** Rank number. Ranked lists leave this on. */
  showRank?: boolean;
  /**
   * ↑/↓ under the rank, compared with the previous visible place.
   * List-«Ny» is not shown. The release calendar turns this off.
   */
  showMovement?: boolean;
  /**
   * Systembolaget shelf price on the card (`price` column, e.g. "179 kr").
   * Hide when null. Do not show PACT prices or comparisons.
   */
  showPrice?: boolean;
  /** Release-calendar date, e.g. "Släpps 6 nov". Omitted on ranked lists. */
  launchLabel?: string | null;
  /**
   * Replaces the default limited-availability label.
   * undefined keeps today's label. null hides it.
   */
  limitedLabelText?: string | null;
  /**
   * Database fact list. Also hides the vintage/region meta line and the
   * assortment badge, and shows the price once beside the name.
   * Off unless the guide opts in.
   */
  showFacts?: boolean;
  /** In-page anchor. Only passed when the guide opts into the fact list. */
  anchorId?: string;
  /** Wine-name heading class. Only passed with the fact list. */
  headingClassName?: string;
}) {
  const { producer, secondary } = wineNameParts(wine);
  const showLaunchBadge = wine.show_launch_badge === true;
  const launchBadgeLabel = showLaunchBadge
    ? translate(locale, "systembolagetGuides.launchBadge")
    : null;
  /** ↑/↓ only — list-«Ny»/«New» is not shown on type guides. */
  const arrowBadge = showMovement
    ? formatPlacementBadge(rank, wine.previous_rank, locale)
    : null;
  const showRankBadge = Boolean(launchBadgeLabel || arrowBadge);
  const meta = wineMetaParts(wine, locale);
  const assortment = assortmentLabel(wine.assortment_text, locale);
  const limitedLabel =
    limitedLabelText !== undefined
      ? limitedLabelText
      : limitedAvailabilityLabel(wine.availability_state, locale);
  const styleLabel = primaryStyleLabel(wine.primary_style, locale);
  const price = showPrice ? formatPrice(wine.price) : null;
  const rawNote =
    locale === "en"
      ? wine.editorial_note_en?.trim() || wine.editorial_note_sv.trim()
      : wine.editorial_note_sv.trim();
  const note = rawNote;
  const rawProducerNote =
    locale === "en"
      ? wine.producer_note_en?.trim() || wine.producer_note_sv?.trim() || null
      : wine.producer_note_sv?.trim() || null;
  const producerNote = resolveRankTokens(
    rawProducerNote,
    wine.top_100_producer_name,
  );
  const url = systembolagetProductUrl(wine.product_number);
  const linkLabel =
    locale === "sv" ? "Visa på Systembolaget →" : "View at Systembolaget →";
  const HeadingTag = showFacts ? "h3" : "h2";

  return (
    <article className="min-h-[calc(7.5rem+3rem)] border-b border-border py-6 last:border-b-0 md:min-h-[calc(300px+3rem)]">
      <div
        className={
          showRank
            ? "grid grid-cols-[auto_4rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 md:grid-cols-[auto_10rem_minmax(0,1fr)] md:gap-x-4"
            : "grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-x-4"
        }
      >
        {showRank ? (
        <div className="row-start-1 flex flex-col items-center gap-1.5 md:pt-0 pt-0.5">
          <span
            className="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-foreground px-2.5 text-sm font-semibold tabular-nums leading-none text-background md:h-10 md:min-w-10 md:text-base"
            aria-label={locale === "sv" ? `Plats ${rank}` : `Rank ${rank}`}
          >
            {rank}
          </span>
          {showRankBadge ? (
            <span className="flex flex-col items-center gap-1.5">
              {launchBadgeLabel ? (
                <SystembolagetRankStatusBadge>
                  {launchBadgeLabel}
                </SystembolagetRankStatusBadge>
              ) : null}
              {arrowBadge ? (
                <span className="text-xs text-muted-foreground">
                  {arrowBadge}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
        ) : null}

        <div className="row-start-1 self-start">
          <SystembolagetBottleImage
            wine={wine}
            priority={priority}
            size={showRank ? (rank <= 3 ? 400 : 200) : priority ? 400 : 200}
          />
        </div>

        {/*
          Mobile: `contents` lets header stay in col 3 and body span full width.
          md+: one flex column beside the bottle so the note sits under the label,
          not under the image bottom edge.
        */}
        <div className="contents md:row-start-1 md:flex md:min-w-0 md:flex-col md:self-start md:pt-0">
          <div className={showRank ? "col-start-3 min-w-0 md:col-auto" : "col-start-2 min-w-0 md:col-auto"}>
            {launchLabel ? (
              <p className="mb-1 text-xs text-muted-foreground">{launchLabel}</p>
            ) : null}
            {styleLabel ? (
              <p className="mb-1 text-xs text-muted-foreground">{styleLabel}</p>
            ) : null}
            <div className="flex items-start justify-between gap-3">
              <HeadingTag
                id={showFacts ? anchorId : undefined}
                className={
                  showFacts
                    ? `m-0 min-w-0 break-words ${headingClassName ?? "text-lg leading-snug tracking-tight"}`
                    : "m-0 min-w-0 text-lg leading-none tracking-tight break-words md:leading-none"
                }
              >
                <span className="font-semibold text-foreground">{producer}</span>
                {secondary ? (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    {secondary}
                  </span>
                ) : null}
              </HeadingTag>
              {price ? (
                <p
                  className={
                    showFacts
                      ? "shrink-0 pt-0.5 text-base font-medium tabular-nums text-foreground"
                      : "shrink-0 pt-0.5 text-base font-medium tabular-nums text-foreground md:hidden"
                  }
                >
                  {price}
                </p>
              ) : null}
            </div>

            {!showFacts && (meta.length > 0 || price) ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {meta.join(" · ")}
                {price ? (
                  <span className="hidden md:inline">
                    {meta.length > 0 ? " · " : null}
                    <span className="text-foreground tabular-nums">{price}</span>
                  </span>
                ) : null}
              </p>
            ) : null}

            {!showFacts && assortment ? (
              <p className="mt-1 text-xs uppercase tracking-[0.08em] text-muted-foreground">
                {assortment}
              </p>
            ) : null}

            {limitedLabel ? (
              <p className="mt-1 text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {limitedLabel}
              </p>
            ) : null}
          </div>

          <div className={showRank ? "col-span-3 min-w-0 md:col-auto md:mt-4" : "col-span-2 min-w-0 md:col-auto md:mt-4"}>
            {note ? (
              <p className="text-[15px] leading-relaxed text-foreground/80">
                {note}
              </p>
            ) : null}

            {showFacts ? (
              <dl className="mt-4 space-y-1 text-sm text-muted-foreground">
                {wineFactRows(wine, locale).map((row) => (
                  <div key={row.term} className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-x-3">
                    <dt className="text-foreground">{row.term}</dt>
                    <dd>{row.description}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {producerNote ? (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {producerNote}
              </p>
            ) : null}

            <p className={note || producerNote ? "mt-4" : undefined}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex min-h-[44px] items-center text-sm underline underline-offset-4 hover:text-foreground"
              >
                {linkLabel}
              </a>
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}


/**
 * ItemList only. Do not nest Product/Offer pointing at systembolaget.se —
 * that mis-signals commerce ownership and risks rejected rich results.
 */
export function buildItemListJsonLd(
  wines: SystembolagetGuideWine[],
  pageUrl: string,
  name: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    url: pageUrl,
    numberOfItems: wines.length,
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    itemListElement: wines.map((wine, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: wineListName(wine),
      url: systembolagetProductUrl(wine.product_number),
    })),
  };
}

export async function buildSystembolagetRankedListMetadata(
  content: GuideArticleContent,
  locale: AppLocale,
  options?: { noindex?: boolean },
): Promise<Metadata> {
  const { config, seoBaseUrl } = await getGuideSeoOwnership();
  const unpublished = !isGuideArticlePublished(content);
  return buildArticleGuideMeta(
    content,
    locale,
    seoBaseUrl,
    config.siteName,
    // Systembolaget demand is Sweden-first. Prefer SV as the unmatched default.
    {
      xDefault: "sv",
      noindex: options?.noindex || unpublished,
      nofollow: unpublished,
    },
  );
}

const RANKED_CARD_LIMIT = 20;

/**
 * Ranked Systembolaget guide: intro → wine rows → synced → editorial below.
 * Variant B: cards for places 1–20, compact table from 21. Scores and
 * "Så rankar vi" stay behind the feature flag (off by default).
 */
export async function renderSystembolagetRankedListPage(
  content: GuideArticleContent,
  locale: AppLocale,
  category: GuideWineCategory,
) {
  const rawWines = await getGuideWines(category, "recommended");
  const avoidWines = await getGuideWines(category, "avoid");
  const scoresFlagOn = isSystembolagetGuideScoresEnabled();
  const wines = orderWinesForGuideDisplay(attachGuideScores(rawWines));
  const showScores = scoresFlagOn && guideHasVisibleScores(wines);
  const cardWines = wines.slice(0, RANKED_CARD_LIMIT);
  const tableWines = wines.slice(RANKED_CARD_LIMIT);
  const showTable = tableWines.length > 0;
  const { seoBaseUrl } = await getGuideSeoOwnership();
  const copy = guideCopy(locale);
  const hubPath = guidePath("hub", locale);
  const pagePath = articlePath(content, locale);
  const guideShopLinks = await loadGuideShopLinks(pagePath, locale);
  const pageUrl = `${seoBaseUrl}${pagePath}`;
  const intro =
    content.lede?.[locale] ?? content.hubCard.description[locale];
  const syncedAt = freshestSyncedAt(wines);
  const syncedLabel = formatSyncedAtLabel(syncedAt, locale);
  const dateModified = (() => {
    let best: string | null = content.updated ?? null;
    if (syncedAt && (!best || syncedAt > best)) best = syncedAt;
    for (const wine of wines) {
      const reviewed = wine.last_reviewed_at;
      if (!reviewed) continue;
      if (!best || reviewed > best) best = reviewed;
    }
    return best;
  })();
  const reviewedDate = editorialReviewedDate(content.updated, wines);
  const showFacts = content.showRankedWineFacts === true;
  const anchorIds = showFacts ? wineAnchorIds(wines) : null;
  const shortlistIndex = showFacts
    ? content.sections.findIndex(
        (section) => section.heading?.sv === "Vårt urval i korthet",
      )
    : -1;
  const shortlist =
    shortlistIndex >= 0 ? content.sections[shortlistIndex] : undefined;
  const sections = content.sections.filter(
    (_, index) => index !== shortlistIndex,
  );
  const sectionHeadingClass =
    content.shellHeadingClasses?.sectionHeadingClassName ??
    ARTICLE_GUIDE_H2_CLASS;

  const about =
    content.jsonLdAbout.type === "Person"
      ? {
          "@type": "Person" as const,
          name: content.jsonLdAbout.name,
          ...(content.jsonLdAbout.jobTitle
            ? { jobTitle: content.jsonLdAbout.jobTitle }
            : {}),
        }
      : content.jsonLdAbout.type === "Place"
        ? {
            "@type": "Place" as const,
            name: content.jsonLdAbout.name,
          }
        : {
            "@type": "Thing" as const,
            name: content.jsonLdAbout.name,
          };

  /**
   * Named author Person only when the SV byline is shown (matches visible page).
   * Separate Person script + Article.author `@id` — no nested Person duplicate.
   */
  const visibleAuthorByline =
    locale === "sv" ? content.author?.byline.sv?.trim() : undefined;
  const showAuthorPerson = Boolean(content.author && visibleAuthorByline);
  const authorPerson =
    showAuthorPerson && content.author
      ? buildGuideAuthorPersonJsonLd(content.author, seoBaseUrl)
      : null;
  const authorPersonId =
    showAuthorPerson && content.author
      ? guideAuthorPersonId(content.author.name, seoBaseUrl)
      : null;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    name: content.h1[locale],
    headline: content.h1[locale],
    description: content.meta[locale],
    url: pageUrl,
    inLanguage: locale === "sv" ? "sv-SE" : "en-GB",
    isPartOf: {
      "@type": "WebSite",
      name: "PACT",
      url: seoBaseUrl,
    },
    about,
    ...(authorPersonId
      ? { author: guideArticleAuthorRef(authorPersonId) }
      : {}),
    ...(dateModified ? { dateModified } : {}),
  };

  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd([
    { name: copy.home, item: guideHomeAbsoluteUrl(seoBaseUrl, locale) },
    { name: copy.hubTitle, item: `${seoBaseUrl}${hubPath}` },
    { name: content.breadcrumbShort[locale] },
  ]);

  const itemListJsonLd = buildItemListJsonLd(
    wines,
    pageUrl,
    content.h1[locale],
  );

  const faqs = articleVisibleForLocale(content.faqs ?? [], locale).map(
    (faq) => ({
      ...faq,
      answer: {
        en: answerWithPriceRange(faq.answer.en, wines, "en"),
        sv: answerWithPriceRange(faq.answer.sv, wines, "sv"),
      },
    }),
  );
  const faqJsonLd = buildGuideFaqPageJsonLd(
    faqs.map((faq) => ({
      question: faq.question[locale],
      answer: faq.answer[locale],
    })),
    { name: content.h1[locale] },
  );

  const isParentList = category === "best";
  const styleLists = isParentList ? siblingSystembolagetLists(category) : [];
  const siblingLists = isParentList ? [] : siblingSystembolagetLists(category);
  const guideNavItems = systembolagetGuideNavItems(locale);
  const siblingHeading =
    locale === "sv"
      ? "Fler Systembolaget-listor"
      : "More Systembolaget lists";

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(itemListJsonLd),
        }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}
      {authorPerson ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(authorPerson) }}
        />
      ) : null}

      <div className="mx-auto max-w-[960px] px-4 pt-top-spacing pb-16 md:px-8 md:pt-[calc(var(--top-spacing)+1.5rem)]">
        <GuideBreadcrumbs
          crumbs={[
            { label: copy.home, href: homePathForLocale(locale) },
            { label: copy.hubTitle, href: hubPath },
            { label: content.breadcrumbShort[locale] },
          ]}
        />

        <div>
          <h1
            className={
              content.shellHeadingClasses
                ? ARTICLE_GUIDE_H1_CLASS
                : "mt-6 max-w-[68ch] text-3xl font-bold tracking-tight md:text-4xl"
            }
          >
            {content.h1[locale]}
          </h1>
          {locale === "sv" && content.author ? (
            <p className="mt-3 max-w-[68ch] text-sm text-muted-foreground">
              {reviewedByline(content.author.byline.sv, reviewedDate)}
            </p>
          ) : null}

          <SystembolagetGuideNav
            label={SYSTEMBOLAGET_GUIDE_NAV_LABEL[locale]}
            items={guideNavItems}
            active={category}
          />

          <p
            className={
              content.shellHeadingClasses
                ? "mt-4 max-w-[68ch] text-xl leading-relaxed text-muted-foreground"
                : "mt-6 max-w-[68ch] text-lg leading-relaxed text-muted-foreground"
            }
          >
            {intro.includes("](")
              ? renderArticleRichText(intro, "intro")
              : intro}
          </p>

          {shortlist ? (
            <section className="mt-10">
              {shortlist.heading?.[locale] ? (
                <h2 className={sectionHeadingClass}>
                  {shortlist.heading[locale]}
                </h2>
              ) : null}
              <div className={ARTICLE_GUIDE_BODY_CLASS}>
                {shortlist.blocks?.length ? (
                  <SectionBlocks
                    blocks={shortlist.blocks}
                    locale={locale}
                    sectionIndex={shortlistIndex}
                    linkWines={wines}
                  />
                ) : (
                  articleParagraphs(shortlist.body, locale).map(
                    (paragraph, paragraphIndex) => (
                      <p key={`shortlist-${paragraphIndex}`}>
                        {renderArticleRichText(
                          linkNamedWines(paragraph, wines),
                          `shortlist-p${paragraphIndex}`,
                        )}
                      </p>
                    ),
                  )
                )}
              </div>
            </section>
          ) : null}

          {showScores ? <SystembolagetHowWeRank locale={locale} /> : null}

          <div className="mt-10">
            {showFacts ? (
              <h2 className={sectionHeadingClass}>
                {locale === "sv" ? "Listan" : "The list"}
              </h2>
            ) : null}
            {wines.length === 0 ? (
              <p className="text-[17px] leading-[1.75] text-foreground/80">
                {locale === "sv"
                  ? "Vi uppdaterar just nu listan mot Systembolagets aktuella sortiment."
                  : "We are currently updating this list against Systembolaget's current assortment."}
              </p>
            ) : showFacts ? (
              <ol className="list-none p-0">
                {wines.map((wine, index) => (
                  <li key={wine.id}>
                    <RankedWineRow
                      wine={wine}
                      rank={index + 1}
                      locale={locale}
                      priority={index < 3}
                      showFacts={showFacts}
                      anchorId={anchorIds?.get(wine.id)}
                      headingClassName={
                        content.shellHeadingClasses?.wineHeadingClassName
                      }
                    />
                  </li>
                ))}
              </ol>
            ) : (
              <>
                {showTable || cardWines.length > 0 ? (
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      {locale === "sv"
                        ? `Plats 1–${Math.min(RANKED_CARD_LIMIT, wines.length)}`
                        : `Places 1–${Math.min(RANKED_CARD_LIMIT, wines.length)}`}
                    </p>
                  </div>
                ) : null}
                <ol className="list-none space-y-6 p-0 md:space-y-8">
                  {cardWines.map((wine, index) => (
                    <li key={wine.id}>
                      <SystembolagetRankedCard
                        wine={wine}
                        rank={index + 1}
                        locale={locale}
                        priority={index < 3}
                        showScores={showScores}
                      />
                    </li>
                  ))}
                </ol>
                {showTable ? (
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
                        wines={tableWines}
                        locale={locale}
                        showScores={showScores}
                        startRank={RANKED_CARD_LIMIT + 1}
                      />
                    </div>
                  </section>
                ) : null}
              </>
            )}
          </div>

          {syncedLabel ? (
            <p className="mt-6 text-sm text-muted-foreground">{syncedLabel}</p>
          ) : null}

          {styleLists.length > 0 ? (
            <nav className="mt-14 border-t border-border pt-14" aria-label={SYSTEMBOLAGET_BY_STYLE_HEADING[locale]}>
              <h2 className={ARTICLE_GUIDE_H2_CLASS}>
                {SYSTEMBOLAGET_BY_STYLE_HEADING[locale]}
              </h2>
              <div className="space-y-3 text-base">
                {styleLists.map((list) => (
                  <p key={list.category}>
                    <Link
                      href={systembolagetListHref(list, locale)}
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      {list.h1[locale]}
                    </Link>
                  </p>
                ))}
              </div>
            </nav>
          ) : null}

          <div className="mt-14 space-y-14 border-t border-border pt-14">
            {sections.map((section, sectionIndex) => (
              <section key={section.heading?.[locale] ?? `section-${sectionIndex}`}>
                {section.heading?.[locale] ? (
                  <h2 className={sectionHeadingClass}>
                    {section.heading[locale]}
                  </h2>
                ) : null}
                <div className={ARTICLE_GUIDE_BODY_CLASS}>
                  {section.blocks?.length ? (
                    <SectionBlocks
                      blocks={section.blocks}
                      locale={locale}
                      sectionIndex={sectionIndex}
                    />
                  ) : (
                    articleParagraphs(section.body, locale).map(
                      (paragraph, paragraphIndex) => (
                        <p key={`${sectionIndex}-${paragraphIndex}`}>
                          {renderArticleRichText(
                            paragraph,
                            `s${sectionIndex}p${paragraphIndex}`,
                          )}
                        </p>
                      ),
                    )
                  )}
                </div>
                {section.heading?.en === "What we don't list" &&
                avoidWines.length > 0 ? (
                  <ul className="mt-6 space-y-4">
                    {avoidWines.map((wine) => {
                      const { producer, secondary } = wineNameParts(wine);
                      const note =
                        locale === "en"
                          ? wine.editorial_note_en?.trim() ||
                            wine.editorial_note_sv.trim()
                          : wine.editorial_note_sv.trim();
                      return (
                        <li key={wine.id} className="text-[15px] leading-relaxed">
                          <p className="font-medium text-foreground">
                            {producer}
                            {secondary ? (
                              <span className="font-normal text-muted-foreground">
                                {" "}
                                {secondary}
                              </span>
                            ) : null}
                            {wine.price != null ? (
                              <span className="font-normal text-muted-foreground">
                                {" "}
                                · {wine.price} kr
                              </span>
                            ) : null}
                          </p>
                          {note ? (
                            <p className="mt-1 text-foreground/80">{note}</p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            ))}

            <GuideShopLinksBlock
              guidePath={pagePath}
              locale={locale}
              links={guideShopLinks}
            />

            {faqs.length > 0 ? (
              <section>
                <h2 className={sectionHeadingClass}>
                  {locale === "sv" ? "Vanliga frågor" : "Frequently asked questions"}
                </h2>
                <div className="mt-6 space-y-8">
                  {faqs.map((faq) => (
                    <div key={faq.question[locale]}>
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        {faq.question[locale]}
                      </h3>
                      <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">
                        {faq.answer[locale]}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>

        {siblingLists.length > 0 ? (
          <nav className="mt-16 space-y-3 border-t border-border pt-8 text-sm">
            <h2 className="mb-4 text-xl font-semibold text-foreground">
              {siblingHeading}
            </h2>
            {siblingLists.map((list) => (
              <p key={list.category}>
                <Link
                  href={systembolagetListHref(list, locale)}
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  {systembolagetListLabel(list, locale)}
                </Link>
              </p>
            ))}
          </nav>
        ) : null}

        {content.furtherReadingHeading ? (
          <nav className="mt-16 space-y-3 border-t border-border pt-8 text-sm">
            <h2 className="mb-4 text-xl font-semibold text-foreground">
              {content.furtherReadingHeading[locale]}
            </h2>
            {content.internalLinks
              .filter(
                (link) =>
                  link.label[locale].trim().length > 0 &&
                  isGuideHrefVisibleFrom(content, link.href[locale]),
              )
              .map((link) => (
                <p key={`${link.href[locale]}-${link.label[locale]}`}>
                  <Link
                    href={link.href[locale]}
                    className="underline underline-offset-4 hover:text-foreground"
                  >
                    {link.label[locale]}
                  </Link>
                </p>
              ))}
          </nav>
        ) : null}
      </div>

      <Footer />
    </>
  );
}
