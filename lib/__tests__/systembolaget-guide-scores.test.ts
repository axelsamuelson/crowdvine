import { afterEach, describe, expect, it } from "vitest";

import {
  attachGuideScores,
  guideHasVisibleScores,
  orderWinesForGuideDisplay,
} from "@/lib/systembolaget/attach-guide-scores";
import {
  buildGuideScores,
  compareByGuideScores,
  computeGuideScoreTotal,
  countGuideScores,
  hasCompleteGuideScores,
  hasDisplayableGuideScores,
  rawGuideScoreMean,
  roundHalfUp,
  shouldShowTasteVintageNote,
} from "@/lib/systembolaget/guide-scores";
import {
  isSystembolagetGuideScoreExamplesEnabled,
  isSystembolagetGuideScoresEnabled,
} from "@/lib/systembolaget/guide-scores-flag";
import {
  APPROVED_PACT_GUIDE_LINKS,
  pactLinkForProduct,
  pactLinkLabel,
} from "@/lib/systembolaget/guide-pact-links";
import type { SystembolagetGuideWine } from "@/lib/systembolaget/guide-wines";

function wine(
  partial: Partial<SystembolagetGuideWine> &
    Pick<SystembolagetGuideWine, "id" | "product_number">,
): SystembolagetGuideWine {
  return {
    verdict: "recommended",
    category: "best",
    editorial_note_sv: "",
    editorial_note_en: null,
    producer_note_sv: null,
    producer_note_en: null,
    top_100_producer_name: null,
    sort_order: 100,
    previous_sort_order: null,
    first_published_at: null,
    last_reviewed_at: null,
    rank_status: "unchanged",
    rank_delta: null,
    name_bold: "Wine",
    name_thin: null,
    producer_name: "Producer",
    category_level_2: null,
    country: null,
    origin_level_1: null,
    vintage: 2023,
    price: 199,
    volume: 750,
    alcohol_percentage: null,
    grapes: null,
    assortment_text: null,
    is_organic: null,
    image_url: null,
    synced_at: "2026-12-01T00:00:00Z",
    availability_state: "available",
    store_count: null,
    wine_score: null,
    score_adjust: 0,
    product_launch_date: null,
    ...partial,
  } as SystembolagetGuideWine;
}

describe("guide score math", () => {
  it("rounds half up for the total mean (0.5 → next integer)", () => {
    expect(roundHalfUp(89.5)).toBe(90);
    expect(computeGuideScoreTotal(92, 88, 90)).toBe(90);
    expect(computeGuideScoreTotal(95, 74, 99)).toBe(89);
    // 89.5 mean of two scores → 90
    expect(computeGuideScoreTotal(89, 90, null)).toBe(90);
  });

  it("computes total for 3/3 and each 2/3 missing-one case", () => {
    expect(computeGuideScoreTotal(90, 80, 70)).toBe(80);
    expect(computeGuideScoreTotal(null, 80, 70)).toBe(75);
    expect(computeGuideScoreTotal(90, null, 70)).toBe(80);
    expect(computeGuideScoreTotal(90, 80, null)).toBe(85);
  });

  it("returns null for 1/3 and 0/3 scores", () => {
    expect(computeGuideScoreTotal(90, null, null)).toBeNull();
    expect(computeGuideScoreTotal(null, 80, null)).toBeNull();
    expect(computeGuideScoreTotal(null, null, 70)).toBeNull();
    expect(computeGuideScoreTotal(null, null, null)).toBeNull();
  });

  it("counts and flags displayable vs complete scores", () => {
    expect(countGuideScores({ taste: 90, value: 90, heritage: 90 })).toBe(3);
    expect(countGuideScores({ taste: null, value: 90, heritage: 90 })).toBe(2);
    expect(countGuideScores({ taste: 90, value: null, heritage: null })).toBe(
      1,
    );
    expect(countGuideScores({ taste: null, value: null, heritage: null })).toBe(
      0,
    );

    expect(
      hasDisplayableGuideScores({ taste: 90, value: 90, heritage: null }),
    ).toBe(true);
    expect(
      hasDisplayableGuideScores({ taste: 90, value: null, heritage: null }),
    ).toBe(false);
    expect(
      hasCompleteGuideScores({ taste: 90, value: 90, heritage: null }),
    ).toBe(false);
    expect(
      hasCompleteGuideScores({ taste: 90, value: 90, heritage: 90 }),
    ).toBe(true);
  });

  it("buildGuideScores wires scoreCount and tasteSourceVintage", () => {
    const scores = buildGuideScores(
      { taste: null, value: 88, heritage: 90 },
      { tasteSourceVintage: 2021 },
    );
    expect(scores.total).toBe(89);
    expect(scores.scoreCount).toBe(2);
    expect(scores.tasteSourceVintage).toBe(2021);
    expect(scores.taste).toBeNull();
  });
});

describe("guide score sorting", () => {
  it("orders by total → raw mean → 3 before 2 → sort_order; <2 last", () => {
    const rows = [
      {
        product_number: "one-score",
        sort_order: 1,
        scores: buildGuideScores({ taste: 99, value: null, heritage: null }),
      },
      {
        product_number: "two-a",
        sort_order: 10,
        // total 90, raw mean 90
        scores: buildGuideScores({ taste: null, value: 90, heritage: 90 }),
      },
      {
        product_number: "three-lower-mean",
        sort_order: 5,
        // total 90, raw mean 90.333… beats two-a on raw mean
        scores: buildGuideScores({ taste: 91, value: 90, heritage: 90 }),
      },
      {
        product_number: "three-tie",
        sort_order: 20,
        // total 90, raw mean 90 — same as two-b; 3 before 2
        scores: buildGuideScores({ taste: 90, value: 90, heritage: 90 }),
      },
      {
        product_number: "two-b",
        sort_order: 2,
        scores: buildGuideScores({ taste: 90, value: 90, heritage: null }),
      },
      {
        product_number: "higher-total",
        sort_order: 99,
        scores: buildGuideScores({ taste: 95, value: 95, heritage: 95 }),
      },
      {
        product_number: "zero",
        sort_order: 0,
        scores: buildGuideScores({
          taste: null,
          value: null,
          heritage: null,
        }),
      },
    ];

    const ordered = [...rows].sort(compareByGuideScores);
    expect(ordered.map((row) => row.product_number)).toEqual([
      "higher-total",
      "three-lower-mean",
      "three-tie",
      "two-b",
      "two-a",
      "zero",
      "one-score",
    ]);

    expect(rawGuideScoreMean(rows[2]!.scores)).toBeCloseTo(90.333, 2);
  });

  it("preserves sort_order among wines with fewer than 2 scores", () => {
    const rows = [
      {
        product_number: "b",
        sort_order: 2,
        scores: buildGuideScores({ taste: 50, value: null, heritage: null }),
      },
      {
        product_number: "a",
        sort_order: 1,
        scores: null,
      },
    ];
    const ordered = [...rows].sort(compareByGuideScores);
    expect(ordered.map((row) => row.product_number)).toEqual(["a", "b"]);
  });
});

describe("taste vintage note display", () => {
  it("shows only on places 1–20 when vintages differ", () => {
    expect(shouldShowTasteVintageNote(1, 2020, 2022)).toBe(true);
    expect(shouldShowTasteVintageNote(20, 2020, 2022)).toBe(true);
    expect(shouldShowTasteVintageNote(21, 2020, 2022)).toBe(false);
    expect(shouldShowTasteVintageNote(0, 2020, 2022)).toBe(false);
  });

  it("hides when vintages match or either side is missing", () => {
    expect(shouldShowTasteVintageNote(5, 2022, 2022)).toBe(false);
    expect(shouldShowTasteVintageNote(5, null, 2022)).toBe(false);
    expect(shouldShowTasteVintageNote(5, 2020, null)).toBe(false);
  });
});

describe("scores feature flag (default OFF)", () => {
  afterEach(() => {
    delete process.env.SYSTEMBOLAGET_GUIDE_SCORES;
    delete process.env.NEXT_PUBLIC_SYSTEMBOLAGET_GUIDE_SCORES;
    delete process.env.SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES;
  });

  it("is off when unset", () => {
    expect(isSystembolagetGuideScoresEnabled({})).toBe(false);
    expect(isSystembolagetGuideScoreExamplesEnabled({})).toBe(false);
  });

  it("turns on with either env key", () => {
    expect(
      isSystembolagetGuideScoresEnabled({ SYSTEMBOLAGET_GUIDE_SCORES: "true" }),
    ).toBe(true);
    expect(
      isSystembolagetGuideScoresEnabled({
        NEXT_PUBLIC_SYSTEMBOLAGET_GUIDE_SCORES: "true",
      }),
    ).toBe(true);
  });

  it("hides scores when the flag is off even with example env", () => {
    const rows = attachGuideScores(
      [wine({ id: 1, product_number: "9373801", wine_score: 86 })],
      {
        SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES: "true",
      },
    );
    expect(rows[0]?.scores).toBeNull();
    expect(guideHasVisibleScores(rows)).toBe(false);
  });

  it("attaches example scores when both flags are on", () => {
    const rows = attachGuideScores(
      [wine({ id: 1, product_number: "9373801", wine_score: 86 })],
      {
        SYSTEMBOLAGET_GUIDE_SCORES: "true",
        SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES: "true",
      },
    );
    expect(rows[0]?.scores?.total).toBe(90);
    expect(rows[0]?.scores?.scoreCount).toBe(3);
    expect(rows[0]?.scores?.isExample).toBe(true);
    expect(guideHasVisibleScores(rows)).toBe(true);
  });

  it("uses DB taste_score/value_score/heritage_score when >= 2 present", () => {
    const rows = attachGuideScores(
      [
        wine({
          id: 1,
          product_number: "db-two",
          taste_score: null,
          value_score: 80,
          heritage_score: 90,
          taste_source_vintage: 2019,
        }),
      ],
      { SYSTEMBOLAGET_GUIDE_SCORES: "true" },
    );
    expect(rows[0]?.scores?.total).toBe(85);
    expect(rows[0]?.scores?.scoreCount).toBe(2);
    expect(rows[0]?.scores?.tasteSourceVintage).toBe(2019);
    expect(rows[0]?.scores?.isExample).toBe(false);
    expect(guideHasVisibleScores(rows)).toBe(true);
  });

  it("does not treat a single DB score as displayable", () => {
    const rows = attachGuideScores(
      [
        wine({
          id: 1,
          product_number: "db-one",
          taste_score: 95,
          value_score: null,
          heritage_score: null,
        }),
      ],
      { SYSTEMBOLAGET_GUIDE_SCORES: "true" },
    );
    expect(rows[0]?.scores).toBeNull();
    expect(guideHasVisibleScores(rows)).toBe(false);
  });

  it("orders by total when scores are visible", () => {
    const rows = attachGuideScores(
      [
        wine({
          id: 1,
          product_number: "a",
          sort_order: 1,
          wine_score: 80,
        }),
        wine({
          id: 2,
          product_number: "b",
          sort_order: 2,
          wine_score: 95,
        }),
      ],
      {
        SYSTEMBOLAGET_GUIDE_SCORES: "true",
        SYSTEMBOLAGET_GUIDE_SCORES_EXAMPLES: "true",
      },
    );
    const ordered = orderWinesForGuideDisplay(rows);
    expect(ordered.map((row) => row.product_number)).toEqual(["b", "a"]);
  });
});

describe("approved PACT links", () => {
  it("maps the verified producer links and never wraps the arrow alone", () => {
    expect(Object.keys(APPROVED_PACT_GUIDE_LINKS).sort()).toEqual([
      "7054401",
      "7544501",
      "9220601",
      "9249201",
    ]);
    const serol = pactLinkForProduct("9220601");
    expect(serol?.kind).toBe("producer");
    if (serol?.kind === "producer") {
      expect(serol.href).toBe("/producenter/domaine-serol");
      expect(pactLinkLabel(serol, "sv")).toContain("\u00a0→");
      expect(pactLinkLabel(serol, "sv")).toContain("Domaine Sérol");
    }
  });

  it("returns null when there is no approved match", () => {
    expect(pactLinkForProduct("0000000")).toBeNull();
  });
});
