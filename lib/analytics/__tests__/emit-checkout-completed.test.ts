import { beforeEach, describe, expect, it, vi } from "vitest";

const maybeSingleMock = vi.fn();
const fromMock = vi.fn();
const logUserEventServer = vi.fn();

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({
    from: (...args: unknown[]) => fromMock(...args),
  }),
}));

vi.mock("@/lib/analytics/log-user-event-server", () => ({
  logUserEventServer: (...args: unknown[]) => logUserEventServer(...args),
}));

const VALID_SID = "session_1730000000000_abc12xyz";

describe("resolveCheckoutAnalyticsSessionId", () => {
  it("accepts the first valid client session id", async () => {
    const { resolveCheckoutAnalyticsSessionId } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    expect(
      resolveCheckoutAnalyticsSessionId(
        "server_deadbeef",
        VALID_SID,
        "session_999_other",
      ),
    ).toBe(VALID_SID);
  });

  it("rejects server_*, empty, and malformed ids", async () => {
    const { resolveCheckoutAnalyticsSessionId } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    expect(resolveCheckoutAnalyticsSessionId(null)).toBeNull();
    expect(resolveCheckoutAnalyticsSessionId("")).toBeNull();
    expect(resolveCheckoutAnalyticsSessionId("server_abc")).toBeNull();
    expect(resolveCheckoutAnalyticsSessionId("session_client_1")).toBeNull();
    expect(resolveCheckoutAnalyticsSessionId("Session_1_abc")).toBeNull();
    expect(
      resolveCheckoutAnalyticsSessionId("session_1_ABC"),
    ).toBeNull(); // uppercase not allowed
  });
});

describe("emitCheckoutCompletedOnce session_id", () => {
  beforeEach(() => {
    vi.resetModules();
    maybeSingleMock.mockReset();
    fromMock.mockReset();
    logUserEventServer.mockReset();

    fromMock.mockImplementation((table: string) => {
      if (table === "user_events") {
        return {
          select: () => ({
            eq: () => ({
              contains: () => ({
                limit: () => ({
                  maybeSingle: () => maybeSingleMock(),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    });
  });

  it("passes validated client session_id to logUserEventServer", async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    logUserEventServer.mockResolvedValue(undefined);

    const { emitCheckoutCompletedOnce } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    const ok = await emitCheckoutCompletedOnce({
      reservationId: "res-1",
      source: "checkout_confirm",
      sessionId: VALID_SID,
      visitorId: "vis-1",
      amountSek: 499,
      bottleCount: 6,
      paymentIntentId: "pi_123",
    });

    expect(ok).toBe(true);
    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    const args = logUserEventServer.mock.calls[0]![0] as {
      sessionId: string | null;
      eventType: string;
      metadata: Record<string, unknown>;
    };
    expect(args.eventType).toBe("checkout_completed");
    expect(args.sessionId).toBe(VALID_SID);
    expect(args.metadata).toMatchObject({
      reservation_id: "res-1",
      source: "checkout_confirm",
      payment_status: "paid",
      payment_intent_id: "pi_123",
    });
    expect(JSON.stringify(args.metadata)).not.toMatch(/@/);
  });

  it("omits sessionId (server_ fallback) when client sid is invalid", async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    logUserEventServer.mockResolvedValue(undefined);

    const { emitCheckoutCompletedOnce } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    await emitCheckoutCompletedOnce({
      reservationId: "res-2",
      source: "stripe_webhook",
      sessionId: "server_should_not_pass",
    });

    expect(logUserEventServer).toHaveBeenCalledTimes(1);
    const args = logUserEventServer.mock.calls[0]![0] as {
      sessionId: string | null;
    };
    // null → logUserEventServer mints server_<uuid>
    expect(args.sessionId).toBeNull();
  });

  it("prefers reservation sid over junk PI metadata via resolve helper", async () => {
    const { resolveCheckoutAnalyticsSessionId } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    expect(
      resolveCheckoutAnalyticsSessionId(
        VALID_SID,
        "not-a-session",
      ),
    ).toBe(VALID_SID);
    expect(
      resolveCheckoutAnalyticsSessionId(
        null,
        VALID_SID,
      ),
    ).toBe(VALID_SID);
    expect(
      resolveCheckoutAnalyticsSessionId(
        "server_x",
        "evil@example.com",
      ),
    ).toBeNull();
  });

  it("is idempotent when checkout_completed already exists", async () => {
    maybeSingleMock.mockResolvedValue({
      data: { id: "evt-existing" },
      error: null,
    });

    const { emitCheckoutCompletedOnce } = await import(
      "@/lib/analytics/emit-checkout-completed"
    );
    const ok = await emitCheckoutCompletedOnce({
      reservationId: "res-dup",
      source: "stripe_webhook",
      sessionId: VALID_SID,
    });

    expect(ok).toBe(false);
    expect(logUserEventServer).not.toHaveBeenCalled();
  });
});
