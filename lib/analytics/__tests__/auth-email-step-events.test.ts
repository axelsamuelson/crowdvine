import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
  },
  getAnalyticsSessionId: () => "session_test_abc",
  ANALYTICS_SESSION_ID_KEY: "analytics_session_id",
}));

import {
  clearClaim,
  clearClaimsWithPrefix,
  SIGNUP_STARTED_CHECKOUT_KEY,
} from "@/lib/analytics/emit-once";
import {
  authEmailStepShownSessionKey,
  buildAuthEmailStepShownMetadata,
  clearAuthEmailStepShownSessionClaimForTests,
  releaseAuthEmailStepShownOnUnmount,
  resetAuthEmailStepShownDedupeForTests,
  trackAuthEmailStepShown,
} from "@/lib/analytics/auth-email-step-events";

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

describe("auth-email-step-events", () => {
  beforeEach(() => {
    installSessionStorageMock();
    resetAuthEmailStepShownDedupeForTests();
    clearClaimsWithPrefix("auth_email_step_shown:");
    clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
    trackEvent.mockReset();
  });

  afterEach(() => {
    resetAuthEmailStepShownDedupeForTests();
    clearClaimsWithPrefix("auth_email_step_shown:");
    clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("builds metadata with source + wall_reason (not is_guest)", () => {
    expect(
      buildAuthEmailStepShownMetadata({
        source: "checkout",
        wallReason: "existing_account",
      }),
    ).toEqual({ source: "checkout", wall_reason: "existing_account" });
    expect(
      buildAuthEmailStepShownMetadata({
        source: "checkout",
        wallReason: "login_required",
      }),
    ).toEqual({ source: "checkout", wall_reason: "login_required" });
  });

  it("fires existing_account wall with wall_reason", () => {
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "existing_account",
      }),
    ).toBe(true);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "auth_email_step_shown",
      metadata: { source: "checkout", wall_reason: "existing_account" },
    });
  });

  it("dedupes once per analytics session (collapse/reopen must not re-fire)", () => {
    const key = authEmailStepShownSessionKey({
      wallReason: "existing_account",
      analyticsSessionId: "session_test_abc",
    });
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "existing_account",
      }),
    ).toBe(true);
    // Simulate unmount soft-clear landing (payment collapse).
    vi.useFakeTimers();
    releaseAuthEmailStepShownOnUnmount({
      source: "checkout",
      wallReason: "existing_account",
    });
    vi.runAllTimers();
    // Same analytics session — sessionStorage claim remains.
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "existing_account",
      }),
    ).toBe(false);
    expect(trackEvent).toHaveBeenCalledTimes(1);
    clearAuthEmailStepShownSessionClaimForTests(key);
  });

  it("Strict Mode remount cancels soft-clear and does not double-fire", () => {
    vi.useFakeTimers();
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "login_required",
      }),
    ).toBe(true);
    releaseAuthEmailStepShownOnUnmount({
      source: "checkout",
      wallReason: "login_required",
    });
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "login_required",
      }),
    ).toBe(false);
    vi.runAllTimers();
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  it("different wall_reason keys are independent", () => {
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "login_required",
      }),
    ).toBe(true);
    expect(
      trackAuthEmailStepShown({
        source: "checkout",
        wallReason: "existing_account",
      }),
    ).toBe(true);
    expect(trackEvent).toHaveBeenCalledTimes(2);
  });

  it("session key includes analytics session id", () => {
    expect(
      authEmailStepShownSessionKey({
        wallReason: "existing_account",
        analyticsSessionId: "session_xyz",
      }),
    ).toBe("auth_email_step_shown:session_xyz:checkout:existing_account");
  });
});
