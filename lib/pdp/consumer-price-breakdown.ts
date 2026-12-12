/**
 * Consumer PDP “Vad priset innehåller” display math (Ingrid / CFO).
 *
 * Commercial figures are whole kronor in SEK, rounded before any locale or
 * display-currency formatting. That keeps SV and EN identical (the previous
 * bug: formatSek converted fractional SEK → display currency, then ceil’d,
 * so the same wine could show 88 vs 90 depending on shopping-context rate).
 *
 * Margin stays omitted (PR 247). The visible remainder is labelled
 * “Hantering och PACT” / “Handling and PACT” — not Frakt/Shipping.
 */

export type ConsumerBreakdownLineKey =
  | "bottleCost"
  | "alcoholTax"
  | "vat"
  | "handling";

export type ConsumerBreakdownDisplayRow = {
  lineKey: ConsumerBreakdownLineKey;
  /** Whole kronor SEK after display rounding. */
  amountSek: number;
  percent: number;
};

export type ConsumerBreakdownDisplay = {
  rows: ConsumerBreakdownDisplayRow[];
  /** Sum of row amounts — equals displayedPriceSek when handling is shown. */
  sumSek: number;
  displayedPriceSek: number;
  /** True when handling was omitted because remainder would be negative. */
  hidNegativeRemainder: boolean;
};

function roundSek(
  amount: number,
  mode: "ceil" | "round",
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return mode === "round" ? Math.round(amount) : Math.ceil(amount);
}

/**
 * Build consumer breakdown rows that sum (with handling) to the price shown
 * in the view. `displayedPriceSek` must be the bottle price actually on screen
 * (shared-pallet list unit, or direct-delivery +5% when that is what is shown).
 */
export function buildConsumerPriceBreakdownDisplay(input: {
  costSek: number;
  alcoholTaxSek: number;
  vatSek: number;
  displayedPriceSek: number;
  /** Match existing PriceBreakdown PDP default. */
  round?: "ceil" | "round";
  /** Optional logger (defaults to console.warn). */
  warn?: (message: string, meta?: Record<string, unknown>) => void;
}): ConsumerBreakdownDisplay {
  const mode = input.round ?? "ceil";
  const displayedPriceSek = Math.max(
    0,
    Math.round(Number(input.displayedPriceSek) || 0),
  );
  const costSek = roundSek(input.costSek, mode);
  const alcoholTaxSek = roundSek(input.alcoholTaxSek, mode);
  const vatSek = roundSek(input.vatSek, mode);
  const partsSum = costSek + alcoholTaxSek + vatSek;
  const remainder = displayedPriceSek - partsSum;

  const baseRows: Omit<ConsumerBreakdownDisplayRow, "percent">[] = [
    { lineKey: "bottleCost", amountSek: costSek },
    { lineKey: "alcoholTax", amountSek: alcoholTaxSek },
    { lineKey: "vat", amountSek: vatSek },
  ];

  let hidNegativeRemainder = false;
  if (remainder < 0) {
    hidNegativeRemainder = true;
    const warn = input.warn ?? console.warn;
    warn(
      "[pdp] consumer price breakdown remainder negative — hiding handling row",
      {
        displayedPriceSek,
        costSek,
        alcoholTaxSek,
        vatSek,
        remainder,
      },
    );
  } else if (remainder > 0) {
    baseRows.push({ lineKey: "handling", amountSek: remainder });
  }

  const rows = assignPercentsSummingTo100(baseRows, displayedPriceSek);
  const sumSek = rows.reduce((s, r) => s + r.amountSek, 0);

  return {
    rows,
    sumSek,
    displayedPriceSek,
    hidNegativeRemainder,
  };
}

/** Percentages from rounded SEK amounts; last visible row absorbs drift to 100. */
function assignPercentsSummingTo100(
  rows: Omit<ConsumerBreakdownDisplayRow, "percent">[],
  displayedPriceSek: number,
): ConsumerBreakdownDisplayRow[] {
  if (displayedPriceSek <= 0 || rows.length === 0) {
    return rows.map((r) => ({ ...r, percent: 0 }));
  }

  const raw = rows.map((r) =>
    Math.round((r.amountSek / displayedPriceSek) * 100),
  );
  const drift = 100 - raw.reduce((s, p) => s + p, 0);
  if (rows.length > 0) {
    raw[raw.length - 1] = Math.max(0, raw[raw.length - 1] + drift);
  }

  return rows.map((r, i) => ({
    ...r,
    percent: raw[i] ?? 0,
  }));
}
