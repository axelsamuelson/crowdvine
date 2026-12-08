import { NextRequest, NextResponse } from "next/server";

/**
 * Safe absolute-path `next` from a query value only.
 * Never invents `/checkout` and never reads cv_auth_next.
 */
export function queryNextForAuthForward(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  return path;
}

/**
 * When Supabase lands on `/` with ?code / ?token_hash, forward to /auth/callback.
 * Only copy `next` when it is already present on the query — no cookie reserve,
 * no `/checkout` default (checkout pairing must not be invented here).
 */
export function supabaseRootAuthRedirect(
  req: NextRequest,
): NextResponse | null {
  if (req.nextUrl.pathname !== "/") return null;

  const authCode = req.nextUrl.searchParams.get("code");
  const tokenHash = req.nextUrl.searchParams.get("token_hash");
  const otpType = req.nextUrl.searchParams.get("type");
  const isUuidCode =
    !!authCode &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      authCode,
    );
  const isOtpHash = !!tokenHash && !!otpType;
  if (!isUuidCode && !isOtpHash) return null;

  const u = req.nextUrl.clone();
  u.pathname = "/auth/callback";
  // Drop any next that was not a real query param (defensive).
  // Only keep next when the inbound URL already had a valid one.
  const nextFromQuery = queryNextForAuthForward(
    req.nextUrl.searchParams.get("next"),
  );
  if (nextFromQuery) {
    u.searchParams.set("next", nextFromQuery);
  } else {
    u.searchParams.delete("next");
  }
  return NextResponse.redirect(u);
}
