import { NextResponse } from "next/server";

import { SHIP_TO_COOKIE } from "@/lib/checkout/ship-to-gate";
import { LOCALE_COOKIE } from "@/lib/i18n/locale";
import { localeForShipToCountry } from "@/lib/i18n/locale-for-ship-to";
import { isUiLocalizationEnabled } from "@/lib/localization";
import { normalizeCountryCode } from "@/lib/market/country-registry";
import { getCurrentUser } from "@/lib/supabase-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    countryCode?: string;
  } | null;
  const countryCode = normalizeCountryCode(body?.countryCode);
  if (!countryCode) {
    return NextResponse.json({ error: "Invalid country" }, { status: 400 });
  }

  const host = request.headers.get("host");
  const url = new URL(request.url);
  const syncLocale = isUiLocalizationEnabled(host, url.searchParams);
  const locale = syncLocale ? localeForShipToCountry(countryCode) : null;

  const response = NextResponse.json({
    ok: true,
    countryCode,
    ...(locale ? { locale } : {}),
  });
  response.cookies.set(SHIP_TO_COOKIE, countryCode, {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  // pactwines.com only — dirtywine stays Swedish-only (no locale cookie write).
  if (locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  const user = await getCurrentUser().catch(() => null);
  if (user?.id) {
    try {
      const sb = getSupabaseAdmin();
      const profilePatch: Record<string, string> = {
        ship_to_country_code: countryCode,
      };
      if (locale) {
        profilePatch.preferred_locale = locale;
      }
      await sb.from("profiles").update(profilePatch).eq("id", user.id);
    } catch (error) {
      console.warn("[ship-to] profile:", error);
    }
  }

  return response;
}
