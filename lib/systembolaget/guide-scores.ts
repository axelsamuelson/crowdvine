/**
 * Variant B scores: Taste, Value, Heritage as integers 0–100.
 * Total = round(mean of existing scores) when at least 2 of 3 exist
 * (half-up: 0.5 → next integer); otherwise null.
 */

export type GuideScoreTriple = {
  taste: number | null;
  value: number | null;
  heritage: number | null;
};

export type GuideScores = GuideScoreTriple & {
  total: number | null;
  /** How many of Taste / Value / Heritage are present (0..3). */
  scoreCount: 0 | 1 | 2 | 3;
  /**
   * Vintage the Taste score applies to. Cards (places 1–20) may note a
   * mismatch vs the sold vintage. Never show score sources publicly.
   */
  tasteSourceVintage: number | null;
  /** True when scores come from the temporary example map (EXEMPELDATA). */
  isExample: boolean;
};

function asScoreInt(raw: number | null | undefined): number | null {
  if (raw == null || !Number.isFinite(raw)) return null;
  const n = Math.round(raw);
  if (n < 0 || n > 100) return null;
  return n;
}

function asVintageInt(raw: number | null | undefined): number | null {
  if (raw == null || !Number.isFinite(raw)) return null;
  const n = Math.round(raw);
  if (n < 1900 || n > 2100) return null;
  return n;
}

/** Half-up round for non-negative averages (0.5 → 1). */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

export function countGuideScores(
  scores: GuideScoreTriple | GuideScores | null | undefined,
): 0 | 1 | 2 | 3 {
  if (!scores) return 0;
  let n = 0;
  if (scores.taste != null) n += 1;
  if (scores.value != null) n += 1;
  if (scores.heritage != null) n += 1;
  return n as 0 | 1 | 2 | 3;
}

/**
 * Rounded average of existing scores when at least 2 of 3 are present.
 */
export function computeGuideScoreTotal(
  taste: number | null,
  value: number | null,
  heritage: number | null,
): number | null {
  const present = [taste, value, heritage].filter(
    (score): score is number => score != null,
  );
  if (present.length < 2) return null;
  const mean = present.reduce((sum, score) => sum + score, 0) / present.length;
  return roundHalfUp(mean);
}

/** Unrounded mean of existing scores; null when fewer than 2. */
export function rawGuideScoreMean(
  scores: GuideScoreTriple | GuideScores | null | undefined,
): number | null {
  if (!scores) return null;
  const present = [scores.taste, scores.value, scores.heritage].filter(
    (score): score is number => score != null,
  );
  if (present.length < 2) return null;
  return present.reduce((sum, score) => sum + score, 0) / present.length;
}

/** True when all three scores are present. */
export function hasCompleteGuideScores(
  scores: GuideScoreTriple | GuideScores | null | undefined,
): boolean {
  return countGuideScores(scores) === 3;
}

/**
 * True when at least 2 of 3 scores exist — enough for a total and for
 * card/table score UI.
 */
export function hasDisplayableGuideScores(
  scores: GuideScoreTriple | GuideScores | null | undefined,
): boolean {
  return countGuideScores(scores) >= 2;
}

export function buildGuideScores(
  triple: GuideScoreTriple,
  options?: {
    isExample?: boolean;
    tasteSourceVintage?: number | null;
  },
): GuideScores {
  const taste = asScoreInt(triple.taste);
  const value = asScoreInt(triple.value);
  const heritage = asScoreInt(triple.heritage);
  return {
    taste,
    value,
    heritage,
    total: computeGuideScoreTotal(taste, value, heritage),
    scoreCount: countGuideScores({ taste, value, heritage }),
    tasteSourceVintage: asVintageInt(options?.tasteSourceVintage ?? null),
    isExample: options?.isExample === true,
  };
}

/**
 * Show the Taste vintage note on cards for places 1–20 only when the
 * Taste source vintage is set and differs from the sold vintage.
 */
export function shouldShowTasteVintageNote(
  place: number,
  tasteSourceVintage: number | null | undefined,
  soldVintage: number | null | undefined,
): boolean {
  if (place < 1 || place > 20) return false;
  if (tasteSourceVintage == null || soldVintage == null) return false;
  return tasteSourceVintage !== soldVintage;
}

/**
 * Sort key for placement when scores drive the list.
 * Displayable (>=2) first → higher total → higher raw mean →
 * 3 scores before 2 → sort_order. Fewer than 2 scores sort last.
 */
export function compareByGuideScores<
  T extends {
    sort_order: number;
    product_number: string;
    scores?: GuideScores | null;
  },
>(a: T, b: T): number {
  const aDisplay = hasDisplayableGuideScores(a.scores);
  const bDisplay = hasDisplayableGuideScores(b.scores);
  if (aDisplay !== bDisplay) return aDisplay ? -1 : 1;
  if (aDisplay && bDisplay && a.scores && b.scores) {
    const aTotal = a.scores.total ?? 0;
    const bTotal = b.scores.total ?? 0;
    if (aTotal !== bTotal) return bTotal - aTotal;
    const aMean = rawGuideScoreMean(a.scores) ?? 0;
    const bMean = rawGuideScoreMean(b.scores) ?? 0;
    if (aMean !== bMean) return bMean - aMean;
    const aCount = a.scores.scoreCount;
    const bCount = b.scores.scoreCount;
    if (aCount !== bCount) return bCount - aCount;
  }
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.product_number.localeCompare(b.product_number);
}

/** Format a score cell: integer or en-dash. */
export function formatGuideScore(value: number | null | undefined): string {
  if (value == null) return "–";
  return String(value);
}
