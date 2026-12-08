/**
 * auth_email_step_shown helpers for checkout OTP / magic-link wall.
 *
 * Once per display: Strict Mode remount must not double-fire; leaving the step
 * (unmount) releases the lock so a later show can fire again.
 * Same pattern as producer-box product_list_viewed.
 *
 * No PII — is_guest + source only.
 */
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import {
  claimOnce,
  clearClaim,
  SIGNUP_STARTED_CHECKOUT_KEY,
} from "@/lib/analytics/emit-once";

const shownClaims = new Set<string>();
const pendingClear = new Map<string, ReturnType<typeof setTimeout>>();

export function authEmailStepShownDisplayKey(input: {
  source?: string;
  isGuest: boolean;
}): string {
  const source = (input.source ?? "checkout").trim() || "checkout";
  return `auth_email_step_shown:${source}:${input.isGuest ? "guest" : "auth"}`;
}

export type AuthEmailStepShownMetadata = {
  source: string;
  is_guest: boolean;
};

export function buildAuthEmailStepShownMetadata(input: {
  source?: string;
  isGuest: boolean;
}): AuthEmailStepShownMetadata {
  return {
    source: (input.source ?? "checkout").trim() || "checkout",
    is_guest: input.isGuest === true,
  };
}

/**
 * Emit auth_email_step_shown once per current display.
 * Also claims SIGNUP_STARTED_CHECKOUT_KEY for signup_completed pairing (checkout).
 */
export function trackAuthEmailStepShown(input: {
  source?: string;
  isGuest: boolean;
  /** When true (default for checkout), claim signup-started pairing key. */
  claimSignupStarted?: boolean;
}): boolean {
  const metadata = buildAuthEmailStepShownMetadata(input);
  const key = authEmailStepShownDisplayKey({
    source: metadata.source,
    isGuest: metadata.is_guest,
  });

  const pending = pendingClear.get(key);
  if (pending != null) {
    clearTimeout(pending);
    pendingClear.delete(key);
  }

  if (shownClaims.has(key)) return false;
  shownClaims.add(key);

  if (input.claimSignupStarted !== false && metadata.source === "checkout") {
    claimOnce(SIGNUP_STARTED_CHECKOUT_KEY);
  }

  void AnalyticsTracker.trackEvent({
    eventType: "auth_email_step_shown",
    eventCategory: "auth",
    metadata,
  });
  return true;
}

/**
 * Release the once-per-display lock after the email/auth step unmounts.
 * Deferred so React Strict Mode cleanup→remount does not double-fire.
 */
export function releaseAuthEmailStepShownOnUnmount(input: {
  source?: string;
  isGuest: boolean;
}): void {
  const key = authEmailStepShownDisplayKey(input);
  const existing = pendingClear.get(key);
  if (existing != null) clearTimeout(existing);
  pendingClear.set(
    key,
    setTimeout(() => {
      pendingClear.delete(key);
      shownClaims.delete(key);
      // Allow a later display to claim signup-started again.
      clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
    }, 0),
  );
}

export function resetAuthEmailStepShownDedupeForTests(): void {
  for (const t of pendingClear.values()) clearTimeout(t);
  pendingClear.clear();
  shownClaims.clear();
}
