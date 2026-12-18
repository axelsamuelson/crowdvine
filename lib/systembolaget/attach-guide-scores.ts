import {
  exampleScoresFromWineScore,
  GUIDE_SCORE_EXAMPLES,
} from "@/lib/systembolaget/guide-score-examples";
import {
  isSystembolagetGuideScoreExamplesEnabled,
  isSystembolagetGuideScoresEnabled,
} from "@/lib/systembolaget/guide-scores-flag";
import {
  buildGuideScores,
  compareByGuideScores,
  hasCompleteGuideScores,
  type GuideScores,
} from "@/lib/systembolaget/guide-scores";
import type { SystembolagetGuideWine } from "@/lib/systembolaget/guide-wines";

export type SystembolagetGuideWineWithScores = SystembolagetGuideWine & {
  scores: GuideScores | null;
  score_taste?: number | null;
  score_value?: number | null;
  score_heritage?: number | null;
};

function resolveScoresForWine(
  wine: SystembolagetGuideWine & {
    score_taste?: number | null;
    score_value?: number | null;
    score_heritage?: number | null;
  },
  useExamples: boolean,
): GuideScores | null {
  const fromDb = buildGuideScores({
    taste: wine.score_taste ?? null,
    value: wine.score_value ?? null,
    heritage: wine.score_heritage ?? null,
  });
  if (hasCompleteGuideScores(fromDb)) {
    return { ...fromDb, isExample: false };
  }

  if (!useExamples) return null;

  const mapped = GUIDE_SCORE_EXAMPLES[wine.product_number];
  if (mapped) {
    return buildGuideScores(mapped, { isExample: true });
  }
  const fromWineScore = exampleScoresFromWineScore(wine.wine_score);
  if (fromWineScore) {
    return buildGuideScores(fromWineScore, { isExample: true });
  }
  return null;
}

/**
 * Attach Variant B scores when the feature flag is on.
 * When the flag is off, scores stay null and callers hide the UI.
 */
export function attachGuideScores(
  wines: readonly SystembolagetGuideWine[],
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): SystembolagetGuideWineWithScores[] {
  const flagOn = isSystembolagetGuideScoresEnabled(env);
  const useExamples =
    flagOn && isSystembolagetGuideScoreExamplesEnabled(env);

  return wines.map((wine) => {
    if (!flagOn) {
      return { ...wine, scores: null };
    }
    return {
      ...wine,
      scores: resolveScoresForWine(wine, useExamples),
    };
  });
}

/** True when at least one wine has a complete triple (show "Så rankar vi"). */
export function guideHasVisibleScores(
  wines: readonly SystembolagetGuideWineWithScores[],
): boolean {
  return wines.some((wine) => hasCompleteGuideScores(wine.scores));
}

/**
 * When the score flag is on and any wine has a complete triple, re-order by
 * total (then raw mean, then sort_order). Otherwise keep incoming order.
 */
export function orderWinesForGuideDisplay(
  wines: readonly SystembolagetGuideWineWithScores[],
): SystembolagetGuideWineWithScores[] {
  if (!guideHasVisibleScores(wines)) return [...wines];
  return [...wines].sort(compareByGuideScores);
}
