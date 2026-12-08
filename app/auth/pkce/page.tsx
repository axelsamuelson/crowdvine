"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  clearAuthAnalyticsCookiesClient,
  clearAuthEmailCookie,
  clearAuthNextCookieClient,
  readAuthAnalyticsCookiesClient,
  readAuthFlowCookieClient,
  shouldUseCheckoutAuthAnalytics,
} from "@/lib/auth/auth-flow-cookies";

/** Redirect target only — must NOT decide checkout analytics pairing. */
function safeNextPath(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/checkout";
}

/**
 * Client-side PKCE exchange.
 *
 * The code-verifier cookie was written by createBrowserClient (document.cookie)
 * when signInWithOtp ran. Server /auth/callback must NOT exchange first — see
 * that route's header comment about the shared single-use OTP token.
 *
 * @supabase/ssr also sets detectSessionInUrl: true (hardcoded after our
 * options), so we tolerate a race: prefer an existing session, then exchange.
 */
function AuthPkceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("Loggar in…");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const code = searchParams.get("code");
      const rawNext = searchParams.get("next");
      const next = safeNextPath(rawNext);
      const errorQs = new URLSearchParams({ next });

      if (!code) {
        router.replace(`/auth/auth-code-error?${errorQs.toString()}`);
        return;
      }

      const supabase = getSupabaseBrowserClient();

      // Brief yield so detectSessionInUrl can finish if it wins the race.
      await new Promise((r) => setTimeout(r, 80));
      if (cancelled) return;

      let {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (cancelled) return;

        if (error) {
          ({
            data: { session },
          } = await supabase.auth.getSession());
          if (!session) {
            console.error("[auth/pkce] exchange failed:", error.message);
            router.replace(`/auth/auth-code-error?${errorQs.toString()}`);
            return;
          }
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.id) {
        const isCheckout = shouldUseCheckoutAuthAnalytics({
          authFlowCookie: readAuthFlowCookieClient(),
          rawNext,
        });
        // Pairing cookies are checkout-only — B2B / forgot-password must not touch them.
        const analytics = isCheckout
          ? readAuthAnalyticsCookiesClient()
          : { analyticsSessionId: null, wallReason: null };
        // Do not trust user_metadata.signup_source for access.
        // Cookie (set at OTP send) pairs completed with shown across new tabs.
        await fetch("/api/auth/finalize-signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            source: isCheckout ? "checkout_magic_link" : "magic_link",
            emit_signup_completed: true,
            ...(isCheckout
              ? {
                  analytics_session_id:
                    analytics.analyticsSessionId || undefined,
                  wall_reason: analytics.wallReason || undefined,
                }
              : {}),
          }),
        }).catch(() => {});
        if (isCheckout) {
          clearAuthAnalyticsCookiesClient();
        }
      }

      clearAuthNextCookieClient();
      clearAuthEmailCookie();
      if (cancelled) return;
      setMessage("Inloggad — skickar dig vidare…");
      router.replace(next);
      router.refresh();
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

export default function AuthPkcePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loggar in…
        </div>
      }
    >
      <AuthPkceClient />
    </Suspense>
  );
}
