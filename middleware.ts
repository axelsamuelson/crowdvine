import { NextRequest, NextResponse } from "next/server";
import { isPlatformAdminProfile } from "@/lib/auth/platform-admin-profile";
import {
  isStaleRefreshTokenError,
  isSupabaseAuthCookieName,
} from "@/lib/auth/session-errors";
import {
  isOpenPlatformBrowseOrCheckoutPath,
  isPublicAppPath,
} from "@/lib/auth/public-paths";
import { isPlatformOpen } from "@/lib/platform-open";
import {
  isDirtywineHost,
  isDirtywineProductionHost,
} from "@/lib/b2b-site";
import { createClient as createSupabaseMiddlewareClient, clearSupabaseAuthCookies } from "@/utils/supabase/middleware";
import {
  WINE_CATEGORY_EN_ALIASES,
  WINE_CATEGORY_SV_ALIASES,
} from "@/lib/wine-categories";
import {
  promoteShopFgrapeQueryToPath,
  promoteShopRegionQueryToPath,
} from "@/lib/shop/filter-navigation";
import { legacyRegionLandingTarget } from "@/lib/wine-regions";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n/locale";
import { redirectLegacyProducerProfilePath } from "@/lib/i18n/locale-path-redirect";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import { GEO_COUNTRY_COOKIE } from "@/lib/analytics/visitor-identity";
import {
  isGuidePath,
  pactGuideRedirectUrl,
} from "@/lib/guides/dirtywine-guide-redirect";
import {
  isLegacyBoxRedirectPath,
  isProducerBoxesPath,
  pactProducerBoxesRedirectUrl,
  resolveProducerBoxesTargetPath,
} from "@/lib/producer-boxes/config";
import {
  isStockholmDeliveryRedirectPath,
  pactStockholmDeliveryRedirectUrl,
} from "@/lib/stockholm-delivery-landing/dirtywine-redirect";
import { shouldRedirectDirtywineNoB2bAccessRequest } from "@/lib/access-request/no-b2b";
import { dirtywineStorefrontRewritePath } from "@/lib/middleware/dirtywine-storefront-rewrite";
import { buildPactRequestHeaders } from "@/lib/middleware/request-headers";

const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** ISO 3166-1 alpha-2 from Vercel; XX = unknown. Session cookie only — no IP. */
function applyGeoCountryCookie(req: NextRequest, res: NextResponse): void {
  const raw = req.headers.get("x-vercel-ip-country");
  if (!raw) return;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX") return;
  const current = req.cookies.get(GEO_COUNTRY_COOKIE)?.value?.toUpperCase();
  if (current === code) return;
  res.cookies.set(GEO_COUNTRY_COOKIE, code, {
    path: "/",
    sameSite: "lax",
    // Session-scoped (no maxAge) — cleared when the browser session ends.
  });
}

function withGeoCountryCookie(
  req: NextRequest,
  res: NextResponse,
): NextResponse {
  applyGeoCountryCookie(req, res);
  return res;
}

function copyResponseCookies(from: NextResponse, to: NextResponse): void {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
}

function rewriteDirtywineStorefront(req: NextRequest): NextResponse | null {
  const rewritten = dirtywineStorefrontRewritePath(req.nextUrl.pathname);
  if (!rewritten) return null;

  const url = req.nextUrl.clone();
  url.pathname = rewritten;
  const res = NextResponse.rewrite(url, {
    request: { headers: buildPactRequestHeaders(req) },
  });

  const pathLocale = localeFromShopPath(req.nextUrl.pathname);
  if (pathLocale) {
    const currentLocale = parseLocaleCookie(
      req.cookies.get(LOCALE_COOKIE)?.value,
    );
    if (currentLocale !== pathLocale) {
      res.cookies.set(LOCALE_COOKIE, pathLocale, {
        path: "/",
        maxAge: LOCALE_COOKIE_MAX_AGE,
        sameSite: "lax",
      });
    }
  }

  return withGeoCountryCookie(req, res);
}

/** Refresh session cookies, then rewrite so Dirty Wine storefront keeps auth. */
async function rewriteDirtywineStorefrontWithSession(
  req: NextRequest,
): Promise<NextResponse | null> {
  if (!dirtywineStorefrontRewritePath(req.nextUrl.pathname)) return null;

  let sessionResponse: NextResponse | null = null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseAnonKey && hasSupabaseAuthCookies(req)) {
    const { supabase, response } = createSupabaseMiddlewareClient(
      req,
      req.nextUrl.pathname,
    );
    const { error: userError } = await supabase.auth.getUser();
    if (userError && isStaleRefreshTokenError(userError)) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        /* ignore — clear cookies below either way */
      }
      clearSupabaseAuthCookies(req, response);
    }
    sessionResponse = response;
  }

  const rewritten = rewriteDirtywineStorefront(req);
  if (!rewritten) return null;
  if (sessionResponse) copyResponseCookies(sessionResponse, rewritten);
  return rewritten;
}

/** True when the request may carry a Supabase session worth refreshing. */
function hasSupabaseAuthCookies(req: NextRequest): boolean {
  return req.cookies
    .getAll()
    .some((cookie) => isSupabaseAuthCookieName(cookie.name));
}

export async function middleware(req: NextRequest) {
  try {
    return await runMiddleware(req);
  } catch (error) {
    console.error("🔴 MIDDLEWARE: Unhandled error:", error);
    return nextWithPathname(req);
  }
}

function nextWithPathname(req: NextRequest): NextResponse {
  const legacyProducerRedirect = redirectLegacyProducerProfilePath(req);
  if (legacyProducerRedirect) return legacyProducerRedirect;

  const pathname = req.nextUrl.pathname;
  const res = NextResponse.next({
    request: { headers: buildPactRequestHeaders(req) },
  });

  const pathLocale = localeFromShopPath(pathname);

  if (pathLocale) {
    const currentLocale = parseLocaleCookie(req.cookies.get(LOCALE_COOKIE)?.value);
    if (currentLocale !== pathLocale) {
      res.cookies.set(LOCALE_COOKIE, pathLocale, {
        path: "/",
        maxAge: LOCALE_COOKIE_MAX_AGE,
        sameSite: "lax",
      });
    }
  }

  // Margaux: ?fpack= shop filters are noindex,follow (force-static pages
  // cannot set this in generateMetadata). Never canonicalize to /vin.
  const isShopRoot =
    pathname === "/vin" ||
    pathname === "/wine" ||
    pathname === "/vin/" ||
    pathname === "/wine/";
  if (isShopRoot && req.nextUrl.searchParams.has("fpack")) {
    res.headers.set("X-Robots-Tag", "noindex, follow");
  }

  return withGeoCountryCookie(req, res);
}

async function runMiddleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Swedish typo/alias for checkout — before membership gate ("Endast för medlemmar").
  // Preserve query string (NextResponse.redirect keeps search on cloned URL).
  if (pathname === "/kassan" || pathname.startsWith("/kassan/")) {
    const u = req.nextUrl.clone();
    u.pathname =
      pathname === "/kassan"
        ? "/checkout"
        : `/checkout${pathname.slice("/kassan".length)}`;
    return NextResponse.redirect(u, 308);
  }

  // Supabase auth sometimes lands on Site URL (/) when Redirect URL allow-list
  // rejects emailRedirectTo. Forward PKCE `code` or OTP `token_hash` to callback.
  if (pathname === "/") {
    const authCode = req.nextUrl.searchParams.get("code");
    const tokenHash = req.nextUrl.searchParams.get("token_hash");
    const otpType = req.nextUrl.searchParams.get("type");
    const isUuidCode =
      !!authCode &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        authCode,
      );
    const isOtpHash = !!tokenHash && !!otpType;

    if (isUuidCode || isOtpHash) {
      const u = req.nextUrl.clone();
      u.pathname = "/auth/callback";
      const nextFromQuery = req.nextUrl.searchParams.get("next");
      const nextFromCookie = req.cookies.get("cv_auth_next")?.value;
      if (!u.searchParams.get("next")) {
        const next =
          (nextFromQuery && nextFromQuery.startsWith("/")
            ? nextFromQuery
            : null) ||
          (nextFromCookie && nextFromCookie.startsWith("/")
            ? nextFromCookie
            : null) ||
          "/checkout";
        u.searchParams.set("next", next);
      }
      return NextResponse.redirect(u);
    }
  }

  const host = req.headers.get("host");
  const onDirtywineSite = isDirtywineHost(host, req.nextUrl.searchParams);

  // `/dw` is the filesystem target of the internal `/_dw` rewrite. Never public.
  if (pathname === "/dw" || pathname.startsWith("/dw/")) {
    return new NextResponse(null, { status: 404 });
  }
  if (
    !onDirtywineSite &&
    (pathname === "/_dw" || pathname.startsWith("/_dw/"))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  // Dirty Wine is open: retire /access-request?reason=no_b2b (stale invite/pact CTA).
  // Same-host 308 to `/`. pactwines.com and other reasons are unchanged.
  if (
    shouldRedirectDirtywineNoB2bAccessRequest({
      pathname,
      reason: req.nextUrl.searchParams.get("reason"),
      host,
    })
  ) {
    const home = req.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return NextResponse.redirect(home, 308);
  }

  // Guides are PACT-owned — never serve them on dirtywine.se (301 to pact).
  if (isDirtywineProductionHost(host) && isGuidePath(pathname)) {
    return NextResponse.redirect(
      pactGuideRedirectUrl(pathname, req.nextUrl.search),
      301,
    );
  }

  // Producer-box landings + legacy box URLs → pactwines.com (one hop).
  if (
    isDirtywineProductionHost(host) &&
    (isProducerBoxesPath(pathname) || isLegacyBoxRedirectPath(pathname))
  ) {
    return NextResponse.redirect(
      pactProducerBoxesRedirectUrl(pathname, req.nextUrl.search),
      301,
    );
  }

  if (
    isDirtywineProductionHost(host) &&
    isStockholmDeliveryRedirectPath(pathname)
  ) {
    return NextResponse.redirect(
      pactStockholmDeliveryRedirectUrl(pathname, req.nextUrl.search),
      301,
    );
  }

  if (onDirtywineSite) {
    if (pathname === "/robots.txt") {
      const u = req.nextUrl.clone();
      u.pathname = "/robots-b2b";
      return NextResponse.rewrite(u);
    }
    if (pathname === "/sitemap.xml") {
      const u = req.nextUrl.clone();
      u.pathname = "/sitemap-b2b";
      return NextResponse.rewrite(u);
    }
  }

  // pactwines.com: sitemap och robots ska alltid vara tillgängliga för crawlers utan auth
  if (pathname === "/sitemap.xml" || pathname === "/robots.txt") {
    return nextWithPathname(req);
  }

  if (pathname === "/wine-search" || pathname.startsWith("/wine-search/")) {
    const u = req.nextUrl.clone();
    u.pathname = "/admin/wine-search";
    return NextResponse.redirect(u);
  }

  const wineLegacyRedirect = redirectLegacyWineCategorySlug(req, pathname);
  if (wineLegacyRedirect) return wineLegacyRedirect;

  const wineAliasRedirect = redirectWineCategoryAlias(req, pathname);
  if (wineAliasRedirect) return wineAliasRedirect;

  // English URL prefixes: keep /en/… in the browser (locale cookie + pathLocale)
  // while serving the shared App Router trees (no app/en/* except homepage).
  if (
    pathname === "/en/checkout" ||
    pathname.startsWith("/en/checkout/") ||
    pathname === "/en/profile" ||
    pathname.startsWith("/en/profile/")
  ) {
    const u = req.nextUrl.clone();
    u.pathname = pathname.replace(/^\/en/, "") || "/";
    const rewriteHeaders = new Headers(req.headers);
    rewriteHeaders.set("x-pathname", pathname);
    rewriteHeaders.set("x-search", req.nextUrl.search);
    rewriteHeaders.set("x-pact-locale", "en");
    const res = NextResponse.rewrite(u, {
      request: { headers: rewriteHeaders },
    });
    const currentLocale = parseLocaleCookie(
      req.cookies.get(LOCALE_COOKIE)?.value,
    );
    if (currentLocale !== "en") {
      res.cookies.set(LOCALE_COOKIE, "en", {
        path: "/",
        maxAge: LOCALE_COOKIE_MAX_AGE,
        sameSite: "lax",
      });
    }
    return withGeoCountryCookie(req, res);
  }

  // /shop → /vin redirects (301 permanent)
  if (pathname === "/shop") {
    const u = req.nextUrl.clone();
    u.pathname = "/vin";
    return NextResponse.redirect(u, 301);
  }

  if (pathname.startsWith("/shop/")) {
    const u = req.nextUrl.clone();
    u.pathname = pathname.replace("/shop/", "/vin/");
    return NextResponse.redirect(u, 301);
  }

  // Legacy box shop URLs → producer-boxes landing (one hop, same host on pact).
  if (isLegacyBoxRedirectPath(pathname)) {
    const target = resolveProducerBoxesTargetPath(pathname);
    if (target) {
      const u = req.nextUrl.clone();
      u.pathname = target;
      return NextResponse.redirect(u, 301);
    }
  }

  const legacyGrapeRedirect = redirectLegacyShopGrapeFilter(req, pathname);
  if (legacyGrapeRedirect) return legacyGrapeRedirect;

  const legacyRegionRedirect = redirectLegacyShopRegionFilter(req, pathname);
  if (legacyRegionRedirect) return legacyRegionRedirect;

  const legacyRegionLanding = redirectLegacyRegionLanding(req, pathname);
  if (legacyRegionLanding) return legacyRegionLanding;

  const badSearchRedirect = redirectInvalidShopSearchQuery(req, pathname);
  if (badSearchRedirect) return badSearchRedirect;

  // After Dirty Wine robots/sitemap rewrites, guide 301s, and URL-normalizing
  // redirects. Public URL stays the same; the page renders from `/dw`.
  // Refresh Supabase session first so auth cookies land on the rewrite response.
  if (onDirtywineSite) {
    const rewritten = await rewriteDirtywineStorefrontWithSession(req);
    if (rewritten) return rewritten;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("⚠️ MIDDLEWARE: Missing Supabase env vars, skipping auth");
    return nextWithPathname(req);
  }

  const platformOpen = isPlatformOpen();
  const isPublic = isPublicAppPath(pathname, { platformOpen });

  // OAuth discovery (RFC 8414, RFC 9728) and MCP API — bypass Supabase session / membership gate.
  // /.well-known/* includes oauth-authorization-server and oauth-protected-resource/...
  // /api/* includes /api/mcp and /api/mcp/messages.
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/.well-known/") ||
    pathname === "/icon" ||
    pathname.startsWith("/icon?") ||
    pathname === "/apple-icon" ||
    pathname.startsWith("/apple-icon?") ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico|json|geojson)$/)
  )
    return nextWithPathname(req);

  // Public browse with no session cookies: skip auth.getUser() network RTT.
  // Logged-in visitors still hit getUser below so cookies can refresh / stale
  // refresh tokens can be cleared.
  if (isPublic && !hasSupabaseAuthCookies(req)) {
    return nextWithPathname(req);
  }

  const { supabase, response: res } = createSupabaseMiddlewareClient(
    req,
    pathname,
  );

  let user: Awaited<
    ReturnType<typeof supabase.auth.getUser>
  >["data"]["user"] = null;
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) {
    if (isStaleRefreshTokenError(userError)) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        /* ignore — clear cookies below either way */
      }
      clearSupabaseAuthCookies(req, res);
      return withGeoCountryCookie(req, res);
    }
    console.warn("MIDDLEWARE: auth.getUser failed:", userError.message);
  } else {
    user = userData.user;
  }

  // Public routes: allow through (after optional stale-session cleanup above).
  if (isPublic) {
    return withGeoCountryCookie(req, res);
  }

    // /admin-auth must NOT match — otherwise login redirects to itself (404/loop).
    const isAdminPath =
      pathname === "/admin" || pathname.startsWith("/admin/");

    // dirtywine.se / localhost ?b2b=1: no login required – allow access without auth
    if (onDirtywineSite && !isAdminPath) {
      console.log("✅ MIDDLEWARE: Dirty Wine site – allowing without login:", pathname);
      return withGeoCountryCookie(req, res);
    }

    // /admin requires a Supabase session. Role is checked again in getCurrentAdmin().
    if (isAdminPath) {
      if (!user) {
        console.log("🚫 MIDDLEWARE: /admin — no valid platform admin session");
        return NextResponse.redirect(new URL("/admin-auth/login", req.url));
      }
      const { data: adminProfile } = await supabase
        .from("profiles")
        .select("role, roles")
        .eq("id", user.id)
        .maybeSingle();
      if (!isPlatformAdminProfile(adminProfile)) {
        console.log(
          "🚫 MIDDLEWARE: /admin denied — session user is not platform admin",
        );
        return NextResponse.redirect(new URL("/", req.url));
      }
      return withGeoCountryCookie(req, res);
    }

    // pactwines.com / localhost (default): require login
    // PLATFORM_OPEN: browse + checkout already treated as public above; other
    // gated paths still require auth. Unauthenticated users never reach here
    // for /checkout when PLATFORM_OPEN (isPublic includes it).
    if (!user) {
      console.log(
        "🚫 MIDDLEWARE: No user found, redirecting to access-request",
      );
      const ask = new URL("/access-request", req.url);
      ask.searchParams.set("redirectedFrom", pathname);
      return NextResponse.redirect(ask);
    }

    // Check membership level for access control
    const { data: membership } = await supabase
      .from("user_memberships")
      .select("level")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, roles, portal_access")
      .eq("id", user.id)
      .maybeSingle();

    const isPlatformAdmin = isPlatformAdminProfile(profile);

    console.log("🔍 MIDDLEWARE: User membership check:", {
      userId: user.id,
      userEmail: user.email,
      pathname,
      membershipLevel: membership?.level,
      profileRole: profile?.role,
      platformOpen,
    });

    // PLATFORM_OPEN: skip membership-level gate for browse and checkout paths
    const skipMembershipGate =
      platformOpen && isOpenPlatformBrowseOrCheckoutPath(pathname);

    // Redirect requesters to access-pending page (unless they're already there)
    // Producers/admins should not be blocked by membership gating.
    if (
      !skipMembershipGate &&
      membership?.level === "requester" &&
      profile?.role !== "producer" &&
      !isPlatformAdmin &&
      !pathname.startsWith("/access-pending")
    ) {
      console.log(
        "🚫 MIDDLEWARE: Requester level, redirecting to access-pending",
      );
      const pending = new URL("/access-pending", req.url);
      return NextResponse.redirect(pending);
    }

    // If no membership exists, redirect to access-request
    // Producers/admins should not be blocked by membership gating.
    if (
      !skipMembershipGate &&
      !membership &&
      profile?.role !== "producer" &&
      !isPlatformAdmin
    ) {
      console.log(
        "🚫 MIDDLEWARE: No membership found, redirecting to access-request",
      );
      const ask = new URL("/access-request", req.url);
      ask.searchParams.set("redirectedFrom", pathname);
      return NextResponse.redirect(ask);
    }

  console.log(
    "✅ MIDDLEWARE: Access granted, allowing request to:",
    pathname,
  );

  return withGeoCountryCookie(req, res);
}

/** Legacy ?fgrape= query on main shop → grape PLP (301); keep other filters. */
function redirectLegacyShopGrapeFilter(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  if (pathname !== "/vin" && pathname !== "/wine") return null;

  const fgrape = req.nextUrl.searchParams.get("fgrape");
  if (!fgrape?.trim()) return null;

  const promoted = promoteShopFgrapeQueryToPath(
    `${pathname}${req.nextUrl.search}`,
  );
  if (promoted === `${pathname}${req.nextUrl.search}`) return null;

  const u = req.nextUrl.clone();
  const qIndex = promoted.indexOf("?");
  u.pathname = qIndex >= 0 ? promoted.slice(0, qIndex) : promoted;
  u.search = qIndex >= 0 ? promoted.slice(qIndex) : "";
  return NextResponse.redirect(u, 301);
}

/** Google sometimes crawls the literal SearchAction placeholder as a URL. */
function redirectInvalidShopSearchQuery(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  if (pathname !== "/vin" && pathname !== "/wine") return null;

  const q = req.nextUrl.searchParams.get("q");
  if (!q?.includes("{search_term_string}")) return null;

  const u = req.nextUrl.clone();
  u.search = "";
  return NextResponse.redirect(u, 301);
}

/** Lone `?region=` on the shop root → the region PLP. Other params stay noindex. */
function redirectLegacyShopRegionFilter(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  if (pathname !== "/vin" && pathname !== "/wine") return null;
  if (!req.nextUrl.searchParams.get("region")?.trim()) return null;

  const promoted = promoteShopRegionQueryToPath(
    `${pathname}${req.nextUrl.search}`,
  );
  if (promoted === `${pathname}${req.nextUrl.search}`) return null;

  const u = req.nextUrl.clone();
  const qIndex = promoted.indexOf("?");
  u.pathname = qIndex >= 0 ? promoted.slice(0, qIndex) : promoted;
  u.search = qIndex >= 0 ? promoted.slice(qIndex) : "";
  return NextResponse.redirect(u, 301);
}

/** Retired `/region/{slug}` and `/regions/{slug}` landings. */
function redirectLegacyRegionLanding(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  const target = legacyRegionLandingTarget(pathname);
  if (!target) return null;
  const u = req.nextUrl.clone();
  u.pathname = target;
  return NextResponse.redirect(u, 301);
}

/** Legacy color hubs and natural farming hubs → natural default (one hop, 301). */
const LEGACY_WINE_CATEGORY_REDIRECTS_EN: Record<string, string> = {
  "red-wine": "/wine/red-natural-wine",
  "white-wine": "/wine/white-natural-wine",
  "orange-wine": "/wine/orange-natural-wine",
  "rose-wine": "/wine/rose-natural-wine",
  "natural-wine": "/wine",
  "direct-import-wine": "/wine",
  "natural-wine-languedoc": "/wine/languedoc-natural-wine",
  "red-natural-wine-languedoc": "/wine/red-natural-wine",
  "white-natural-wine-languedoc": "/wine/white-natural-wine",
  "orange-natural-wine-languedoc": "/wine/orange-natural-wine",
  "natural-wine-france": "/wine",
  "natural-wine-delivery-stockholm": "/guides/natural-wine-home-delivery",
  carignan: "/wine/carignan-natural-wine",
};

const LEGACY_WINE_CATEGORY_REDIRECTS_SV: Record<string, string> = {
  "rott-vin": "/vin/rott-naturvin",
  "vitt-vin": "/vin/vitt-naturvin",
  "orange-vin": "/vin/orange-naturvin",
  "rose-vin": "/vin/rose-naturvin",
  naturvin: "/vin",
  "direktimport-vin": "/vin",
  "rott-naturvin-languedoc": "/vin/rott-naturvin",
  "vitt-naturvin-languedoc": "/vin/vitt-naturvin",
  "orange-naturvin-languedoc": "/vin/orange-naturvin",
  "naturvin-frankrike": "/vin",
  "naturvin-hemleverans-stockholm": "/guider/hemleverans-av-naturvin",
  carignan: "/vin/carignan-naturvin",
};

function redirectLegacyWineCategorySlug(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  if (pathname.startsWith("/wine/")) {
    const slug = pathname.slice("/wine/".length).split("/")[0] ?? "";
    const target = LEGACY_WINE_CATEGORY_REDIRECTS_EN[slug];
    if (target) {
      const u = req.nextUrl.clone();
      u.pathname = target;
      return NextResponse.redirect(u, 301);
    }
  }

  if (pathname.startsWith("/vin/")) {
    const slug = pathname.slice("/vin/".length).split("/")[0] ?? "";
    const target = LEGACY_WINE_CATEGORY_REDIRECTS_SV[slug];
    if (target) {
      const u = req.nextUrl.clone();
      u.pathname = target;
      return NextResponse.redirect(u, 301);
    }
  }

  return null;
}

function redirectWineCategoryAlias(
  req: NextRequest,
  pathname: string,
): NextResponse | null {
  if (pathname.startsWith("/wine/")) {
    const slug = pathname.slice("/wine/".length).split("/")[0] ?? "";
    const target = WINE_CATEGORY_EN_ALIASES[slug];
    if (target) {
      const u = req.nextUrl.clone();
      u.pathname = `/wine/${target}`;
      return NextResponse.redirect(u, 308);
    }
  }

  if (pathname.startsWith("/vin/")) {
    const slug = pathname.slice("/vin/".length).split("/")[0] ?? "";
    const target = WINE_CATEGORY_SV_ALIASES[slug];
    if (target) {
      const u = req.nextUrl.clone();
      u.pathname = `/vin/${target}`;
      return NextResponse.redirect(u, 308);
    }
  }

  return null;
}

export const config = {
  matcher: [
    "/((?!api/stripe/webhook|_next/static|_next/image|favicon.ico|images|public).*)",
  ],
};
