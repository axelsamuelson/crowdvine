/**
 * Sum cart lines at direct_box bottle prices (catalog × markup, whole kronor).
 *
 * Canonical cart→money path for quote / PaymentIntent / confirm persistence /
 * checkout UI / event values so Delsumma, charged amount, total_sek and
 * unit_gross_revenue stay aligned. Shared pallet never calls this.
 *
 * Rounding is always per bottle (Axel): round(catalogUnit × 1.05) × qty —
 * never round the line/sum first. Ready boxes (bundles) are normal wine lines
 * after batch-add; they get the same markup.
 */

import {
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";

export type DirectBoxCartLineLike = {
  quantity?: number | null;
  cost?: { totalAmount?: { amount?: string | number | null } | null } | null;
  merchandise?: {
    id?: string | null;
    product?: { producerBoostActive?: boolean | null } | null;
  } | null;
};

export type DirectBoxCartLineMoney = {
  merchandiseId: string;
  quantity: number;
  /** Catalog/pallet unit before markup (SEK major). */
  catalogUnitSek: number;
  /** Catalog line total = catalogUnit × qty. */
  catalogLineTotalSek: number;
  /** Marked-up unit, whole kronor. */
  unitSek: number;
  /** Marked-up line total = unitSek × qty. */
  lineTotalSek: number;
  producerBoostActive: boolean;
};

export type DirectBoxCartMoney = {
  subtotalSek: number;
  boostedLineTotalSek: number;
  nonBoostedLineTotalSek: number;
  markupPercent: number;
  lines: DirectBoxCartLineMoney[];
};

/**
 * Catalog unit SEK from a cart line: line total ÷ quantity.
 * Same derivation as PaymentIntent / confirm so UI cannot drift.
 */
export function catalogUnitSekFromCartLine(
  line: DirectBoxCartLineLike,
): { quantity: number; catalogUnitSek: number; catalogLineTotalSek: number } {
  const quantity = Math.max(0, Math.floor(Number(line.quantity) || 0));
  const catalogLineTotalSek =
    parseFloat(String(line.cost?.totalAmount?.amount ?? "")) || 0;
  const catalogUnitSek = quantity > 0 ? catalogLineTotalSek / quantity : 0;
  return { quantity, catalogUnitSek, catalogLineTotalSek };
}

/**
 * Canonical direct_box cart money: per-bottle markup, then × qty, then sum.
 */
export function sumDirectBoxCartMoney(
  lines: readonly DirectBoxCartLineLike[] | null | undefined,
  markupPercent: number = getDirectBoxPriceMarkupPercent(),
): DirectBoxCartMoney {
  let subtotalSek = 0;
  let boostedLineTotalSek = 0;
  let nonBoostedLineTotalSek = 0;
  const pct = markupPercent;
  const outLines: DirectBoxCartLineMoney[] = [];

  for (const line of lines ?? []) {
    const { quantity, catalogUnitSek, catalogLineTotalSek } =
      catalogUnitSekFromCartLine(line);
    const unitSek = directBoxUnitPriceSek(catalogUnitSek, pct);
    const lineTotalSek = unitSek * quantity;
    const producerBoostActive =
      line.merchandise?.product?.producerBoostActive === true;
    subtotalSek += lineTotalSek;
    if (producerBoostActive) {
      boostedLineTotalSek += lineTotalSek;
    } else {
      nonBoostedLineTotalSek += lineTotalSek;
    }
    outLines.push({
      merchandiseId: String(line.merchandise?.id ?? ""),
      quantity,
      catalogUnitSek,
      catalogLineTotalSek,
      unitSek,
      lineTotalSek,
      producerBoostActive,
    });
  }

  return {
    subtotalSek,
    boostedLineTotalSek,
    nonBoostedLineTotalSek,
    markupPercent: pct,
    lines: outLines,
  };
}

/**
 * Economics source rows at direct_box (marked-up) line totals.
 * Drop-in for buildReservationItemEconomicsRows `lines` input.
 */
export function directBoxEconomicsSourcesFromCart(
  lines: readonly DirectBoxCartLineLike[] | null | undefined,
  markupPercent: number = getDirectBoxPriceMarkupPercent(),
): Array<{
  merchandiseId: string;
  quantity: number;
  lineTotalSek: number;
}> {
  return sumDirectBoxCartMoney(lines, markupPercent).lines.map((line) => ({
    merchandiseId: line.merchandiseId,
    quantity: line.quantity,
    lineTotalSek: line.lineTotalSek,
  }));
}
