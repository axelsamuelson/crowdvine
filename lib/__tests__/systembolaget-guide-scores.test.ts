import { afterEach, describe, expect, it } from "vitest";

import {
  attachGuideScores,
  guideHasVisibleScores,
  orderWinesForGuideDisplay,
} from "@/lib/systembolaget/attach-guide-scores";
import {
  computeGuideScoreTotal,
  hasCompleteGuideScores,
  roundHalfUp,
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
  it("rounds half up for the total mean", () => {
    expect(roundHalfUp(89.5)).toBe(90);
    expect(computeGuideScoreTotal(92, 88, 90)).toBe(90);
    expect(computeGuideScoreTotal(95, 74, 99)).toBe(89);
    expect(computeGuideScoreTotal(90, null, 90)).toBeNull();
  });

  it("requires all three scores for a complete triple", () => {
    expect(
      hasCompleteGuideScores({ taste: 90, value: 90, heritage: null }),
    ).toBe(false);
    expect(
      hasCompleteGuideScores({ taste: 90, value: 90, heritage: 90 }),
    ).toBe(true);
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
    expect(rows[0]?.scores?.isExample).toBe(true);
    expect(guideHasVisibleScores(rows)).toBe(true);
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
