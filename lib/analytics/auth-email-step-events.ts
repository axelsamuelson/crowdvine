/**
 * auth_email_step_shown helpers for checkout OTP / magic-link wall.
 *
 * Once per analytics session (sessionStorage via claimOnce / emitOnce), keyed by
 * analytics_session_id + source + wall_reason. Collapse/reopen, email change, or
 * reload in the same session must not re-fire.
 *
 * Deferred unmount release only cancels a pending Strict Mode soft-clear of the
 * in-memory mount flag — it never clears the sessionStorage once-claim.
 *
 * No PII — source + wall_reason only.
 */
import { AnalyticsTracker, getAnalyticsSessionId } from "@/lib/analytics/event-tracker";
import {
  claimOnce,
  clearClaim,
  emitOnce,
  SIGNUP_STARTED_CHECKOUT_KEY,
} from "@/lib/analytics/emit-once";

/** Why the checkout email/OTP wall is shown. */
export type AuthEmailWallReason = "existing_account" | "login_required";

const mountSoftClaims = new Set<string>();
const pendingSoftClear = new Map<string, ReturnType<typeof setTimeout>>();

export function authEmailStepShownSessionKey(input: {
  source?: string;
  wallReason: AuthEmailWallReason;
  analyticsSessionId?: string | null;
}): string {
  const source = (input.source ?? "checkout").trim() || "checkout";
  const sid =
    (input.analyticsSessionId ?? getAnalyticsSessionId()).trim() || "unknown";
  return `auth_email_step_shown:${sid}:${source}:${input.wallReason}`;
}

export type AuthEmailStepShownMetadata = {
  source: string;
  wall_reason: AuthEmailWallReason;
};

export function buildAuthEmailStepShownMetadata(input: {
  source?: string;
  wallReason: AuthEmailWallReason;
}): AuthEmailStepShownMetadata {
  return {
    source: (input.source ?? "checkout").trim() || "checkout",
    wall_reason: input.wallReason,
  };
}

/**
 * Emit auth_email_step_shown once per analytics session + wall_reason.
 * Also claims SIGNUP_STARTED_CHECKOUT_KEY for signup_completed pairing (checkout).
 */
export function trackAuthEmailStepShown(input: {
  source?: string;
  wallReason: AuthEmailWallReason;
  /** Override analytics session id (tests). */
  analyticsSessionId?: string | null;
  /** When true (default for checkout), claim signup-started pairing key. */
  claimSignupStarted?: boolean;
}): boolean {
  const metadata = buildAuthEmailStepShownMetadata(input);
  const key = authEmailStepShownSessionKey({
    source: metadata.source,
    wallReason: metadata.wall_reason,
    analyticsSessionId: input.analyticsSessionId,
  });

  // Strict Mode remount: cancel a pending soft clear so we keep the mount lock.
  const pending = pendingSoftClear.get(key);
  if (pending != null) {
    clearTimeout(pending);
    pendingSoftClear.delete(key);
  }

  if (mountSoftClaims.has(key)) return false;

  const fired = emitOnce(key, () => {
    mountSoftClaims.add(key);
    if (input.claimSignupStarted !== false && metadata.source === "checkout") {
      claimOnce(SIGNUP_STARTED_CHECKOUT_KEY);
    }
    void AnalyticsTracker.trackEvent({
      eventType: "auth_email_step_shown",
      eventCategory: "auth",
      metadata,
    });
  });

  if (fired) mountSoftClaims.add(key);
  return fired;
}

/**
 * On unmount: deferred soft-clear of the in-memory mount flag only.
 * Does **not** clear the sessionStorage once-claim (payment collapse / reopen
 * in the same analytics session must not re-fire).
 * Strict Mode remount cancels the pending soft-clear.
 */
export function releaseAuthEmailStepShownOnUnmount(input: {
  source?: string;
  wallReason: AuthEmailWallReason;
  analyticsSessionId?: string | null;
}): void {
  const key = authEmailStepShownSessionKey(input);
  const existing = pendingSoftClear.get(key);
  if (existing != null) clearTimeout(existing);
  pendingSoftClear.set(
    key,
    setTimeout(() => {
      pendingSoftClear.delete(key);
      mountSoftClaims.delete(key);
      // Intentionally do NOT clearClaim(key) or SIGNUP_STARTED — once per session.
    }, 0),
  );
}

export function resetAuthEmailStepShownDedupeForTests(): void {
  for (const t of pendingSoftClear.values()) clearTimeout(t);
  pendingSoftClear.clear();
  mountSoftClaims.clear();
}

/** Test helper: clear a once-per-session claim key. */
export function clearAuthEmailStepShownSessionClaimForTests(key: string): void {
  clearClaim(key);
  mountSoftClaims.delete(key);
}
