import { describe, expect, it } from "vitest";
import {
  buildColumnMajorCells,
  groupByLetter,
} from "@/lib/nav/menu-b-column-layout";

describe("menu-b column-major layout", () => {
  it("pads to 4×R so the last row border spans full width", () => {
    const sources = [
      { kind: "letter" as const, letter: "A", id: "a" },
      { kind: "row" as const, letter: "A", key: "a1" },
      { kind: "row" as const, letter: "A", key: "a2" },
      { kind: "letter" as const, letter: "B", id: "b" },
      { kind: "row" as const, letter: "B", key: "b1" },
    ];
    const { cells, rows } = buildColumnMajorCells(sources);
    expect(cells.length).toBe(4 * rows);
    expect(cells.some((c) => c.kind === "fill")).toBe(true);
  });

  it("inserts grey continuation letters when a group crosses a column", () => {
    // Enough rows under one letter to force a column break.
    const sources = [
      { kind: "letter" as const, letter: "M", id: "m" },
      ...Array.from({ length: 10 }, (_, i) => ({
        kind: "row" as const,
        letter: "M",
        key: `m${i}`,
      })),
    ];
    const { cells, rows } = buildColumnMajorCells(sources);
    expect(rows).toBeGreaterThanOrEqual(2);
    const cont = cells.filter((c) => c.kind === "continue");
    expect(cont.length).toBeGreaterThan(0);
    expect(cont.every((c) => c.kind === "continue" && c.letter === "M")).toBe(
      true,
    );
  });

  it("groups mobile rows by letter", () => {
    const groups = groupByLetter([
      { letter: "A", id: 1 },
      { letter: "A", id: 2 },
      { letter: "C", id: 3 },
    ]);
    expect(groups).toEqual([
      { letter: "A", items: [{ letter: "A", id: 1 }, { letter: "A", id: 2 }] },
      { letter: "C", items: [{ letter: "C", id: 3 }] },
    ]);
  });
});
