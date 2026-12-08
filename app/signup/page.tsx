"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogoSvg } from "@/components/layout/header/logo-svg";
import { DirtywineOpenSignupForm } from "@/components/b2b/dirtywine-open-signup-form";
import { isExactDirtywineOpenSignupHost } from "@/lib/b2b/open-signup";

function SignupPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [membershipLevel, setMembershipLevel] = useState<string | null>(null);
  /** Dirtywine.se open sign-up (no invite). null until host is known. */
  const [dirtywineOpenSignup, setDirtywineOpenSignup] = useState<
    boolean | null
  >(null);

  useEffect(() => {
    const host =
      typeof window !== "undefined" ? window.location.hostname : null;
    const onDirtywine = isExactDirtywineOpenSignupHost(host, searchParams);
    setDirtywineOpenSignup(onDirtywine);
    if (onDirtywine) return;

    void (async () => {
      try {
        const { getSupabaseBrowserClient } = await import("@/lib/supabase/client");
        const supabase = getSupabaseBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user?.id) return;
      } catch {
        // proceed
      }
      const { emitOnce } = await import("@/lib/analytics/once-per-session");
      emitOnce("pact_signup_started_direct", () => {
        void (async () => {
          const { AnalyticsTracker } = await import(
            "@/lib/analytics/event-tracker"
          );
          void AnalyticsTracker.trackEvent({
            eventType: "auth_email_step_shown",
            eventCategory: "auth",
            metadata: { source: "direct", is_guest: false },
          });
        })();
      });
    })();
  }, [searchParams]);

  // Map Swedish level names to English
  const getLevelName = (level: string) => {
    const levelMap: Record<string, string> = {
      guld: "Gold",
      silver: "Silver",
      brons: "Bronze",
      basic: "Basic",
    };
    return levelMap[level] || level.charAt(0).toUpperCase() + level.slice(1);
  };

  // Get premium colors for each level
  const getLevelColors = (level: string) => {
    const colorMap: Record<string, { bg: string; text: string }> = {
      guld: {
        bg: "bg-gradient-to-br from-amber-600 to-yellow-700",
        text: "text-white",
      },
      silver: {
        bg: "bg-gradient-to-br from-gray-400 to-gray-500",
        text: "text-gray-900",
      },
      brons: {
        bg: "bg-gradient-to-br from-orange-800 to-amber-900",
        text: "text-white",
      },
      basic: {
        bg: "bg-gradient-to-br from-slate-600 to-slate-700",
        text: "text-white",
      },
    };
    return colorMap[level] || { bg: "bg-gray-500", text: "text-white" };
  };

  useEffect(() => {
    // Wait until host mode is known; Dirty Wine never uses the PACT token path.
    if (dirtywineOpenSignup !== false) return;

    const tokenParam = searchParams.get("token");
    const inviteParam = searchParams.get("invite");
    const emailParam = searchParams.get("email")?.trim() ?? "";

    if (inviteParam) {
      // Redirect to dedicated invite signup page
      router.push(`/i/${inviteParam}`);
      return;
    }

    if (tokenParam) {
      setToken(tokenParam);
      validateToken(tokenParam);
      return;
    }

    // Prefill only — does not create an account.
    if (emailParam && emailParam.includes("@")) {
      setEmail(emailParam);
    }
  }, [searchParams, router, dirtywineOpenSignup]);

  if (dirtywineOpenSignup === null) {
    return (
      <div className="min-h-screen bg-[hsl(223.81_0%_94%)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (dirtywineOpenSignup) {
    const nextPath = searchParams.get("next");
    const emailParam = searchParams.get("email")?.trim() ?? "";
    // QA/design-review only — never honor ?checkEmail=1 in production.
    const checkEmailParam =
      process.env.NODE_ENV !== "production" &&
      searchParams.get("checkEmail") === "1";
    return (
      <main className="min-h-screen bg-[hsl(223.81_0%_94%)] pt-24 pb-16 px-4">
        <DirtywineOpenSignupForm
          nextPath={nextPath}
          locale="sv"
          initialEmail={
            emailParam.includes("@") ? emailParam : ""
          }
          initialCheckEmail={checkEmailParam}
        />
      </main>
    );
  }

  const validateToken = async (tokenToValidate: string) => {
    try {
      console.log("Validating token:", tokenToValidate);

      const response = await fetch(
        `/api/validate-access-token?token=${tokenToValidate}`,
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        },
      );

      console.log("Token validation response status:", response.status);

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Network error" }));
        console.error("Token validation error:", errorData);
        setTokenValid(false);
        setError(
          `Token validation failed: ${errorData.error || errorData.message || "Unknown error"}`,
        );
        return;
      }

      const result = await response.json();
      console.log("Token validation result:", result);

      if (result.success) {
        setTokenValid(true);
        setEmail(result.email);
        setMembershipLevel(result.initialLevel || "basic");
        console.log("Token is valid for email:", result.email);
        console.log("Initial membership level:", result.initialLevel);
      } else {
        setTokenValid(false);
        let errorMessage = result.message || "Invalid or expired access token";

        if (result.token) {
          if (result.token.isExpired) {
            errorMessage = "Access token has expired";
          } else if (result.token.isUsed) {
            errorMessage = "Access token has already been used";
          }
        }

        setError(errorMessage);
        console.log("Token validation failed:", errorMessage);
      }
    } catch (error) {
      console.error("Token validation network error:", error);
      setTokenValid(false);
      setError(
        `Failed to validate access token: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    if (!token) {
      setError("No access token provided");
      setLoading(false);
      return;
    }

    try {
      // Handle access token signup
      const createUserResponse = await fetch("/api/create-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
        }),
      });

      if (!createUserResponse.ok) {
        const errorData = await createUserResponse.json();
        console.error("Create user error:", errorData);

        let errorMessage = errorData.error || "Failed to create account";

        if (errorData.details) {
          errorMessage += `: ${errorData.details}`;
        }

        setError(errorMessage);
        setLoading(false);
        return;
      }

      const createUserData = await createUserResponse.json();

      if (createUserData.success && createUserData.user) {
        if (createUserData.autoSignedIn) {
          // Mark token as used
          await fetch("/api/use-access-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
          });

          // Remove access request from Access Control
          await fetch("/api/delete-access-request-on-signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });

          // Send welcome email
          await fetch("/api/email/welcome", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerEmail: email,
              customerName: email.split("@")[0],
            }),
          });

          setSuccess(true);
          toast.success("Account created successfully!");

          console.log("✅ Auto-login successful, redirecting to home page");
          // Redirect to home page after 2 seconds
          setTimeout(() => {
            window.location.href = "/";
          }, 2000);
        } else {
          toast.success("Account created successfully. Please log in.");
          setTimeout(() => {
            router.push("/log-in");
          }, 2000);
        }
      } else {
        // Handle security validation errors
        if (
          createUserData.error &&
          createUserData.error.includes("Security validation failed")
        ) {
          setError(
            "Security validation failed. Please try signing in manually.",
          );
          setTimeout(() => {
            router.push("/log-in");
          }, 2000);
        } else {
          setError(createUserData.error || "Failed to create account");
        }
      }
    } catch (error) {
      setError("Failed to create account");
    } finally {
      setLoading(false);
    }
  };

  if (tokenValid === null) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (tokenValid === false) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center">
          <X className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h1 className="text-xl font-light text-gray-900 mb-2">
            Invalid Access Token
          </h1>
          <p className="text-sm text-gray-600 mb-6">
            {error ||
              "This access token is invalid or has expired. Please contact support if you believe this is an error."}
          </p>
          <Button
            onClick={() => router.push("/access-request")}
            className="bg-black hover:bg-black/90 text-white"
          >
            Request Access
          </Button>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center">
          <div className="mb-6">
            <LogoSvg className="h-8 mx-auto" />
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h1 className="text-2xl font-light text-gray-900 mb-4">
              Welcome to PACT
            </h1>
            <p className="text-sm text-gray-600 mb-6">
              Your account has been created successfully. Redirecting you to the
              platform...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Logo */}
        <div className="flex justify-center">
          <LogoSvg className="h-8" />
        </div>

        {/* Hero */}
        <div className="text-center">
          <h2 className="text-2xl font-light text-gray-900 mb-2">
            Complete Your Registration
          </h2>
          <p className="text-sm text-gray-600">
            Create your PACT account to get started
          </p>
        </div>

        {/* Membership Level */}
        {membershipLevel && (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="text-center space-y-3">
              {/* Level Badge - Premium Colors */}
              <div
                className={`inline-block px-6 py-2 rounded-md text-sm font-medium ${
                  getLevelColors(membershipLevel).bg
                } ${getLevelColors(membershipLevel).text}`}
              >
                {getLevelName(membershipLevel)} Membership
              </div>

              {/* Perks - Single line */}
              <p className="text-sm text-gray-600">
                {membershipLevel === "guld" &&
                  "Maximum perks • 50 invites/month • Gold level discount"}
                {membershipLevel === "silver" &&
                  "Early access • 12 invites/month • Fee capped"}
                {membershipLevel === "brons" &&
                  "Queue priority • 5 invites/month"}
                {membershipLevel === "basic" && "Entry level • 2 invites/month"}
              </p>
            </div>
          </div>
        )}

        {/* Signup Form */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <form onSubmit={handleSignup} className="space-y-4">
            {/* Email */}
            <div>
              <Label
                htmlFor="email"
                className="text-sm font-medium text-gray-700"
              >
                Email Address
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={!!email}
                placeholder="Enter your email"
                className="mt-1"
              />
              {email && (
                <p className="text-xs text-gray-500 mt-1">
                  Email is pre-filled from your access approval
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <Label
                htmlFor="password"
                className="text-sm font-medium text-gray-700"
              >
                Password
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Create a password"
                className="mt-1"
              />
            </div>

            {/* Confirm Password */}
            <div>
              <Label
                htmlFor="confirmPassword"
                className="text-sm font-medium text-gray-700"
              >
                Confirm Password
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Confirm your password"
                className="mt-1"
              />
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              className="w-full bg-black hover:bg-black/90 text-white"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating Account...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>

          {/* Sign in link */}
          <div className="mt-4 text-center">
            <p className="text-xs text-gray-500">
              Already have an account?{" "}
              <button
                onClick={() => router.push("/log-in")}
                className="text-gray-900 underline hover:no-underline"
                type="button"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-gray-500">
          Complete your registration to join PACT
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      }
    >
      <SignupPageContent />
    </Suspense>
  );
}
