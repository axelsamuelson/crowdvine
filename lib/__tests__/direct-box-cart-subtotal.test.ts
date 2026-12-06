import { describe, expect, it } from "vitest";
import {
  catalogUnitSekFromCartLine,
  directBoxEconomicsSourcesFromCart,
  sumDirectBoxCartMoney,
} from "@/lib/commerce/direct-box-cart-subtotal";
import {
  directBoxLineTotalSek,
  directBoxShippingSek,
  directBoxUnitPriceSek,
} from "@/lib/commerce/direct-box-pricing";
import { computeExpectedAmountOre } from "@/lib/checkout/expected-amount";
import { confirmationDisplayTotalSek } from "@/lib/reservations/confirmation-display-total";

/**
 * Shared invariant: UI subtotal == PI wine subtotal == total_sek (wine) for
 * the same cart; customer total = wine + shipping (149 × boxes).
 */
function assertDirectBoxMoneyAligned(input: {
  catalogLines: Array<{
    quantity: number;
    catalogUnitSek: number;
    merchandiseId?: string;
  }>;
  shippingSek: number;
}) {
  const cartLines = input.catalogLines.map((l, i) => ({
    quantity: l.quantity,
    cost: {
      totalAmount: {
        amount: String(l.catalogUnitSek * l.quantity),
      },
    },
    merchandise: {
      id: l.merchandiseId ?? `w${i}`,
      product: { producerBoostActive: false },
    },
  }));

  const money = sumDirectBoxCartMoney(cartLines, 5);
  const wineSek = money.subtotalSek;
  const shippingCents = Math.round(input.shippingSek * 100);
  const customerTotal = confirmationDisplayTotalSek({
    totalSek: wineSek,
    shippingRevenueGrossCents: shippingCents,
  });
  const expectedOre = Math.round((wineSek + input.shippingSek) * 100);

  // Per-bottle helpers must match cart money.
  let manual = 0;
  for (const l of input.catalogLines) {
    manual += directBoxLineTotalSek(l.catalogUnitSek, l.quantity, 5);
  }
  expect(money.subtotalSek).toBe(manual);

  // Economics unit_gross path uses same marked-up line totals.
  const econ = directBoxEconomicsSourcesFromCart(cartLines, 5);
  expect(
    econ.reduce((s, row) => s + row.lineTotalSek, 0),
  ).toBe(wineSek);

  return { wineSek, customerTotal, expectedOre, money, econ };
}

describe("sumDirectBoxCartMoney", () => {
  it("marks up catalog line totals to whole kronor (Camille 496→521)", () => {
    const money = sumDirectBoxCartMoney(
      [
        {
          quantity: 6,
          cost: { totalAmount: { amount: "2976" } },
          merchandise: { product: { producerBoostActive: false } },
        },
      ],
      5,
    );
    // 2976/6 = 496 → round(496*1.05)=521 → 521*6=3126
    expect(money.subtotalSek).toBe(3126);
    expect(money.nonBoostedLineTotalSek).toBe(3126);
    expect(money.boostedLineTotalSek).toBe(0);
    expect(money.lines).toHaveLength(1);
    expect(money.lines[0]!.unitSek).toBe(521);
    expect(money.lines[0]!.lineTotalSek).toBe(3126);
  });

  it("ready box of 6: catalog 1337 → wine 1402 + ship 149 = 1551 (per-bottle)", () => {
    // Uniform 1337/6 would round to 1404 — real boxes are mixed SKUs.
    // Fixture: 5×226 + 1×207 = 1337 catalog → 5×237 + 1×217 = 1402 marked.
    expect(5 * 226 + 207).toBe(1337);
    expect(5 * directBoxUnitPriceSek(226, 5) + directBoxUnitPriceSek(207, 5)).toBe(
      1402,
    );

    const aligned = assertDirectBoxMoneyAligned({
      catalogLines: [
        { quantity: 5, catalogUnitSek: 226, merchandiseId: "a" },
        { quantity: 1, catalogUnitSek: 207, merchandiseId: "b" },
      ],
      shippingSek: 149,
    });
    expect(aligned.wineSek).toBe(1402);
    expect(aligned.customerTotal).toBe(1551);
    expect(aligned.expectedOre).toBe(155100);
  });

  it("mixed bottles: per-bottle rounding ≠ round(sum × 1.05)", () => {
    // 99 → 103.95 → 104; 150 → 157.5 → 158
    // per-bottle: 104*3 + 158*3 = 786
    // round(sum*1.05): round(747*1.05) = round(784.35) = 784  ← different
    const a = directBoxUnitPriceSek(99, 5);
    const b = directBoxUnitPriceSek(150, 5);
    expect(a).toBe(104);
    expect(b).toBe(158);
    const perBottleSum = a * 3 + b * 3;
    expect(perBottleSum).toBe(786);
    expect(Math.round((99 * 3 + 150 * 3) * 1.05)).toBe(784);
    expect(perBottleSum).not.toBe(Math.round((99 * 3 + 150 * 3) * 1.05));

    const aligned = assertDirectBoxMoneyAligned({
      catalogLines: [
        { quantity: 3, catalogUnitSek: 99, merchandiseId: "a" },
        { quantity: 3, catalogUnitSek: 150, merchandiseId: "b" },
      ],
      shippingSek: 149,
    });
    expect(aligned.wineSek).toBe(786);
    expect(aligned.customerTotal).toBe(786 + 149);
  });

  it("12 bottles = 2 × 149 kr shipping", () => {
    expect(directBoxShippingSek({ bottleCount: 12 }).shippingSek).toBe(298);
    const aligned = assertDirectBoxMoneyAligned({
      catalogLines: [{ quantity: 12, catalogUnitSek: 100 }],
      shippingSek: 298,
    });
    // 100 → 105; ×12 = 1260
    expect(aligned.wineSek).toBe(1260);
    expect(aligned.customerTotal).toBe(1260 + 298);
  });

  it("catalogUnitSekFromCartLine matches line÷qty", () => {
    expect(
      catalogUnitSekFromCartLine({
        quantity: 6,
        cost: { totalAmount: { amount: "1200" } },
      }),
    ).toEqual({
      quantity: 6,
      catalogUnitSek: 200,
      catalogLineTotalSek: 1200,
    });
  });
});

describe("direct_box vs shared_pallet money", () => {
  it("shared pallet stays on catalog (no markup helper applied)", () => {
    const catalog = 1200;
    // Shared path: total_sek = catalog − discounts; never sumDirectBoxCartMoney.
    const sharedWineSek = catalog;
    const sharedShip = 99;
    expect(sharedWineSek).toBe(1200);
    expect(sharedWineSek + sharedShip).toBe(1299);
    // Direct for same catalog would be higher:
    const direct = sumDirectBoxCartMoney(
      [
        {
          quantity: 6,
          cost: { totalAmount: { amount: "1200" } },
          merchandise: { id: "w1", product: { producerBoostActive: false } },
        },
      ],
      5,
    );
    expect(direct.subtotalSek).toBe(1260);
    expect(direct.subtotalSek).not.toBe(sharedWineSek);
  });
});

describe("UI == PI == total_sek alignment helper", () => {
  it("computeExpectedAmountOre with subtotalOverride matches cart money + ship", async () => {
    const lines = [
      {
        quantity: 6,
        cost: { totalAmount: { amount: "1200" } },
        merchandise: {
          id: "w1",
          product: { producerBoostActive: false },
        },
      },
    ];
    const money = sumDirectBoxCartMoney(lines, 5);
    expect(money.subtotalSek).toBe(1260);

    const fakeCart = {
      id: "cart-test",
      lines,
      cost: { totalAmount: { amount: "1200", currencyCode: "SEK" } },
      totalQuantity: 6,
    } as unknown as import("@/lib/shopify/types").Cart;

    const { amountOre, components } = await computeExpectedAmountOre({
      userId: "u1",
      shippingSek: 149,
      voucherSek: 0,
      pactPointsSek: 0,
      promoSek: 0,
      cart: fakeCart,
      subtotalOverrideSek: money.subtotalSek,
    });

    expect(components.subtotal).toBe(1260);
    expect(components.finalMajor).toBe(1409);
    expect(amountOre).toBe(140900);

    // Persist shape: total_sek = wine only; shipping separate.
    const totalSek = money.subtotalSek;
    const display = confirmationDisplayTotalSek({
      totalSek,
      shippingRevenueGrossCents: 14900,
    });
    expect(display).toBe(1409);
    expect(Math.round(display * 100)).toBe(amountOre);
  });
});
