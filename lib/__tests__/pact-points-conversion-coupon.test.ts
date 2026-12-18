import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  calculatePromoDiscountAmountSek,
  isPromoDiscountReducedByConversionHalfCap,
} from "@/lib/discount-codes";
import {
  PACT_POINTS_CONVERSION_DESCRIPTION,
  isPactPointsConversionCoupon,
} from "@/lib/membership/pact-points-conversion";
import { translate } from "@/lib/i18n/messages";

const getCurrentUser = vi.fn();
const fromMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({ from: (...args: unknown[]) => fromMock(...args) }),
}));

describe("PACT points conversion coupon", () => {
  beforeEach(() => {
    getCurrentUser.mockReset();
    fromMock.mockReset();
  });

  it("caps conversion promo at min(value, 50% of wine)", () => {
    const items = [
      { wine_id: "w1", quantity: 6, unit_price: 107 },
    ];
    // wine = 642 → 50% = 321
    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 400,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: PACT_POINTS_CONVERSION_DESCRIPTION,
      }),
    ).toBe(321);

    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 200,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: PACT_POINTS_CONVERSION_DESCRIPTION,
      }),
    ).toBe(200);

    // Non-conversion: no 50% wine cap; still capped at wine (not wine+shipping)
    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 400,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: "other",
      }),
    ).toBe(400);

    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 700,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: "other",
      }),
    ).toBe(642);

    expect(
      isPromoDiscountReducedByConversionHalfCap({
        type: "sek",
        value: 400,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: PACT_POINTS_CONVERSION_DESCRIPTION,
      }),
    ).toBe(true);

    expect(
      isPromoDiscountReducedByConversionHalfCap({
        type: "sek",
        value: 200,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: PACT_POINTS_CONVERSION_DESCRIPTION,
      }),
    ).toBe(false);

    expect(
      isPromoDiscountReducedByConversionHalfCap({
        type: "sek",
        value: 400,
        applies_to: "order",
        cart_value_sek: 741,
        items,
        description: "other",
      }),
    ).toBe(false);
  });

  it("uses wine-value (not shipping) half-cap copy, matching points redemption base", () => {
    // Evidence: calculateBoostAwareMaxRedemption caps at 50% of
    // boostedLineTotal + nonBoostedLineTotal (wine lines only).
    const redemption = readFileSync(
      resolve(process.cwd(), "lib/membership/pact-points-redemption-math.ts"),
      "utf8",
    );
    expect(redemption).toMatch(
      /50% of \(boostedLineTotal \+ nonBoostedLineTotal\) SEK cap/,
    );
    expect(redemption).toMatch(
      /const orderTotal = boosted \+ nonBoosted;/,
    );
    expect(redemption).not.toMatch(/shipping/i);

    const svBody = translate("sv", "profile.pactPointsReplacedByCoupon");
    const enBody = translate("en", "profile.pactPointsReplacedByCoupon");
    expect(svBody).toContain("halva vinvärdet");
    expect(svBody).not.toMatch(/\{belopp\}|\{date\}/);
    expect(enBody).toContain("half the value of the wine");
    expect(enBody).not.toMatch(/\{belopp\}|\{date\}/);
    expect(translate("sv", "profile.couponValidUntil", { date: "10 november 2027" })).toBe(
      "Gäller till och med 10 november 2027",
    );
    expect(translate("en", "profile.couponValidUntil", { date: "November 10, 2027" })).toBe(
      "Valid through November 10, 2027",
    );
    expect(translate("sv", "checkout.couponHalfOrderCapNotice")).toBe(
      "Kupongen kan användas för högst halva vinvärdet.",
    );
    expect(translate("en", "checkout.couponHalfOrderCapNotice")).toBe(
      "The coupon can cover up to half the value of the wine.",
    );
  });

  it("GET /api/user/coupons requires auth", async () => {
    getCurrentUser.mockResolvedValue(null);
    const { GET } = await import("@/app/api/user/coupons/route");
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Unauthorized");
  });

  it("GET /api/user/coupons returns [] when promo table is missing", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "u@example.com" });
    fromMock.mockImplementation((table: string) => {
      if (table === "promo_discount_codes") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                gt: () => ({
                  order: () =>
                    Promise.resolve({
                      data: null,
                      error: {
                        code: "42P01",
                        message: 'relation "promo_discount_codes" does not exist',
                      },
                    }),
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });
    const { GET } = await import("@/app/api/user/coupons/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.coupons).toEqual([]);
  });

  it("GET /api/user/coupons returns only own active unused rows", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "u@example.com" });

    function thenable<T>(value: T) {
      return {
        then: (resolve: (v: T) => unknown) => Promise.resolve(value).then(resolve),
        eq: () => thenable(value),
        gt: () => thenable(value),
        order: () => thenable(value),
      };
    }

    fromMock.mockImplementation((table: string) => {
      if (table === "promo_discount_codes") {
        return {
          select: () =>
            thenable({
              data: [
                {
                  id: "c1",
                  code: "pact150",
                  type: "sek",
                  value: 150,
                  description: PACT_POINTS_CONVERSION_DESCRIPTION,
                  valid_until: "2027-01-01T00:00:00.000Z",
                  max_uses: 1,
                  max_uses_per_user: 1,
                },
              ],
              error: null,
            }),
        };
      }
      if (table === "promo_discount_code_uses") {
        return {
          select: () => thenable({ count: 0, error: null }),
        };
      }
      return {};
    });

    const { GET } = await import("@/app/api/user/coupons/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.coupons).toHaveLength(1);
    expect(body.coupons[0].code).toBe("PACT150");
    expect(body.coupons[0].type).toBe("sek");
    expect(body.coupons[0].value).toBe(150);
    expect(body.coupons[0].value_sek).toBe(150);
    expect(isPactPointsConversionCoupon(body.coupons[0].description)).toBe(
      true,
    );
  });

  it("wires profile card + checkout one-click offer + conversion copy keys", () => {
    const profilePage = readFileSync(
      resolve(process.cwd(), "app/profile/page.tsx"),
      "utf8",
    );
    const card = readFileSync(
      resolve(process.cwd(), "components/profile/pact-conversion-coupon-card.tsx"),
      "utf8",
    );
    const checkout = readFileSync(
      resolve(process.cwd(), "app/checkout/checkout-client.tsx"),
      "utf8",
    );
    const validate = readFileSync(
      resolve(process.cwd(), "lib/promo-discount-validate.ts"),
      "utf8",
    );
    const sv = readFileSync(resolve(process.cwd(), "messages/sv.json"), "utf8");
    const en = readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8");

    expect(profilePage).toMatch(/ProfilePactConversionCouponCard/);
    expect(profilePage).toMatch(
      /pactPointsEarningEnabled \? \([\s\S]*LevelBadge/,
    );
    expect(card).toMatch(/pactPointsReplacedByCoupon/);
    expect(card).toMatch(/couponValidUntil/);
    expect(card).not.toMatch(/couponAmount/);
    expect(card).toMatch(/\/api\/user\/coupons/);
    expect(checkout).toMatch(/checkout-account-coupons/);
    expect(checkout).toMatch(/applyDiscountCode\(c\.code\)/);
    expect(checkout).toMatch(/couponHalfOrderCapNotice/);
    expect(checkout).toMatch(/isPromoDiscountReducedByConversionHalfCap/);
    expect(checkout).not.toMatch(/boostWorth2x/);
    expect(validate).toMatch(/description/);
    expect(sv).toMatch(
      /Dina PACT-poäng har ersatts av den här kupongen \(1 kr per poäng\)/,
    );
    expect(en).toMatch(
      /Your PACT points have been replaced by this coupon \(1 kr per point\)/,
    );
    expect(sv).toMatch(/halva vinvärdet/);
    expect(en).toMatch(/half the value of the wine/);
    expect(en).toMatch(/"voucher": "Coupon \(\{count\}\)"/);
    expect(checkout).toMatch(/haveDiscountCode/);
    expect(sv).toMatch(/Har du en rabattkod\?/);
    expect(en).toMatch(/Have a discount code\?/);
    const referral = readFileSync(
      resolve(process.cwd(), "components/profile/referral-invite-card.tsx"),
      "utf8",
    );
    expect(referral).toMatch(/SHOW_REFERRAL_REWARD_HEADLINE = false/);
    const cartModal = readFileSync(
      resolve(process.cwd(), "components/cart/modal.tsx"),
      "utf8",
    );
    expect(cartModal).not.toMatch(/pactPointsBoost/);
    const activity = readFileSync(
      resolve(process.cwd(), "app/profile/activity/page.tsx"),
      "utf8",
    );
    expect(activity).toMatch(/pointsUnit/);
    expect(activity).toMatch(/migration_from_voucher[\s\S]*Ticket|Ticket[\s\S]*migration_from_voucher/);
    expect(activity).toMatch(/converted_to_coupon/);
    expect(activity).toMatch(/eventConvertedToCoupon/);
    expect(activity).toMatch(
      /converted_to_coupon[\s\S]*Ticket|Ticket[\s\S]*converted_to_coupon/,
    );
    expect(activity).not.toMatch(/ pts`/);
    expect(activity).toMatch(/bg-gray-50/);
    expect(activity).not.toMatch(/bg-blue-50|text-purple-600/);
    expect(translate("en", "profile.pointsUnit", { count: 1 })).toBe("point");
    expect(translate("en", "profile.pointsUnit", { count: 500 })).toBe("points");
    expect(translate("sv", "profile.eventConvertedToCoupon")).toBe(
      "Poäng omvandlade till kupong",
    );
    expect(translate("en", "profile.eventConvertedToCoupon")).toBe(
      "Points converted to coupon",
    );
    expect(sv).toMatch(/"eventConvertedToCoupon": "Poäng omvandlade till kupong"/);
    expect(en).toMatch(/"eventConvertedToCoupon": "Points converted to coupon"/);
  });
});
