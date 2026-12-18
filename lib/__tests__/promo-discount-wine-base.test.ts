import { beforeEach, describe, expect, it, vi } from "vitest";
import { calculatePromoDiscountAmountSek } from "@/lib/discount-codes";

const getCurrentUser = vi.fn();
const fromMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({ from: (...args: unknown[]) => fromMock(...args) }),
}));

describe("promo percent / fixed on wine value (excludes shipping)", () => {
  const wineItems = [{ wine_id: "w1", quantity: 6, unit_price: 100 }];
  // wine = 600; shipping-inflated cart (legacy client) = 699
  const cartWithShipping = 699;

  it("percent/order uses wine lines, not cart_value_sek with shipping", () => {
    // Live bug: floor(699 * 20 / 100) = 139. Correct: floor(600 * 20 / 100) = 120.
    expect(
      calculatePromoDiscountAmountSek({
        type: "percent",
        value: 20,
        applies_to: "order",
        cart_value_sek: cartWithShipping,
        items: wineItems,
      }),
    ).toBe(120);

    expect(
      calculatePromoDiscountAmountSek({
        type: "percent",
        value: 20,
        applies_to: "order",
        cart_value_sek: 600,
        items: wineItems,
      }),
    ).toBe(120);
  });

  it("fixed/order cannot exceed wine value even if cart includes shipping", () => {
    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 650,
        applies_to: "order",
        cart_value_sek: cartWithShipping,
        items: wineItems,
      }),
    ).toBe(600);

    expect(
      calculatePromoDiscountAmountSek({
        type: "sek",
        value: 150,
        applies_to: "order",
        cart_value_sek: cartWithShipping,
        items: wineItems,
      }),
    ).toBe(150);
  });

  it("percent/item stays on line totals (no shipping in items)", () => {
    expect(
      calculatePromoDiscountAmountSek({
        type: "percent",
        value: 10,
        applies_to: "item",
        cart_value_sek: cartWithShipping,
        items: [
          { wine_id: "w1", quantity: 3, unit_price: 100 },
          { wine_id: "w2", quantity: 3, unit_price: 100 },
        ],
      }),
    ).toBe(60);
  });
});

describe("GET /api/user/coupons type + value shape", () => {
  beforeEach(() => {
    getCurrentUser.mockReset();
    fromMock.mockReset();
  });

  function thenable<T>(value: T) {
    return {
      then: (resolve: (v: T) => unknown) => Promise.resolve(value).then(resolve),
      eq: () => thenable(value),
      gt: () => thenable(value),
      order: () => thenable(value),
    };
  }

  it("returns type+value for percent without value_sek (RISBERG20 → 20 %)", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "u@example.com" });
    fromMock.mockImplementation((table: string) => {
      if (table === "promo_discount_codes") {
        return {
          select: () =>
            thenable({
              data: [
                {
                  id: "p1",
                  code: "risberg20",
                  type: "percent",
                  value: 20,
                  description: null,
                  valid_until: "2027-01-01T00:00:00.000Z",
                  max_uses: null,
                  max_uses_per_user: null,
                },
                {
                  id: "p2",
                  code: "fixed100",
                  type: "sek",
                  value: 100,
                  description: null,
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
    expect(body.coupons).toHaveLength(2);

    const percent = body.coupons.find(
      (c: { code: string }) => c.code === "RISBERG20",
    );
    expect(percent).toMatchObject({
      type: "percent",
      value: 20,
      code: "RISBERG20",
    });
    expect(percent).not.toHaveProperty("value_sek");

    const fixed = body.coupons.find(
      (c: { code: string }) => c.code === "FIXED100",
    );
    expect(fixed).toMatchObject({
      type: "sek",
      value: 100,
      value_sek: 100,
      code: "FIXED100",
    });
  });
});
