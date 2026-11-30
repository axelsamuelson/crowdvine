/**
 * Column-major A–Ö layout matching prototyp-src/desktop.js `layout()`.
 * Items flow top→bottom then to the next column in a 4×R grid of 48px rows.
 * Letter headers that would land on the last row of a column get a spacer;
 * data rows that continue into a new column get a grey continuation letter.
 */

export type MenuBLayoutSource =
  | { kind: "letter"; letter: string; id: string }
  | { kind: "row"; letter: string; key: string };

export type MenuBLayoutCell =
  | { kind: "letter"; letter: string; id: string }
  | { kind: "continue"; letter: string }
  | { kind: "spacer" }
  | { kind: "fill" }
  | { kind: "row"; letter: string; key: string };

export function buildColumnMajorCells(
  sources: readonly MenuBLayoutSource[],
): { cells: MenuBLayoutCell[]; rows: number } {
  if (sources.length === 0) return { cells: [], rows: 0 };

  let R = Math.max(2, Math.ceil(sources.length / 4));
  let insertions: { index: number; type: "sp" | "ct" }[] = [];
  let placed = 0;

  for (;;) {
    insertions = [];
    placed = 0;
    for (let i = 0; i < sources.length; i++) {
      const isLetter = sources[i].kind === "letter";
      if (isLetter && placed % R === R - 1) {
        insertions.push({ index: i, type: "sp" });
        placed++;
      } else if (!isLetter && placed % R === 0 && placed > 0) {
        insertions.push({ index: i, type: "ct" });
        placed++;
      }
      placed++;
    }
    if (placed <= 4 * R) break;
    R++;
  }

  const cells: MenuBLayoutCell[] = [];
  const byIndex = new Map(insertions.map((x) => [x.index, x.type]));

  for (let i = 0; i < sources.length; i++) {
    const ins = byIndex.get(i);
    const src = sources[i];
    if (ins === "sp") {
      cells.push({ kind: "spacer" });
    } else if (ins === "ct" && src.kind === "row") {
      cells.push({ kind: "continue", letter: src.letter });
    }
    if (src.kind === "letter") {
      cells.push({ kind: "letter", letter: src.letter, id: src.id });
    } else {
      cells.push({ kind: "row", letter: src.letter, key: src.key });
    }
  }

  while (cells.length < 4 * R) {
    cells.push({ kind: "fill" });
  }

  return { cells, rows: R };
}

/** Group filtered rows by letter for mobile sticky section headers. */
export function groupByLetter<T extends { letter: string }>(
  items: readonly T[],
): { letter: string; items: T[] }[] {
  const groups: { letter: string; items: T[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.letter === item.letter) {
      last.items.push(item);
    } else {
      groups.push({ letter: item.letter, items: [item] });
    }
  }
  return groups;
}
