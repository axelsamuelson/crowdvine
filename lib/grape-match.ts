/**
 * Exact grape-variety matching for shop PLPs (/vin/<druv-slug>) and filters.
 *
 * Wines store free-text `grape_varieties` (e.g. "Grenache Blanc, Roussanne").
 * Matching splits on separators, normalizes accents/case, applies synonyms,
 * then requires EXACT equality of a part with the page/filter grape.
 */

/**
 * Variant → canonical display name.
 * Keys are {@link normalizeGrapeToken} results (lowercase, no accents).
 */
export const GRAPE_CANONICAL_SYNONYMS: Readonly<Record<string, string>> = {
  mourvedre: "Mourvèdre",
  maccabeu: "Macabeu",
  rousanne: "Roussanne",
  "syrah/shiraz": "Syrah",
  shiraz: "Syrah",
  "grenache noir": "Grenache",
  chenin: "Chenin Blanc",
  sauvignon: "Sauvignon Blanc",
  "muscat (petit grain blanc)": "Muscat Blanc à Petits Grains",
  "muscat petit grain": "Muscat Blanc à Petits Grains",
};

/** Lowercase, strip accents (NFD + diacritics), collapse whitespace, trim. */
export function normalizeGrapeToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Apply {@link GRAPE_CANONICAL_SYNONYMS} after normalization; else trimmed raw. */
export function canonicalizeGrapeToken(raw: string): string {
  const key = normalizeGrapeToken(raw);
  if (!key) return "";
  return GRAPE_CANONICAL_SYNONYMS[key] ?? raw.trim();
}

/** Normalized key of the canonical form — used for equality checks. */
export function grapeMatchKey(raw: string): string {
  const canonical = canonicalizeGrapeToken(raw);
  return canonical ? normalizeGrapeToken(canonical) : "";
}

/** Split `grape_varieties` on `,` and `;`, trim, drop empties. */
export function parseGrapeVarietyParts(
  raw: string | null | undefined,
): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * True iff some part of `grapeVarieties`, after normalize + canonicalize,
 * is exactly equal to `targetGrape` (also normalize + canonicalize).
 */
export function grapeVarietiesInclude(
  grapeVarieties: string | null | undefined,
  targetGrape: string,
): boolean {
  const targetKey = grapeMatchKey(targetGrape);
  if (!targetKey) return false;
  return parseGrapeVarietyParts(grapeVarieties).some(
    (part) => grapeMatchKey(part) === targetKey,
  );
}

/** True iff the single grape label matches the target (same rules). */
export function grapeLabelMatches(label: string, targetGrape: string): boolean {
  const targetKey = grapeMatchKey(targetGrape);
  if (!targetKey) return false;
  return grapeMatchKey(label) === targetKey;
}
