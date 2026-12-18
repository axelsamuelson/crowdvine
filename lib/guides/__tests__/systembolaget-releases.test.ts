import { describe, expect, it } from "vitest";

import { newNaturalWinesSystembolagetTitle } from "@/lib/guides/articles/new-natural-wines-systembolaget";
import { articlePath } from "@/lib/guides/guide-types";
import { newNaturalWinesSystembolagetArticle } from "@/lib/guides/articles/new-natural-wines-systembolaget";
import { SYSTEMBOLAGET_RANKED_LISTS } from "@/lib/guides/systembolaget-list-links";
import {
  formatIssueWeekHeading,
  formatReleaseCardLabel,
  formatReleasedWeekHeading,
  formatReleaseGroupHeading,
  formatReleaseUpdatedLabel,
  formatUpcomingReleaseHeading,
  groupNewGuideWines,
  groupReleaseWines,
  groupWinesByLaunchIsoWeek,
  isoWeekFromDateKey,
  isoWeekFromLaunchDate,
  isOrderAssortment,
  type ReleaseWine,
} from "@/lib/guides/systembolaget-release-groups";
import { GUIDE_WINE_CATEGORIES } from "@/lib/systembolaget/guide-wine-categories";
import {
  groupRecommendationIssuesByWeek,
  type RecommendationIssueWine,
} from "@/lib/systembolaget/recommendation-wines";

const TODAY = new Date("2026-10-28T12:00:00+01:00");

function wine(
  id: number,
  producer: string,
  launch: string | null,
  score: number | null = null,
  adjust = 0,
  assortment: string | null = "Tillfälligt sortiment",
  sortOrder?: number,
): ReleaseWine {
  return {
    id,
    producer_name: producer,
    product_launch_date: launch,
    wine_score: score,
    score_adjust: adjust,
    assortment_text: assortment,
    ...(sortOrder !== undefined ? { sort_order: sortOrder } : {}),
  };
}

describe("Systembolaget release calendar", () => {
  it("keeps new out of the ranked lists", () => {
    expect(GUIDE_WINE_CATEGORIES).toContain("new");
    expect(SYSTEMBOLAGET_RANKED_LISTS.map((list) => list.category)).not.toContain(
      "new",
    );
    expect(
      articlePath(newNaturalWinesSystembolagetArticle, "sv"),
    ).toBe("/guider/nya-naturviner-systembolaget");
    expect(
      articlePath(newNaturalWinesSystembolagetArticle, "en"),
    ).toBe("/guides/new-natural-wines-systembolaget");
  });

  it("groups the 28 October calendar and ages October 30 into just released", () => {
    const rows = [
      wine(1, "Coulée de Serrant", "2026-10-30"),
      wine(2, "Ostertag", "2026-10-30T00:00:00.000Z"),
      wine(3, "Trebbiolo", "2026-11-06", 70),
      wine(4, "Joiseph", "2026-11-06", 80),
      wine(5, "Frontonio", "2026-11-06", 80),
      wine(6, "Quarticello", "2026-11-06", 60),
      wine(7, "Pietramore", "2026-11-13"),
      wine(8, "Older", "2026-08-28"),
      wine(9, "Boundary", "2026-08-29"),
      wine(10, "No date", null),
    ];

    const onThe28th = groupReleaseWines(rows, TODAY);
    expect(onThe28th.upcoming.map((group) => group.dateKey)).toEqual([
      "2026-10-30",
      "2026-11-06",
      "2026-11-13",
    ]);
    expect(onThe28th.upcoming[0]?.wines.map((row) => row.producer_name)).toEqual([
      "Coulée de Serrant",
      "Ostertag",
    ]);
    expect(onThe28th.upcoming[1]?.wines.map((row) => row.producer_name)).toEqual([
      "Frontonio",
      "Joiseph",
      "Trebbiolo",
      "Quarticello",
    ]);
    expect(onThe28th.upcoming[2]?.wines.map((row) => row.producer_name)).toEqual([
      "Pietramore",
    ]);
    expect(onThe28th.released.map((row) => row.wines.map((item) => item.id))).toEqual([
      [9],
    ]);
    expect(onThe28th.orderItems.map((row) => row.producer_name)).toEqual([
      "No date",
    ]);

    const onThe30th = groupReleaseWines(
      rows,
      new Date("2026-10-30T10:00:00+01:00"),
    );
    expect(onThe30th.upcoming.map((group) => group.dateKey)).toEqual([
      "2026-11-06",
      "2026-11-13",
    ]);
    expect(
      onThe30th.released.flatMap((group) => group.wines.map((row) => row.id)),
    ).toEqual([1, 2]);
  });

  it("puts Ordervaror and undated wines in orderItems (e.g. Superglitzer)", () => {
    expect(isOrderAssortment("Ordervaror")).toBe(true);
    expect(isOrderAssortment("Tillfälligt sortiment")).toBe(false);

    const calendar = groupReleaseWines(
      [
        wine(1, "Ostertag", "2026-10-30", null, 0, "Tillfälligt sortiment", 1),
        wine(
          2,
          "Superglitzer",
          "2026-11-02",
          null,
          0,
          "Ordervaror",
          3,
        ),
        wine(3, "Undated", null, null, 0, "Tillfälligt sortiment", 2),
      ],
      TODAY,
    );

    expect(calendar.orderItems.map((row) => row.producer_name)).toEqual([
      "Undated",
      "Superglitzer",
    ]);
    expect(calendar.upcoming.map((group) => group.dateKey)).toEqual([
      "2026-10-30",
    ]);
    expect(
      calendar.upcoming.flatMap((group) =>
        group.wines.map((row) => row.producer_name),
      ),
    ).toEqual(["Ostertag"]);
  });

  it("formats headings, card labels, and published-at updated line", () => {
    expect(formatReleaseGroupHeading("2026-11-06", "sv")).toBe(
      "Fredag 6 november",
    );
    expect(formatReleaseGroupHeading("2026-11-06", "en")).toBe(
      "Friday 6 November",
    );
    expect(formatReleaseCardLabel("2026-11-06", "sv", "upcoming")).toBe(
      "Släpps 6 nov",
    );
    expect(formatReleaseCardLabel("2026-11-06", "en", "upcoming")).toBe(
      "Out 6 Nov",
    );
    expect(formatReleaseCardLabel("2026-10-09", "sv", "released")).toBe(
      "Släpptes 9 okt",
    );
    expect(formatReleaseCardLabel("2026-10-09", "en", "released")).toBe(
      "Released 9 Oct",
    );
    expect(
      formatReleaseUpdatedLabel("2026-10-30T13:50:57.999Z", "sv"),
    ).toBe("Uppdaterad 30 oktober 2026");

    const title = newNaturalWinesSystembolagetTitle(TODAY);
    expect(title.sv).toBe(
      "Nya naturviner på Systembolaget: tillfälligt sortiment oktober 2026",
    );
    expect(title.en).toBe(
      "New natural wines at Systembolaget: October 2026 releases",
    );
  });

  it("does not mention Systembolaget prices in release-page copy", () => {
    const blob = [
      newNaturalWinesSystembolagetArticle.meta.sv,
      newNaturalWinesSystembolagetArticle.meta.en,
      newNaturalWinesSystembolagetArticle.hubCard.description.sv,
      newNaturalWinesSystembolagetArticle.hubCard.description.en,
      newNaturalWinesSystembolagetArticle.lede?.sv ?? "",
      newNaturalWinesSystembolagetArticle.lede?.en ?? "",
    ].join(" ");
    expect(blob.toLowerCase()).not.toMatch(/\bpris(er)?\b|\bprices?\b/);
  });

  it("formats issue week headings as Vecka / Week", () => {
    expect(formatIssueWeekHeading(46, "sv")).toBe("Vecka 46");
    expect(formatIssueWeekHeading(44, "en")).toBe("Week 44");
  });

  it("groups Nya into Kommande / Nyligen (by week) / Tidigare and keeps dated Ordervaror in calendar", () => {
    const asOf = new Date("2026-12-15T12:00:00+01:00");
    const calendar = groupNewGuideWines(
      [
        wine(1, "Envinate", "2026-12-18"),
        wine(2, "Pacalet", "2026-12-04", null, 0, "Ordervaror"),
        wine(3, "Montirius", "2026-11-27"),
        wine(4, "Older", "2026-09-25"),
        wine(5, "NoDate", null),
      ],
      asOf,
    );

    expect(calendar.upcoming.map((group) => group.dateKey)).toEqual([
      "2026-12-18",
    ]);
    expect(formatUpcomingReleaseHeading("2026-12-18", "sv")).toBe(
      "Släpps 18 december",
    );
    expect(calendar.recentByWeek[0]?.isoWeek).toBe(49);
    expect(formatReleasedWeekHeading(49, "sv")).toBe("Släppt vecka 49");
    expect(
      calendar.recentByWeek.flatMap((group) =>
        group.wines.map((row) => row.producer_name),
      ),
    ).toEqual(["Pacalet", "Montirius"]);
    expect(calendar.older.map((row) => row.producer_name)).toEqual(["Older"]);
    expect(calendar.undated.map((row) => row.producer_name)).toEqual([
      "NoDate",
    ]);
  });

  it("computes ISO 8601 weeks from Stockholm launch calendar dates", () => {
    expect(isoWeekFromDateKey("2026-11-20")).toEqual({
      isoYear: 2026,
      isoWeek: 47,
    });
    expect(isoWeekFromDateKey("2026-11-13")).toEqual({
      isoYear: 2026,
      isoWeek: 46,
    });
    expect(isoWeekFromDateKey("2026-11-27")).toEqual({
      isoYear: 2026,
      isoWeek: 48,
    });
    // Year boundary: both belong to ISO week 53 of 2026.
    expect(isoWeekFromDateKey("2026-12-31")).toEqual({
      isoYear: 2026,
      isoWeek: 53,
    });
    expect(isoWeekFromDateKey("2027-01-01")).toEqual({
      isoYear: 2026,
      isoWeek: 53,
    });
    // Sunday 22 Nov 2026 is still ISO week 47 (Mon 16–Sun 22).
    expect(isoWeekFromDateKey("2026-11-22")).toEqual({
      isoYear: 2026,
      isoWeek: 47,
    });
    expect(isoWeekFromLaunchDate("2026-11-20T00:00:00.000Z")).toEqual({
      isoYear: 2026,
      isoWeek: 47,
    });
    expect(isoWeekFromLaunchDate(null)).toBeNull();
  });

  it("groups curated new wines by launch ISO week, newest first", () => {
    const rows: ReleaseWine[] = [
      wine(244, "Domaine de Cébène", "2026-11-20T00:00:00.000Z", 70, 0),
      wine(245, "Maria Rigol Ordi", "2026-11-20T00:00:00.000Z", 80, 0),
      wine(242, "Domaine aux Moines", "2026-11-13T00:00:00.000Z", 75, 0),
      wine(243, "Podere San Cristofero", "2026-11-13T00:00:00.000Z", 65, 0),
      wine(999, "No date", null),
    ];

    const issues = groupWinesByLaunchIsoWeek(rows);
    expect(issues.map((issue) => issue.isoWeek)).toEqual([47, 46]);
    expect(issues[0]?.wines.map((row) => row.producer_name)).toEqual([
      "Maria Rigol Ordi",
      "Domaine de Cébène",
    ]);
    expect(issues[1]?.wines.map((row) => row.id)).toEqual([242, 243]);
    expect(issues.every((issue) => issue.isoYear === 2026)).toBe(true);
  });

  it("groups recommendation wines by issue week, newest first", () => {
    const base = {
      product_number: "1",
      verdict: "recommended" as const,
      category: "new" as const,
      editorial_note_sv: "x",
      editorial_note_en: null,
      producer_note_sv: null,
      producer_note_en: null,
      top_100_producer_name: null,
      previous_sort_order: null,
      previous_rank: undefined,
      first_published_at: null,
      last_reviewed_at: null,
      rank_status: "new" as const,
      rank_delta: null,
      name_bold: "Wine",
      name_thin: null,
      producer_name: "Producer",
      category_level_2: null,
      country: null,
      origin_level_1: null,
      vintage: null,
      price: 179,
      volume: null,
      alcohol_percentage: null,
      grapes: null,
      assortment_text: null,
      is_organic: null,
      image_url: null,
      synced_at: "2026-11-13T00:00:00.000Z",
      availability_state: "available" as const,
      store_count: 10,
      wine_score: null,
      score_adjust: 0,
      product_launch_date: null,
      published_at: "2026-11-13T13:36:24.573Z",
    };

    const wines: RecommendationIssueWine[] = [
      {
        ...base,
        id: 1,
        issue_year: 2026,
        issue_week: 44,
        sort_order: 2,
        published_at: "2026-10-30T13:50:57.999Z",
      },
      {
        ...base,
        id: 2,
        issue_year: 2026,
        issue_week: 46,
        sort_order: 1,
        published_at: "2026-11-13T13:36:24.573Z",
      },
      {
        ...base,
        id: 3,
        issue_year: 2026,
        issue_week: 46,
        sort_order: 2,
        published_at: "2026-11-13T13:36:24.573Z",
      },
      {
        ...base,
        id: 4,
        issue_year: 2026,
        issue_week: 37,
        sort_order: 1,
        published_at: "2026-09-12T14:49:07.842Z",
      },
      {
        ...base,
        id: 5,
        issue_year: 2026,
        issue_week: 44,
        sort_order: 1,
        published_at: "2026-10-30T13:50:57.999Z",
      },
    ];

    const issues = groupRecommendationIssuesByWeek(wines);
    expect(issues.map((issue) => issue.issueWeek)).toEqual([46, 44, 37]);
    expect(issues[0]?.wines.map((wine) => wine.id)).toEqual([2, 3]);
    expect(issues[1]?.wines.map((wine) => wine.id)).toEqual([5, 1]);
    expect(issues[2]?.wines.map((wine) => wine.id)).toEqual([4]);
    expect(issues.every((issue) => issue.wines.length > 0)).toBe(true);
  });
});
