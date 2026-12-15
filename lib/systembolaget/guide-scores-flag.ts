/**
 * Feature flag for Systembolaget guide scores (Taste / Value / Heritage)
 * and the "Så rankar vi" explainer.
 *
 * Default OFF — Lucien's method and Margaux's copy are not public yet.
 * Turn on in an environment with either:
 *   SYSTEMBOLAGET_GUIDE_SCORES=true
 *   NEXT_PUBLIC_SYSTEMBOLAGET_GUIDE_SCORES=true
 *
 * When the flag is on but a wine has no complete score triple, the score
 * UI stays hidden for that wine (and "Så rankar vi" stays hidden when no
 * wine on the page has a complete triple). Example scores for local /
 * preview screenshots: also set SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES=true
 * (never enable examples in production).
 */

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw == null || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes" || v === "on") return true;
  if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  return fallback;
}

/** Scores + "Så rankar vi". Default OFF in every environment. */
export function isSystembolagetGuideScoresEnabled(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): boolean {
  return (
    parseBool(env.SYSTEMBOLAGET_GUIDE_SCORES, false) ||
    parseBool(env.NEXT_PUBLIC_SYSTEMBOLAGET_GUIDE_SCORES, false)
  );
}

/**
 * Inject mockup example scores when real score_* columns are empty.
 * Default OFF. Only for local/preview screenshots — never production.
 */
export function isSystembolagetGuideScoreExamplesEnabled(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): boolean {
  return parseBool(env.SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES, false);
}
