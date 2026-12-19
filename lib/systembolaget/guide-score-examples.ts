/**
 * Mockup example scores (Inès variant B). Used only when
 * SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES=true and the feature flag is on.
 * Real scores replace these once taste_score / value_score / heritage_score
 * exist on systembolaget_guide_wines.
 *
 * Keys are Systembolaget product_number strings from the 2026-12-15 mockups.
 */

import type { GuideScoreTriple } from "@/lib/systembolaget/guide-scores";

export const GUIDE_SCORE_EXAMPLES: Readonly<
  Record<string, GuideScoreTriple>
> = {
  // Mockup sample totals (Inès variant B). Product numbers from live `best`.
  "9373801": { taste: 92, value: 88, heritage: 90 }, // Occhipinti Il Frappato → 90
  "7328302": { taste: 95, value: 74, heritage: 99 }, // Radikon → 89
  "9112801": { taste: 90, value: 96, heritage: 78 }, // Cornelissen Susucaru → 88
  "9035301": { taste: 82, value: 72, heritage: 92 }, // Nikolaihof → 82
};

/**
 * Deterministic placeholder scores from existing wine_score when no mapped
 * example exists. Keeps Taste/Value/Heritage equal so total = wine_score.
 * Marked as example data in the UI.
 */
export function exampleScoresFromWineScore(
  wineScore: number | null | undefined,
): GuideScoreTriple | null {
  if (wineScore == null || !Number.isFinite(wineScore)) return null;
  const n = Math.max(0, Math.min(100, Math.round(wineScore)));
  return { taste: n, value: n, heritage: n };
}
