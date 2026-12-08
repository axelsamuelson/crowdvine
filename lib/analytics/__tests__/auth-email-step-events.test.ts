import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackEvent = vi.fn();

vi.mock("@/lib/analytics/event-tracker", () => ({
  AnalyticsTracker: {
    trackEvent: (...args: unknown[]) => trackEvent(...args),
  },
}));

import { clearClaim, SIGNUP_STARTED_CHECKOUT_KEY } from "@/lib/analytics/emit-once";
import {
  authEmailStepShownDisplayKey,
  buildAuthEmailStepShownMetadata,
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
    clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
    trackEvent.mockReset();
  });

  afterEach(() => {
    resetAuthEmailStepShownDedupeForTests();
    clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("builds metadata with source + is_guest", () => {
    expect(
      buildAuthEmailStepShownMetadata({ source: "checkout", isGuest: true }),
    ).toEqual({ source: "checkout", is_guest: true });
    expect(
      buildAuthEmailStepShownMetadata({ source: "direct", isGuest: false }),
    ).toEqual({ source: "direct", is_guest: false });
  });

  it("fires guest checkout auth_email_step_shown with is_guest true", () => {
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent.mock.calls[0][0]).toMatchObject({
      eventType: "auth_email_step_shown",
      eventCategory: "auth",
      metadata: { source: "checkout", is_guest: true },
    });
  });

  it("fires closed-platform path with is_guest false", () => {
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: false }),
    ).toBe(true);
    expect(trackEvent.mock.calls[0][0].metadata).toEqual({
      source: "checkout",
      is_guest: false,
    });
  });

  it("dedupes once per display (no Strict Mode double-fire without unmount)", () => {
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(false);
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  it("Strict Mode remount cancels pending clear and does not double-fire", () => {
    vi.useFakeTimers();
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    releaseAuthEmailStepShownOnUnmount({
      source: "checkout",
      isGuest: true,
    });
    // Remount before the deferred clear lands — claim stays.
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(false);
    vi.runAllTimers();
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  it("real unmount releases claim so a later show can fire again", () => {
    vi.useFakeTimers();
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    releaseAuthEmailStepShownOnUnmount({
      source: "checkout",
      isGuest: true,
    });
    vi.runAllTimers();
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    expect(trackEvent).toHaveBeenCalledTimes(2);
  });

  it("guest and auth walls use separate display keys", () => {
    expect(authEmailStepShownDisplayKey({ isGuest: true })).toBe(
      "auth_email_step_shown:checkout:guest",
    );
    expect(authEmailStepShownDisplayKey({ isGuest: false })).toBe(
      "auth_email_step_shown:checkout:auth",
    );
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: false }),
    ).toBe(true);
    expect(
      trackAuthEmailStepShown({ source: "checkout", isGuest: true }),
    ).toBe(true);
    expect(trackEvent).toHaveBeenCalledTimes(2);
  });
});
