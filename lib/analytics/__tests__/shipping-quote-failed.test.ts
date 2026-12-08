import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const logUserEventServer = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/analytics/log-user-event-server", () => ({
  logUserEventServer: (...args: unknown[]) => logUserEventServer(...args),
}));

import {
  buildShippingQuoteFailedMetadata,
  classifyOutboundShippingQuoteFailure,
  logShippingQuoteFailedServer,
  maybeLogOutboundShippingQuoteFailed,
} from "@/lib/analytics/shipping-quote-failed";

describe("shipping-quote-failed (Instabee outbound)", () => {
  beforeEach(() => {
    logUserEventServer.mockReset();
    logUserEventServer.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("builds metadata with stage, postal_prefix, provider, fallback_used, cart_value", () => {
    expect(
      buildShippingQuoteFailedMetadata({
        reason: "incomplete",
        provider: "INSTABEE",
        fallbackUsed: true,
        postalRaw: "114 58",
        cartValue: 1234.567,
        deliveryType: "shared_pallet",
        checkoutGroupId: "cg-1",
        quoteId: "q-1",
        quoteStatus: "INCOMPLETE",
        errorCode: "RATE_EXPIRED",
      }),
    ).toEqual({
      reason: "incomplete",
      provider: "instabee",
      fallback_used: true,
      postal_prefix: "114",
      cart_value: 1234.57,
      stage: "confirm",
      checkout_group_id: "cg-1",
      quote_id: "q-1",
      quote_status: "INCOMPLETE",
      error_code: "RATE_EXPIRED",
      delivery_type: "shared_pallet",
    });
  });

  it("never stores a full postcode", () => {
    const meta = buildShippingQuoteFailedMetadata({
      reason: "error",
      fallbackUsed: true,
      postalRaw: "11458",
      cartValue: 100,
    });
    expect(meta.postal_prefix).toBe("114");
    expect(JSON.stringify(meta)).not.toContain("11458");
  });

  it("classifies incomplete / empty / error; usable → null", () => {
    expect(
      classifyOutboundShippingQuoteFailure({
        result: {
          economicallyUsable: false,
          effectiveTotalCents: null,
          quoteId: "q1",
          catalogue: { providerCode: "INSTABEE" },
        },
      }),
    ).toBe("incomplete");

    expect(
      classifyOutboundShippingQuoteFailure({
        result: {
          economicallyUsable: false,
          effectiveTotalCents: null,
          quoteId: null,
          catalogue: null,
        },
      }),
    ).toBe("empty");

    expect(
      classifyOutboundShippingQuoteFailure({ threw: true }),
    ).toBe("error");

    expect(
      classifyOutboundShippingQuoteFailure({ emptyResponse: true }),
    ).toBe("empty");

    expect(
      classifyOutboundShippingQuoteFailure({
        result: {
          economicallyUsable: true,
          effectiveTotalCents: 7900,
          quoteId: "q1",
          catalogue: { providerCode: "INSTABEE" },
        },
      }),
    ).toBeNull();
  });

  it("classifies reused mapExistingQuote-shaped row (catalogue null, RATE_EXPIRED) as incomplete", () => {
    // Mirrors lib/outbound-freight-quotes mapExistingQuote: quoteId set, catalogue null.
    const reused = {
      economicallyUsable: false,
      effectiveTotalCents: null,
      quoteId: "existing-quote-uuid",
      catalogue: null,
      breakdown: {
        incompleteReasons: ["Rate expired"],
        incompleteReasonCodes: ["RATE_EXPIRED"],
      },
      status: "INCOMPLETE",
    };
    expect(classifyOutboundShippingQuoteFailure({ result: reused })).toBe(
      "incomplete",
    );
  });

  it("logs reused incomplete quote with quote_id, quote_status, error_code RATE_EXPIRED", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      result: {
        economicallyUsable: false,
        effectiveTotalCents: null,
        quoteId: "existing-quote-uuid",
        catalogue: null,
        breakdown: {
          incompleteReasons: ["Rate expired"],
          incompleteReasonCodes: ["RATE_EXPIRED"],
        },
        status: "INCOMPLETE",
      },
      fallbackUsed: true,
      postalRaw: "11458",
      cartValue: 1499.5,
      deliveryType: "shared_pallet",
      checkoutGroupId: "cg-reused",
      sessionId: "analytics-session-1",
      visitorId: "visitor-1",
      userId: "user-synth",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    expect(logUserEventServer.mock.calls[0][0]).toMatchObject({
      eventType: "shipping_quote_failed",
      eventCategory: "checkout",
      sessionId: "analytics-session-1",
      visitorId: "visitor-1",
      metadata: {
        reason: "incomplete",
        provider: "instabee",
        fallback_used: true,
        postal_prefix: "114",
        cart_value: 1499.5,
        stage: "confirm",
        checkout_group_id: "cg-reused",
        quote_id: "existing-quote-uuid",
        quote_status: "INCOMPLETE",
        error_code: "RATE_EXPIRED",
        delivery_type: "shared_pallet",
      },
    });
  });

  it("logShippingQuoteFailedServer always emits (no in-memory Set; aggregate by quote_id)", async () => {
    const args = {
      reason: "error" as const,
      provider: "instabee",
      fallbackUsed: true,
      postalRaw: "22233",
      cartValue: 200,
      quoteId: "q-dedupe",
      userId: "user-synth",
      sessionId: "sess-a",
    };
    expect(await logShippingQuoteFailedServer(args)).toBe(true);
    expect(await logShippingQuoteFailedServer(args)).toBe(true);
    expect(logUserEventServer).toHaveBeenCalledTimes(2);
    expect(logUserEventServer.mock.calls[0][0].metadata).toMatchObject({
      reason: "error",
      quote_id: "q-dedupe",
      stage: "confirm",
      cart_value: 200,
    });
  });

  it("maybeLogOutboundShippingQuoteFailed emits on INCOMPLETE with fallback_used from caller", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      result: {
        economicallyUsable: false,
        effectiveTotalCents: null,
        quoteId: "q-incomplete",
        catalogue: { providerCode: "INSTABEE" },
        breakdown: { incompleteReasonCodes: ["NO_ACTIVE_RATE"] },
      },
      fallbackUsed: true,
      postalRaw: "11458",
      cartValue: 999,
      deliveryType: "shared_pallet",
      checkoutGroupId: "cg-1",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    expect(logUserEventServer.mock.calls[0][0].metadata).toMatchObject({
      reason: "incomplete",
      provider: "instabee",
      fallback_used: true,
      postal_prefix: "114",
      cart_value: 999,
      stage: "confirm",
      checkout_group_id: "cg-1",
      quote_id: "q-incomplete",
      quote_status: "INCOMPLETE",
      error_code: "NO_ACTIVE_RATE",
      delivery_type: "shared_pallet",
    });
  });

  it("maybeLogOutboundShippingQuoteFailed does not emit when quote is usable", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      result: {
        economicallyUsable: true,
        effectiveTotalCents: 7900,
        quoteId: "q-ok",
        catalogue: { providerCode: "INSTABEE" },
      },
      fallbackUsed: false,
      postalRaw: "11458",
      cartValue: 999,
      checkoutGroupId: "cg-ok",
    });
    expect(ok).toBe(false);
    expect(logUserEventServer).not.toHaveBeenCalled();
  });

  it("emits error reason when outbound throw path is used (mocked, no Instabee API)", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      threw: true,
      result: null,
      fallbackUsed: true,
      postalRaw: "12345",
      cartValue: 50,
      checkoutGroupId: "cg-throw",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer.mock.calls[0][0].metadata).toMatchObject({
      reason: "error",
      stage: "confirm",
      fallback_used: true,
      checkout_group_id: "cg-throw",
    });
  });

  it("emits empty when no quoteId and not usable", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      result: {
        economicallyUsable: false,
        effectiveTotalCents: null,
        quoteId: null,
        catalogue: null,
      },
      fallbackUsed: true,
      postalRaw: "11122",
      cartValue: 10,
      checkoutGroupId: "cg-empty",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer.mock.calls[0][0].metadata).toMatchObject({
      reason: "empty",
      stage: "confirm",
    });
    expect(logUserEventServer.mock.calls[0][0].metadata.quote_id).toBeUndefined();
  });
});
