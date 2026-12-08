import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();
const logUserEventServer = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
  },
}));

vi.mock("@/lib/analytics/log-user-event-server", () => ({
  logUserEventServer: (...args: unknown[]) => logUserEventServer(...args),
}));

import { resetEmitOnceForTests } from "@/lib/analytics/emit-once";
import {
  buildShippingQuoteFailedMetadata,
  classifyOutboundShippingQuoteFailure,
  logShippingQuoteFailedServer,
  maybeLogOutboundShippingQuoteFailed,
  resetShippingQuoteFailedServerDedupeForTests,
  trackShippingQuoteFailedAttempt,
} from "@/lib/analytics/shipping-quote-failed";

function installSessionStorageMock() {
  const store = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  vi.stubGlobal("sessionStorage", mock);
  vi.stubGlobal("window", { sessionStorage: mock });
}

describe("shipping-quote-failed (Instabee outbound)", () => {
  beforeEach(() => {
    installSessionStorageMock();
    resetEmitOnceForTests();
    resetShippingQuoteFailedServerDedupeForTests();
    trackEvent.mockReset();
    logUserEventServer.mockReset();
    logUserEventServer.mockResolvedValue(undefined);
  });

  afterEach(() => {
    resetEmitOnceForTests();
    resetShippingQuoteFailedServerDedupeForTests();
    vi.unstubAllGlobals();
  });

  it("builds metadata with postal_prefix (3 digits), provider, fallback_used, cart_value", () => {
    expect(
      buildShippingQuoteFailedMetadata({
        reason: "incomplete",
        provider: "INSTABEE",
        fallbackUsed: true,
        postalRaw: "114 58",
        cartValue: 1234.567,
        deliveryType: "shared_pallet",
      }),
    ).toEqual({
      reason: "incomplete",
      provider: "instabee",
      fallback_used: true,
      postal_prefix: "114",
      cart_value: 1234.57,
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

  it("classifies incomplete / empty / error / timeout; usable → null", () => {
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
      classifyOutboundShippingQuoteFailure({ timedOut: true }),
    ).toBe("timeout");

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

  it("client trackShippingQuoteFailedAttempt dedupes Strict Mode / re-render", () => {
    const args = {
      reason: "incomplete" as const,
      provider: "instabee" as const,
      fallbackUsed: true,
      postalRaw: "11122",
      cartValue: 500,
      attemptId: "attempt-1",
    };
    expect(trackShippingQuoteFailedAttempt(args)).toBe(true);
    expect(trackShippingQuoteFailedAttempt(args)).toBe(false);
    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "shipping_quote_failed",
      eventCategory: "checkout",
      metadata: {
        reason: "incomplete",
        provider: "instabee",
        fallback_used: true,
        postal_prefix: "111",
        cart_value: 500,
      },
    });
  });

  it("server logShippingQuoteFailedServer dedupes once per attempt+reason", async () => {
    const args = {
      reason: "error" as const,
      provider: "instabee",
      fallbackUsed: true,
      postalRaw: "22233",
      cartValue: 200,
      attemptId: "outbound:idem-1",
      userId: "user-synth",
    };
    expect(await logShippingQuoteFailedServer(args)).toBe(true);
    expect(await logShippingQuoteFailedServer(args)).toBe(false);
    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    expect(logUserEventServer.mock.calls[0][0]).toMatchObject({
      eventType: "shipping_quote_failed",
      eventCategory: "checkout",
      metadata: {
        reason: "error",
        fallback_used: true,
        postal_prefix: "222",
        cart_value: 200,
      },
    });
  });

  it("maybeLogOutboundShippingQuoteFailed emits on INCOMPLETE with fallback_used", async () => {
    const ok = await maybeLogOutboundShippingQuoteFailed({
      result: {
        economicallyUsable: false,
        effectiveTotalCents: null,
        quoteId: "q-incomplete",
        catalogue: { providerCode: "INSTABEE" },
      },
      fallbackUsed: true,
      postalRaw: "11458",
      cartValue: 999,
      deliveryType: "shared_pallet",
      attemptId: "outbound:test-incomplete",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    expect(logUserEventServer.mock.calls[0][0].metadata).toMatchObject({
      reason: "incomplete",
      provider: "instabee",
      fallback_used: true,
      postal_prefix: "114",
      cart_value: 999,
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
      attemptId: "outbound:test-ok",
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
      attemptId: "outbound:test-throw",
    });
    expect(ok).toBe(true);
    expect(logUserEventServer.mock.calls[0][0].metadata.reason).toBe("error");
  });
});
