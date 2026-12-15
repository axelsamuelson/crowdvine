const STOCKHOLM = "Europe/Stockholm";

export type ReleaseWine = {
  id: number;
  product_launch_date: string | null;
  wine_score: number | null;
  score_adjust: number;
  producer_name: string | null;
  assortment_text?: string | null;
  sort_order?: number;
};

export type ReleaseDateGroup<T extends ReleaseWine> = {
  dateKey: string;
  wines: T[];
};

export type ReleaseCalendar<T extends ReleaseWine> = {
  upcoming: ReleaseDateGroup<T>[];
  released: ReleaseDateGroup<T>[];
  /**
   * Order-assortment wines and rows without a launch date — shown outside the
   * temporary-range calendar (e.g. Ordervaror / Beställningsvara).
   */
  orderItems: T[];
};

/** Nya guide layout: Kommande / Nyligen släppt (by week) / Tidigare släpp. */
export type NewGuideCalendar<T extends ReleaseWine> = {
  upcoming: ReleaseDateGroup<T>[];
  recentByWeek: ReleaseWeekGroup<T>[];
  older: T[];
  /** Rows with no parseable launch date (incl. undated order assortment). */
  undated: T[];
};

/** True for Systembolaget order assortment (ordervara / ordervaror). */
export function isOrderAssortment(
  assortmentText: string | null | undefined,
): boolean {
  const raw = assortmentText?.trim();
  if (!raw) return false;
  return raw.toLocaleLowerCase("sv-SE").startsWith("ordervar");
}

/** Calendar date in Europe/Stockholm, YYYY-MM-DD. */
export function stockholmDateKey(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STOCKHOLM,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function addCalendarDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Launch instant as a Stockholm calendar date. Null when missing or unparseable. */
export function launchDateKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return stockholmDateKey(date);
}

export type IsoWeek = {
  isoYear: number;
  isoWeek: number;
};

/**
 * ISO 8601 week (Mon–Sun; week 1 has the year's first Thursday) for a
 * YYYY-MM-DD calendar date. The date key is timezone-agnostic — callers that
 * start from `product_launch_date` should pass {@link launchDateKey} so the
 * calendar day is Europe/Stockholm.
 */
export function isoWeekFromDateKey(dateKey: string): IsoWeek {
  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  if (!year || !month || !day) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }
  // Noon UTC keeps the civil date stable across DST while we do weekday math.
  const utc = new Date(Date.UTC(year, month - 1, day, 12));
  const dayNum = utc.getUTCDay() || 7; // Mon=1 … Sun=7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum); // Thursday of this ISO week
  const isoYear = utc.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1, 12);
  const dayOfYear =
    Math.floor((utc.getTime() - yearStart) / 86_400_000) + 1;
  const isoWeek = Math.floor((dayOfYear - 1) / 7) + 1;
  return { isoYear, isoWeek };
}

/**
 * ISO 8601 week of a launch instant, using the Europe/Stockholm calendar day.
 * Null when the launch date is missing or unparseable.
 */
export function isoWeekFromLaunchDate(
  value: string | null | undefined,
): IsoWeek | null {
  const key = launchDateKey(value);
  if (!key) return null;
  return isoWeekFromDateKey(key);
}

export type ReleaseWeekGroup<T extends ReleaseWine> = {
  isoYear: number;
  isoWeek: number;
  wines: T[];
};

function compareIsoWeekDesc(a: IsoWeek, b: IsoWeek): number {
  if (a.isoYear !== b.isoYear) return b.isoYear - a.isoYear;
  return b.isoWeek - a.isoWeek;
}

/**
 * Group category-"new" (or any release-list) wines by ISO week of
 * `product_launch_date` (Stockholm calendar day). Newest week first. Rows
 * without a parseable launch date are omitted — they cannot form an ISO week.
 */
export function groupWinesByLaunchIsoWeek<T extends ReleaseWine>(
  wines: readonly T[],
): ReleaseWeekGroup<T>[] {
  const byWeek = new Map<string, { week: IsoWeek; wines: T[] }>();
  for (const wine of wines) {
    const week = isoWeekFromLaunchDate(wine.product_launch_date);
    if (!week) continue;
    const key = `${week.isoYear}-W${String(week.isoWeek).padStart(2, "0")}`;
    const entry = byWeek.get(key);
    if (entry) entry.wines.push(wine);
    else byWeek.set(key, { week, wines: [wine] });
  }

  return [...byWeek.values()]
    .map(({ week, wines: list }) => ({
      isoYear: week.isoYear,
      isoWeek: week.isoWeek,
      wines: sortWithinDate(list),
    }))
    .sort((a, b) => compareIsoWeekDesc(a, b));
}

/** "Vecka 44" / "Week 44". */
export function formatIssueWeekHeading(
  issueWeek: number,
  locale: "en" | "sv",
): string {
  return locale === "sv" ? `Vecka ${issueWeek}` : `Week ${issueWeek}`;
}

function blendedScore(wine: ReleaseWine): number {
  return (wine.wine_score ?? 0) + wine.score_adjust;
}

function compareSortOrder(a: ReleaseWine, b: ReleaseWine): number {
  const aOrder = a.sort_order;
  const bOrder = b.sort_order;
  if (aOrder == null && bOrder == null) return 0;
  if (aOrder == null) return 1;
  if (bOrder == null) return -1;
  return aOrder - bOrder;
}

function sortWithinDate<T extends ReleaseWine>(wines: readonly T[]): T[] {
  return [...wines].sort((a, b) => {
    const byScore = blendedScore(b) - blendedScore(a);
    if (byScore !== 0) return byScore;
    const bySort = compareSortOrder(a, b);
    if (bySort !== 0) return bySort;
    const byName = (a.producer_name ?? "").localeCompare(
      b.producer_name ?? "",
      "sv",
    );
    if (byName !== 0) return byName;
    return a.id - b.id;
  });
}

function sortOrderItems<T extends ReleaseWine>(wines: readonly T[]): T[] {
  return [...wines].sort((a, b) => {
    const bySort = compareSortOrder(a, b);
    if (bySort !== 0) return bySort;
    const byScore = blendedScore(b) - blendedScore(a);
    if (byScore !== 0) return byScore;
    const byName = (a.producer_name ?? "").localeCompare(
      b.producer_name ?? "",
      "sv",
    );
    if (byName !== 0) return byName;
    return a.id - b.id;
  });
}

function groupByDate<T extends ReleaseWine>(
  wines: readonly T[],
  dateOrder: "asc" | "desc",
): ReleaseDateGroup<T>[] {
  const byDate = new Map<string, T[]>();
  for (const wine of wines) {
    const key = launchDateKey(wine.product_launch_date);
    if (!key) continue;
    const list = byDate.get(key) ?? [];
    list.push(wine);
    byDate.set(key, list);
  }
  const keys = [...byDate.keys()].sort((a, b) =>
    dateOrder === "asc" ? a.localeCompare(b) : b.localeCompare(a),
  );
  return keys.map((dateKey) => ({
    dateKey,
    wines: sortWithinDate(byDate.get(dateKey) ?? []),
  }));
}

/**
 * Split published release-calendar rows into upcoming, just-released, and
 * order-assortment groups. Dates are Stockholm calendar dates. Rows older than
 * 60 days (and not order assortment) are omitted. Nothing is unpublished.
 *
 * Order assortment (Ordervaror) and rows without a launch date go to
 * `orderItems` so they stay visible outside the temporary-range calendar.
 */
export function groupReleaseWines<T extends ReleaseWine>(
  wines: readonly T[],
  now: Date,
): ReleaseCalendar<T> {
  const today = stockholmDateKey(now);
  const cutoff = addCalendarDays(today, -60);
  const upcoming: T[] = [];
  const released: T[] = [];
  const orderItems: T[] = [];

  for (const wine of wines) {
    const key = launchDateKey(wine.product_launch_date);
    if (!key || isOrderAssortment(wine.assortment_text)) {
      orderItems.push(wine);
      continue;
    }
    if (key > today) upcoming.push(wine);
    else if (key >= cutoff && key <= today) released.push(wine);
  }

  return {
    upcoming: groupByDate(upcoming, "asc"),
    released: groupByDate(released, "desc"),
    orderItems: sortOrderItems(orderItems),
  };
}

function utcNoon(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function capitalize(value: string, locale: "en" | "sv"): string {
  if (!value) return value;
  const tag = locale === "sv" ? "sv-SE" : "en-GB";
  return value.charAt(0).toLocaleUpperCase(tag) + value.slice(1);
}

/** "Fredag 6 november" / "Friday 6 November". */
export function formatReleaseGroupHeading(
  dateKey: string,
  locale: "en" | "sv",
): string {
  const date = utcNoon(dateKey);
  const tag = locale === "sv" ? "sv-SE" : "en-GB";
  const weekday = new Intl.DateTimeFormat(tag, {
    timeZone: "UTC",
    weekday: "long",
  }).format(date);
  const month = new Intl.DateTimeFormat(tag, {
    timeZone: "UTC",
    month: "long",
  }).format(date);
  const day = date.getUTCDate();
  return `${capitalize(weekday, locale)} ${day} ${month}`;
}

/** "Släpps 6 nov" / "Out 6 Nov", or the released forms. */
export function formatReleaseCardLabel(
  dateKey: string,
  locale: "en" | "sv",
  kind: "upcoming" | "released",
): string {
  const date = utcNoon(dateKey);
  const tag = locale === "sv" ? "sv-SE" : "en-GB";
  const short = new Intl.DateTimeFormat(tag, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  })
    .format(date)
    .replace(/\./g, "");
  if (kind === "upcoming") {
    return locale === "sv" ? `Släpps ${short}` : `Out ${short}`;
  }
  return locale === "sv" ? `Släpptes ${short}` : `Released ${short}`;
}

export function formatReleaseUpdatedLabel(
  syncedAt: string | null,
  locale: "en" | "sv",
): string | null {
  if (!syncedAt) return null;
  const date = new Date(syncedAt);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = date.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", {
    timeZone: STOCKHOLM,
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return locale === "sv" ? `Uppdaterad ${formatted}` : `Updated ${formatted}`;
}

export function releaseMonthYear(now: Date, locale: "en" | "sv"): string {
  return new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", {
    timeZone: STOCKHOLM,
    month: "long",
    year: "numeric",
  }).format(now);
}

/**
 * Nya guide grouping (spec §11):
 * - Kommande: future launch dates, one section per date ("Släpps 18 december")
 * - Nyligen släppt: last 60 days, one section per ISO week ("Släppt vecka 49")
 * - Tidigare släpp: older than 60 days (kept in the guide)
 * - Ordervaror with a date stay in their week/date with an Ordervara badge
 * - Undated rows go to `undated`
 */
export function groupNewGuideWines<T extends ReleaseWine>(
  wines: readonly T[],
  now: Date,
): NewGuideCalendar<T> {
  const today = stockholmDateKey(now);
  const cutoff = addCalendarDays(today, -60);
  const upcoming: T[] = [];
  const recent: T[] = [];
  const older: T[] = [];
  const undated: T[] = [];

  for (const wine of wines) {
    const key = launchDateKey(wine.product_launch_date);
    if (!key) {
      undated.push(wine);
      continue;
    }
    if (key > today) upcoming.push(wine);
    else if (key >= cutoff) recent.push(wine);
    else older.push(wine);
  }

  return {
    upcoming: groupByDate(upcoming, "asc"),
    recentByWeek: groupWinesByLaunchIsoWeek(recent),
    older: sortWithinDate(older),
    undated: sortOrderItems(undated),
  };
}

/** "Släpps 18 december" / "Out 18 December". */
export function formatUpcomingReleaseHeading(
  dateKey: string,
  locale: "en" | "sv",
): string {
  const date = utcNoon(dateKey);
  const tag = locale === "sv" ? "sv-SE" : "en-GB";
  const day = date.getUTCDate();
  const month = new Intl.DateTimeFormat(tag, {
    timeZone: "UTC",
    month: "long",
  }).format(date);
  return locale === "sv" ? `Släpps ${day} ${month}` : `Out ${day} ${month}`;
}

/** "Släppt vecka 49" / "Released week 49". */
export function formatReleasedWeekHeading(
  isoWeek: number,
  locale: "en" | "sv",
): string {
  return locale === "sv"
    ? `Släppt vecka ${isoWeek}`
    : `Released week ${isoWeek}`;
}
