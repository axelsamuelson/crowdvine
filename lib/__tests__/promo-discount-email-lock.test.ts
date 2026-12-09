import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROMO_DISCOUNT_ERRORS } from "@/lib/promo-discount-messages";

const fromMock = vi.fn();

function chainable(result: unknown) {
  const api: Record<string, unknown> = {};
  const self = () => api;
  for (const m of [
    "select",
    "eq",
    "in",
    "ilike",
    "maybeSingle",
    "gt",
    "order",
  ]) {
    api[m] = vi.fn(self);
  }
  api.maybeSingle = vi.fn(async () => result);
  // Thenable for count queries (head: true) that await the builder.
  api.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return api;
}

describe("validatePromoDiscountCode email lock", () => {
  beforeEach(() => {
    vi.resetModules();
    fromMock.mockReset();
  });

  function mockPromoRow(row: Record<string, unknown> | null) {
    fromMock.mockImplementation((table: string) => {
      if (table === "promo_discount_codes") {
        return chainable({ data: row, error: null });
      }
      if (table === "exit_discount_codes") {
        return chainable({ data: null, error: null });
      }
      if (table === "promo_discount_code_uses") {
        return chainable({ count: 0, error: null });
      }
      if (table === "profiles") {
        return chainable({ data: [], error: null });
      }
      throw new Error(`unexpected table ${table}`);
    });
    return { from: fromMock } as never;
  }

  function mockPromoWithUses(opts: {
    row: Record<string, unknown>;
    totalUses?: number;
    perUserUses?: number;
    profileIds?: string[];
  }) {
    fromMock.mockImplementation((table: string) => {
      if (table === "promo_discount_codes") {
        return chainable({ data: opts.row, error: null });
      }
      if (table === "exit_discount_codes") {
        return chainable({ data: null, error: null });
      }
      if (table === "profiles") {
        return chainable({
          data: (opts.profileIds ?? []).map((id) => ({ id })),
          error: null,
        });
      }
      if (table === "promo_discount_code_uses") {
        // Distinguish total vs per-user by whether .eq("user_id") / .in was used.
        // Our chainable always returns the same; track via call order instead.
        const api = chainable({ count: 0, error: null });
        let mode: "total" | "per" = "total";
        const origEq = api.eq as ReturnType<typeof vi.fn>;
        const origIn = api.in as ReturnType<typeof vi.fn>;
        api.eq = vi.fn((col: string, _val: unknown) => {
          if (col === "user_id") mode = "per";
          return origEq(col, _val);
        });
        api.in = vi.fn((col: string, _val: unknown) => {
          if (col === "user_id") mode = "per";
          return origIn(col, _val);
        });
        api.then = (resolve: (v: unknown) => unknown) => {
          const count =
            mode === "per" ? (opts.perUserUses ?? 0) : (opts.totalUses ?? 0);
          return Promise.resolve({ count, error: null }).then(resolve);
        };
        return api;
      }
      throw new Error(`unexpected table ${table}`);
    });
    return { from: fromMock } as never;
  }

  const baseRow = {
    id: "promo-email-1",
    code: "EMAIL10",
    type: "percent",
    value: 10,
    applies_to: "order",
    purpose: "normal",
    description: null,
    max_uses: null,
    max_uses_per_user: null,
    user_id: null,
    email: "guest.lock@example.com",
    valid_from: new Date(Date.now() - 60_000).toISOString(),
    valid_until: null,
    active: true,
  };

  const items = [{ wine_id: "w1", quantity: 6, unit_price: 100 }];

  it("accepts matching email (case/whitespace insensitive)", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const result = await validatePromoDiscountCode({
      sb: mockPromoRow(baseRow),
      userId: "guest-user-1",
      userEmail: "  Guest.Lock@Example.COM ",
      code: "email10",
      cart_value_sek: 600,
      items,
      locale: "sv",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.discount_amount_sek).toBe(60);
      expect(result.code).toBe("EMAIL10");
    }
  });

  it("rejects wrong email with SV and EN messages", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const sv = await validatePromoDiscountCode({
      sb: mockPromoRow(baseRow),
      userId: "guest-user-1",
      userEmail: "other@example.com",
      code: "EMAIL10",
      cart_value_sek: 600,
      items,
      locale: "sv",
    });
    expect(sv).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.emailMismatch.sv,
    });

    const en = await validatePromoDiscountCode({
      sb: mockPromoRow(baseRow),
      userId: "guest-user-1",
      userEmail: "other@example.com",
      code: "EMAIL10",
      cart_value_sek: 600,
      items,
      locale: "en",
    });
    expect(en).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.emailMismatch.en,
    });
  });

  it("requires email when code is email-locked and checkout email missing", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const result = await validatePromoDiscountCode({
      sb: mockPromoRow(baseRow),
      userId: "guest-user-1",
      userEmail: null,
      code: "EMAIL10",
      cart_value_sek: 600,
      items,
      locale: "en",
    });
    expect(result).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.emailRequired.en,
    });
  });

  it("keeps account-locked codes unchanged (wrong user rejected)", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const row = {
      ...baseRow,
      email: null,
      user_id: "user-owner",
      code: "ACCT10",
    };
    const result = await validatePromoDiscountCode({
      sb: mockPromoRow(row),
      userId: "other-user",
      userEmail: "anyone@example.com",
      code: "ACCT10",
      cart_value_sek: 600,
      items,
      locale: "sv",
    });
    expect(result).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.accountMismatch.sv,
    });
  });

  it("leaves unlocked codes unchanged", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const row = {
      ...baseRow,
      email: null,
      user_id: null,
      code: "OPEN10",
    };
    const result = await validatePromoDiscountCode({
      sb: mockPromoRow(row),
      userId: "any-user",
      userEmail: null,
      code: "OPEN10",
      cart_value_sek: 600,
      items,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.discount_amount_sek).toBe(60);
    }
  });

  it("enforces max_uses for email-locked codes", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const row = {
      ...baseRow,
      max_uses: 1,
    };
    const result = await validatePromoDiscountCode({
      sb: mockPromoWithUses({ row, totalUses: 1 }),
      userId: "guest-user-1",
      userEmail: "guest.lock@example.com",
      code: "EMAIL10",
      cart_value_sek: 600,
      items,
      locale: "sv",
    });
    expect(result).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.maxUses.sv,
    });
  });

  it("enforces max_uses_per_user by email for email-locked codes", async () => {
    const { validatePromoDiscountCode } = await import(
      "@/lib/promo-discount-validate"
    );
    const row = {
      ...baseRow,
      max_uses_per_user: 1,
    };
    const result = await validatePromoDiscountCode({
      sb: mockPromoWithUses({
        row,
        totalUses: 0,
        perUserUses: 1,
        profileIds: ["guest-user-1"],
      }),
      userId: "guest-user-1",
      userEmail: "guest.lock@example.com",
      code: "EMAIL10",
      cart_value_sek: 600,
      items,
      locale: "en",
    });
    expect(result).toEqual({
      ok: false,
      error: PROMO_DISCOUNT_ERRORS.alreadyUsed.en,
    });
  });
});
