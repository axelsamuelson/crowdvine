import {
  isPactPointsConversionCoupon,
  wineAmountSekFromItems,
} from "@/lib/membership/pact-points-conversion";

export type PromoDiscountType = "percent" | "sek";
export type PromoDiscountAppliesTo = "order" | "item";

export type PromoDiscountCartItem = {
  wine_id: string;
  quantity: number;
  unit_price: number;
};

export type PromoDiscountCodeRow = {
  id: string;
  code: string;
  type: PromoDiscountType;
  value: number;
  applies_to: PromoDiscountAppliesTo;
};

/**
 * Calculate SEK deduction for a promo code.
 *
 * Merchandise base (wine lines from `items`) is used for percent and as the
 * hard cap for fixed SEK — never wine+shipping. Callers may still pass
 * `cart_value_sek` as wine+shipping for `final_total_sek` continuity; this
 * function ignores shipping when computing the discount amount.
 *
 * - percent/order: floor(merchandise * value / 100)
 * - sek/order: min(value, merchandise)
 * - percent/item: sum floor(unit_price * qty * value / 100)
 * - sek/item: min(value, unit_price) * qty per line (cap per unit, not line total)
 *
 * Conversion coupons (`pact_points_conversion_2026-11-10`): also capped at
 * 50% of wine line total (items), same amount used by validate → quote/PI/confirm.
 *
 * Note: payment-intent / quote still accept client `promo_discount_sek`; this
 * helper is shared by validate + confirm re-check. Full server-authoritative
 * discount recomputation on every charge path is a separate follow-up.
 */
export function calculatePromoDiscountAmountSek(params: {
  type: PromoDiscountType;
  value: number;
  applies_to: PromoDiscountAppliesTo;
  cart_value_sek: number;
  items: PromoDiscountCartItem[];
  description?: string | null;
}): number {
  const { type, value, applies_to, cart_value_sek, items } = params;
  const cart = Math.max(0, Number(cart_value_sek) || 0);
  const wineSek = wineAmountSekFromItems(items);
  // Prefer line items (excludes shipping). Fall back to cart_value_sek only when
  // items are empty (legacy callers / empty cart).
  const merchandiseSek = wineSek > 0 ? wineSek : cart;
  const v = Number(value) || 0;
  if (v <= 0 || merchandiseSek <= 0) return 0;

  let amount = 0;
  if (applies_to === "order") {
    if (type === "percent") {
      amount = Math.floor((merchandiseSek * v) / 100);
    } else {
      amount = Math.min(v, merchandiseSek);
    }
  } else {
    // applies_to === "item"
    let sum = 0;
    for (const item of items) {
      const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
      const unit = Math.max(0, Number(item.unit_price) || 0);
      if (qty <= 0 || unit <= 0) continue;
      if (type === "percent") {
        sum += Math.floor((unit * qty * v) / 100);
      } else {
        sum += Math.min(v, unit) * qty;
      }
    }
    amount = Math.min(sum, merchandiseSek);
  }

  if (isPactPointsConversionCoupon(params.description)) {
    const halfWine = Math.floor(merchandiseSek * 0.5);
    amount = Math.min(amount, halfWine);
  }

  // Cap at merchandise; also never exceed caller cart (wine or wine+shipping).
  const cartCap = cart > 0 ? cart : merchandiseSek;
  return Math.min(amount, merchandiseSek, cartCap);
}

/** True when the conversion 50% wine cap lowered the discount vs uncapped promo math. */
export function isPromoDiscountReducedByConversionHalfCap(params: {
  type: PromoDiscountType;
  value: number;
  applies_to: PromoDiscountAppliesTo;
  cart_value_sek: number;
  items: PromoDiscountCartItem[];
  description?: string | null;
}): boolean {
  if (!isPactPointsConversionCoupon(params.description)) return false;
  const uncapped = calculatePromoDiscountAmountSek({
    ...params,
    description: null,
  });
  const capped = calculatePromoDiscountAmountSek(params);
  return capped < uncapped;
}
