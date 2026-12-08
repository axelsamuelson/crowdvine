"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type AuthEmailWallReason,
  releaseAuthEmailStepShownOnUnmount,
  trackAuthEmailStepShown,
} from "@/lib/analytics/auth-email-step-events";
import {
  AnalyticsTracker,
  getAnalyticsSessionId,
} from "@/lib/analytics/event-tracker";
import {
  claimSignupCompletedOnce,
  clearClaim,
  SIGNUP_STARTED_CHECKOUT_KEY,
} from "@/lib/analytics/once-per-session";
import {
  getSupabaseBrowserClient,
  prepareFreshBrowserAuth,
} from "@/lib/supabase/client";
import {
  clearAuthFlowCookieClient,
  setAuthAnalyticsCookies,
  setAuthFlowCheckoutCookie,
  setAuthEmailCookie,
  setAuthNextCookie,
} from "@/lib/auth/auth-flow-cookies";

type Props = {
  emailHint: string;
  checkInbox: string;
  emailLabel: string;
  sendLinkLabel: string;
  onAuthenticated: () => void;
  /** Fired when the anonymous login wall is actually shown. */
  onWallShown?: () => void;
  /** Prefill (e.g. delivery email after ensure-session requiresLogin). */
  initialEmail?: string;
  /**
   * Why the wall is shown. Open-platform requiresLogin → existing_account;
   * closed-platform anonymous wall → login_required.
   */
  wallReason?: AuthEmailWallReason;
};

async function finalizeClientSignup(
  source: string,
  wallReason: AuthEmailWallReason,
) {
  const analyticsSessionId = getAnalyticsSessionId();
  await fetch("/api/auth/finalize-signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      source,
      emit_signup_completed: true,
      analytics_session_id: analyticsSessionId || undefined,
      wall_reason: wallReason,
    }),
  }).catch(() => {});
}

/**
 * Mid-checkout magic-link / OTP signup when user is anonymous.
 *
 * IMPORTANT — shared single-use OTP token:
 * signInWithOtp emails ONE token used by BOTH the magic link and the 6-digit
 * code. Clicking the link consumes that token at Supabase before PKCE returns
 * here. If the link fails (wrong browser / PKCE), the code from that email is
 * already burned — request a new OTP (see /auth/auth-code-error).
 */
export function CheckoutEmailAuth({
  emailHint,
  checkInbox,
  emailLabel,
  sendLinkLabel,
  onAuthenticated,
  onWallShown,
  initialEmail = "",
  wallReason = "login_required",
}: Props) {
  const [email, setEmail] = useState(() => initialEmail.trim());
  const emailRef = useRef(initialEmail.trim());
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFieldRef = useRef("email");
  const completedRef = useRef(false);
  const notifiedRef = useRef(false);
  const emailEnteredRef = useRef(false);
  const finalizedRef = useRef(false);
  const existingAccountWall = wallReason === "existing_account";

  useEffect(() => {
    emailRef.current = email;
  }, [email]);

  const notifyAuthenticated = () => {
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    onAuthenticated();
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // Closed-platform auth wall: skip if already signed in.
      // Existing-account OTP wall: always emit — a stale session must not
      // hide auth_email_step_shown from the funnel.
      if (!existingAccountWall) {
        try {
          const supabase = getSupabaseBrowserClient();
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user?.id) return;
        } catch {
          // proceed as anonymous
        }
      }
      if (cancelled) return;

      const fired = trackAuthEmailStepShown({
        source: "checkout",
        wallReason,
      });
      if (!fired) return;

      onWallShown?.();
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_login_wall_shown",
        eventCategory: "checkout",
        metadata: {
          source: "checkout",
          step: "payment",
          wall_reason: wallReason,
        },
      });
    })();

    return () => {
      cancelled = true;
      releaseAuthEmailStepShownOnUnmount({
        source: "checkout",
        wallReason,
      });
    };
  }, [onWallShown, wallReason, existingAccountWall]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user && event === "SIGNED_IN") {
        completedRef.current = true;
        if (!finalizedRef.current) {
          finalizedRef.current = true;
          if (claimSignupCompletedOnce(session.user.id)) {
            clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
          }
          void finalizeClientSignup("checkout", wallReason);
        }
        notifyAuthenticated();
      }
    });
    return () => {
      subscription.unsubscribe();
      if (emailEnteredRef.current && !completedRef.current) {
        const entered = emailRef.current.trim();
        void AnalyticsTracker.trackEvent({
          eventType: "auth_email_step_abandoned",
          eventCategory: "auth",
          metadata: {
            last_field: lastFieldRef.current,
            wall_reason: wallReason,
            ...(entered
              ? {
                  email: entered,
                  email_domain: entered.includes("@")
                    ? entered.split("@")[1]?.toLowerCase() ?? null
                    : null,
                }
              : {}),
          },
          keepalive: true,
        });
      }
    };
  }, [onAuthenticated, wallReason]);

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      const supabase = await prepareFreshBrowserAuth();
      const origin = window.location.origin;
      const returnPath = "/checkout";
      setAuthNextCookie(returnPath);
      setAuthEmailCookie(trimmed);
      // Flow marker + pairing cookies (checkout only — never invent for other flows).
      setAuthFlowCheckoutCookie();
      setAuthAnalyticsCookies({
        analyticsSessionId: getAnalyticsSessionId(),
        wallReason,
      });
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(returnPath)}`,
          shouldCreateUser: true,
        },
      });
      if (otpErr) {
        clearAuthFlowCookieClient();
        setError(otpErr.message);
        return;
      }
      setSent(true);
      void AnalyticsTracker.trackEvent({
        eventType: "auth_email_link_sent",
        eventCategory: "auth",
        metadata: {
          source: "checkout",
          email: trimmed,
          email_domain: trimmed.includes("@")
            ? trimmed.split("@")[1]?.toLowerCase() ?? null
            : null,
        },
      });
    } catch (err) {
      clearAuthFlowCookieClient();
      setError(err instanceof Error ? err.message : "Kunde inte skicka länk");
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const token = otp.trim().replace(/\s+/g, "");
    if (!trimmedEmail || !token) return;
    setVerifying(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token,
        type: "email",
      });
      if (verifyErr) {
        setError(verifyErr.message);
        return;
      }
      completedRef.current = true;
      const userId = data.user?.id;
      if (userId) {
        if (!finalizedRef.current) {
          finalizedRef.current = true;
          claimSignupCompletedOnce(userId);
          clearClaim(SIGNUP_STARTED_CHECKOUT_KEY);
          await finalizeClientSignup("checkout_otp", wallReason);
        }
      }
      notifyAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte verifiera koden");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-border bg-background p-4">
      <p className="text-sm text-muted-foreground">{emailHint}</p>
      {sent ? (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">{checkInbox}</p>
          <p className="text-sm text-muted-foreground">
            Fick du ingen länk att fungera? Ange den 6-siffriga koden från
            mailet.
          </p>
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="checkout-otp-code">6-siffrig kod</Label>
              <Input
                id="checkout-otp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onFocus={() => {
                  lastFieldRef.current = "otp";
                }}
                onChange={(ev) => setOtp(ev.target.value)}
                placeholder="123456"
                maxLength={8}
              />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button
              type="submit"
              disabled={verifying || otp.trim().length < 6}
              className="w-full bg-black text-white hover:bg-black/90"
            >
              {verifying ? "Verifierar…" : "Verifiera"}
            </Button>
          </form>
          <button
            type="button"
            className="text-xs underline underline-offset-2 text-muted-foreground"
            onClick={() => {
              setSent(false);
              setOtp("");
              setError(null);
            }}
          >
            Skicka igen
          </button>
        </div>
      ) : (
        <form onSubmit={handleSendLink} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="checkout-otp-email">{emailLabel}</Label>
            <Input
              id="checkout-otp-email"
              type="email"
              autoComplete="email"
              value={email}
              onFocus={() => {
                lastFieldRef.current = "email";
              }}
              onChange={(ev) => {
                setEmail(ev.target.value);
                if (ev.target.value.trim()) emailEnteredRef.current = true;
              }}
              required
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button
            type="submit"
            disabled={sending}
            className="w-full bg-black text-white hover:bg-black/90"
          >
            {sendLinkLabel}
          </Button>
        </form>
      )}
    </div>
  );
}
