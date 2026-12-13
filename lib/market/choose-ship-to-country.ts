import { LOCALE_COOKIE, type AppLocale } from "@/lib/i18n/locale";
import { isUiLocalizationEnabledClient } from "@/lib/localization";
import { navigationAfterShipToCountryChange } from "@/lib/market/ship-to-locale-navigation";
import { saveShipToScrollPosition } from "@/lib/market/ship-to-scroll";

function setLocaleCookie(locale: AppLocale) {
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `${LOCALE_COOKIE}=${locale};path=/;max-age=${maxAge};SameSite=Lax`;
}

/**
 * Persist Ship-to, then (on pactwines only) sync language from the country
 * and navigate to the matching localized path when one exists.
 * Dirtywine keeps Swedish and only reloads.
 */
export async function chooseShipToCountry(
  countryCode: string,
  pathname?: string | null,
): Promise<void> {
  const res = await fetch("/api/ship-to", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ countryCode }),
  });

  if (!res.ok) {
    window.location.reload();
    return;
  }

  const syncLocale = isUiLocalizationEnabledClient();
  if (!syncLocale) {
    window.location.reload();
    return;
  }

  const path =
    pathname ??
    (typeof window !== "undefined" ? window.location.pathname : "/");
  const search =
    typeof window !== "undefined" ? window.location.search : "";
  const hash = typeof window !== "undefined" ? window.location.hash : "";
  const { locale, href } = navigationAfterShipToCountryChange(
    path,
    countryCode,
  );

  setLocaleCookie(locale);

  // Best-effort for signed-in users; guests get 401 and keep the cookie.
  void fetch("/api/user/preferred-locale", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locale }),
    keepalive: true,
  }).catch(() => {});

  saveShipToScrollPosition();

  if (href) {
    // replace (not assign) so SE→NO→SE does not leave a wrong-locale history entry.
    window.location.replace(`${href}${search}${hash}`);
    return;
  }

  window.location.reload();
}
