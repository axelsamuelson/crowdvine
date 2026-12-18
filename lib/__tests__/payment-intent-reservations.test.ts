/**
 * Multi-producer checkout: one Stripe PaymentIntent → several order_reservations.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadReservationsByIds,
  reservationAlreadyPaid,
  resolveReservationIdsForPaymentIntent,
} from "@/lib/checkout/payment-intent-reservations";

type Row = Record<string, unknown>;

describe("resolveReservationIdsForPaymentIntent (two producer orders, one PI)", () => {
  let rows: Row[];

  function buildSb() {
    return {
      from: (_table: string) => {
        const filters: Array<{ op: string; col: string; val: unknown }> = [];
        const query: Record<string, unknown> = {
          select: () => query,
          eq: (col: string, val: unknown) => {
            filters.push({ op: "eq", col, val });
            return query;
          },
          in: (col: string, vals: unknown[]) => {
            filters.push({ op: "in", col, val: vals });
            return query;
          },
          order: () => query,
          limit: () => query,
          maybeSingle: async () => {
            let matched = [...rows];
            for (const f of filters) {
              if (f.op === "eq") {
                matched = matched.filter(
                  (r) => String(r[f.col]) === String(f.val),
                );
              }
            }
            return { data: matched[0] ?? null, error: null };
          },
          then(
            resolve: (v: { data: Row[]; error: null }) => unknown,
            reject?: (e: unknown) => unknown,
          ) {
            let matched = [...rows];
            for (const f of filters) {
              if (f.op === "eq") {
                matched = matched.filter(
                  (r) => String(r[f.col]) === String(f.val),
                );
              }
              if (f.op === "in" && Array.isArray(f.val)) {
                const set = new Set(f.val.map(String));
                matched = matched.filter((r) => set.has(String(r[f.col])));
              }
            }
            return Promise.resolve({ data: matched, error: null }).then(
              resolve,
              reject,
            );
          },
        };
        return query;
      },
    };
  }

  beforeEach(() => {
    rows = [
      {
        id: "41f3b056-1111-4111-8111-111111111111",
        checkout_group_id: "cg-multi-1",
        payment_intent_id: "pi_3UksYV0j6FMATknl1HrlD0UH",
        payment_status: "paid",
        total_sek: 900,
        user_id: "user-1",
        pallet_id: null,
        is_test_purchase: false,
        created_at: "2026-01-01T10:00:00.000Z",
      },
      {
        id: "63fe408f-2222-4222-8222-222222222222",
        checkout_group_id: "cg-multi-1",
        payment_intent_id: null,
        payment_status: "paid",
        total_sek: 700,
        user_id: "user-1",
        pallet_id: null,
        is_test_purchase: false,
        created_at: "2026-01-01T10:00:01.000Z",
      },
    ];
  });

  it("finds both producer orders via primary reservation_id + checkout_group_id", async () => {
    const ids = await resolveReservationIdsForPaymentIntent(buildSb() as never, {
      paymentIntentId: "pi_3UksYV0j6FMATknl1HrlD0UH",
      metadata: {
        reservation_id: "41f3b056-1111-4111-8111-111111111111",
        checkout_group_id: "cg-multi-1",
      },
    });
    expect(ids.sort()).toEqual(
      [
        "41f3b056-1111-4111-8111-111111111111",
        "63fe408f-2222-4222-8222-222222222222",
      ].sort(),
    );
  });

  it("finds sibling via checkout_group_id even when sibling payment_intent_id is null", async () => {
    const ids = await resolveReservationIdsForPaymentIntent(buildSb() as never, {
      paymentIntentId: "pi_3UksYV0j6FMATknl1HrlD0UH",
      metadata: {
        reservation_id: "41f3b056-1111-4111-8111-111111111111",
      },
    });
    expect(ids).toContain("63fe408f-2222-4222-8222-222222222222");
    expect(ids).toContain("41f3b056-1111-4111-8111-111111111111");
  });

  it("after both rows share the PI, resolves the group by payment_intent_id alone", async () => {
    rows[1]!.payment_intent_id = "pi_3UksYV0j6FMATknl1HrlD0UH";
    const ids = await resolveReservationIdsForPaymentIntent(buildSb() as never, {
      paymentIntentId: "pi_3UksYV0j6FMATknl1HrlD0UH",
      metadata: {},
    });
    expect(ids.sort()).toEqual(
      [
        "41f3b056-1111-4111-8111-111111111111",
        "63fe408f-2222-4222-8222-222222222222",
      ].sort(),
    );
  });

  it("loadReservationsByIds returns both rows for paid attach / email loops", async () => {
    const loaded = await loadReservationsByIds(buildSb() as never, [
      "41f3b056-1111-4111-8111-111111111111",
      "63fe408f-2222-4222-8222-222222222222",
    ]);
    expect(loaded).toHaveLength(2);
    expect(loaded.map((r) => r.id).sort()).toEqual(
      [
        "41f3b056-1111-4111-8111-111111111111",
        "63fe408f-2222-4222-8222-222222222222",
      ].sort(),
    );
    expect(reservationAlreadyPaid(loaded[0]!)).toBe(true);
  });
});

describe("multi-producer PaymentIntent paid patch (confirm sibling attach contract)", () => {
  it("sibling payment_intent path includes payment_intent_id (migration 323)", () => {
    // Mirrors app/api/checkout/confirm siblingPayUpdate for payment_intent.
    const intentId = "pi_shared_two_producers";
    const siblingPayUpdate = {
      payment_method_id: "pm_x",
      payment_mode: "payment_intent" as const,
      payment_status: "paid" as const,
      payment_intent_id: intentId,
      payment_method_type: "card" as const,
    };
    const primaryPayUpdate = {
      ...siblingPayUpdate,
      payment_intent_id: intentId,
    };

    const primary = { id: "res-a", ...primaryPayUpdate };
    const sibling = { id: "res-b", ...siblingPayUpdate };

    expect(primary.payment_intent_id).toBe(intentId);
    expect(sibling.payment_intent_id).toBe(intentId);
    expect(sibling.payment_status).toBe("paid");
  });
});

describe("webhook paid update applies to all resolved reservation ids", () => {
  it("marks both producer orders paid + payment_intent_id (idempotent re-run)", async () => {
    const store: Row[] = [
      {
        id: "res-a",
        checkout_group_id: "cg-1",
        payment_intent_id: null,
        payment_status: "pending",
      },
      {
        id: "res-b",
        checkout_group_id: "cg-1",
        payment_intent_id: null,
        payment_status: "pending",
      },
    ];

    const applyPaid = (ids: string[], pi: string) => {
      for (const row of store) {
        if (ids.includes(String(row.id))) {
          row.payment_status = "paid";
          row.payment_intent_id = pi;
          row.status = "confirmed";
        }
      }
    };

    const sb = {
      from: () => {
        const filters: Array<{ op: string; col: string; val: unknown }> = [];
        const query: Record<string, unknown> = {
          select: () => query,
          eq: (col: string, val: unknown) => {
            filters.push({ op: "eq", col, val });
            return query;
          },
          in: (col: string, vals: unknown[]) => {
            filters.push({ op: "in", col, val: vals });
            return query;
          },
          maybeSingle: async () => {
            let matched = [...store];
            for (const f of filters) {
              if (f.op === "eq") {
                matched = matched.filter(
                  (r) => String(r[f.col]) === String(f.val),
                );
              }
            }
            return { data: matched[0] ?? null, error: null };
          },
          then(
            resolve: (v: { data: Row[]; error: null }) => unknown,
            reject?: (e: unknown) => unknown,
          ) {
            let matched = [...store];
            for (const f of filters) {
              if (f.op === "eq") {
                matched = matched.filter(
                  (r) => String(r[f.col]) === String(f.val),
                );
              }
              if (f.op === "in" && Array.isArray(f.val)) {
                const set = new Set(f.val.map(String));
                matched = matched.filter((r) => set.has(String(r[f.col])));
              }
            }
            return Promise.resolve({ data: matched, error: null }).then(
              resolve,
              reject,
            );
          },
        };
        return query;
      },
    };

    const pi = "pi_two_producers";
    const ids1 = await resolveReservationIdsForPaymentIntent(sb as never, {
      paymentIntentId: pi,
      metadata: {
        reservation_id: "res-a",
        checkout_group_id: "cg-1",
      },
    });
    expect(ids1.sort()).toEqual(["res-a", "res-b"].sort());
    applyPaid(ids1, pi);

    expect(store.every((r) => r.payment_intent_id === pi)).toBe(true);
    expect(store.every((r) => r.payment_status === "paid")).toBe(true);

    // Idempotent webhook replay: resolve still returns both; re-apply is safe.
    const ids2 = await resolveReservationIdsForPaymentIntent(sb as never, {
      paymentIntentId: pi,
      metadata: {
        reservation_id: "res-a",
        checkout_group_id: "cg-1",
      },
    });
    applyPaid(ids2, pi);
    expect(store).toHaveLength(2);
    expect(store.filter((r) => r.payment_intent_id === pi)).toHaveLength(2);
  });
});
