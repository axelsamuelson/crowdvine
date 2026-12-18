/**
 * Variant B scores: Taste, Value, Heritage as integers 0–100.
 * Total = round((taste + value + heritage) / 3) with half-up rounding.
 * Incomplete triples never average — show "–" for total.
 */

export type GuideScoreTriple = {
  taste: number | null;
  value: number | null;
  heritage: number | null;
};

export type GuideScores = GuideScoreTriple & {
  total: number | null;
  /** True when scores come from the temporary example map (EXEMPELDATA). */
  isExample: boolean;
};

function asScoreInt(raw: number | null | undefined): number | null {
  if (raw == null || !Number.isFinite(raw)) return null;
  const n = Math.round(raw);
  if (n < 0 || n > 100) return null;
  return n;
}

/** Half-up round for non-negative averages (0.5 → 1). */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

export function computeGuideScoreTotal(
  taste: number | null,
  value: number | null,
  heritage: number | null,
): number | null {
  if (taste == null || value == null || heritage == null) return null;
  return roundHalfUp((taste + value + heritage) / 3);
}

export function hasCompleteGuideScores(
  scores: GuideScoreTriple | GuideScores | null | undefined,
): boolean {
  if (!scores) return false;
  return (
    scores.taste != null && scores.value != null && scores.heritage != null
  );
}

export function buildGuideScores(
  triple: GuideScoreTriple,
  options?: { isExample?: boolean },
): GuideScores {
  const taste = asScoreInt(triple.taste);
  const value = asScoreInt(triple.value);
  const heritage = asScoreInt(triple.heritage);
  return {
    taste,
    value,
    heritage,
    total: computeGuideScoreTotal(taste, value, heritage),
    isExample: options?.isExample === true,
  };
}

/**
 * Sort key for placement when scores drive the list.
 * Complete scores first (higher total, then higher raw mean), then
 * incomplete / missing last, with sort_order as stable tie-break.
 */
export function compareByGuideScores<
  T extends {
    sort_order: number;
    product_number: string;
    scores?: GuideScores | null;
  },
>(a: T, b: T): number {
  const aComplete = hasCompleteGuideScores(a.scores);
  const bComplete = hasCompleteGuideScores(b.scores);
  if (aComplete !== bComplete) return aComplete ? -1 : 1;
  if (aComplete && bComplete && a.scores && b.scores) {
    const aTotal = a.scores.total ?? 0;
    const bTotal = b.scores.total ?? 0;
    if (aTotal !== bTotal) return bTotal - aTotal;
    const aMean =
      ((a.scores.taste ?? 0) + (a.scores.value ?? 0) + (a.scores.heritage ?? 0)) /
      3;
    const bMean =
      ((b.scores.taste ?? 0) + (b.scores.value ?? 0) + (b.scores.heritage ?? 0)) /
      3;
    if (aMean !== bMean) return bMean - aMean;
  }
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.product_number.localeCompare(b.product_number);
}

/** Format a score cell: integer or en-dash. */
export function formatGuideScore(value: number | null | undefined): string {
  if (value == null) return "–";
  return String(value);
}
