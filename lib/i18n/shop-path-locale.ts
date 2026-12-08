import type { AppLocale } from "@/lib/i18n/locale";

/** Locale implied by path prefix (/vin, /produkt, /product, about/legal pairs, etc.). */
export function localeFromShopPath(pathname: string): AppLocale | null {
  if (pathname === "/" || pathname === "") return "sv";
  if (pathname === "/en" || pathname.startsWith("/en/")) return "en";
  if (pathname === "/vin" || pathname.startsWith("/vin/")) return "sv";
  if (pathname === "/wine" || pathname.startsWith("/wine/")) return "en";
  if (pathname.startsWith("/produkt/")) return "sv";
  if (pathname.startsWith("/product/")) return "en";
  if (pathname === "/producenter" || pathname.startsWith("/producenter/")) {
    return "sv";
  }
  if (pathname.startsWith("/producent/")) return "sv";
  if (pathname === "/producers" || pathname.startsWith("/producers/")) {
    return "en";
  }
  if (pathname.startsWith("/producer/")) return "en";
  if (pathname === "/guider" || pathname.startsWith("/guider/")) return "sv";
  if (pathname === "/guides" || pathname.startsWith("/guides/")) return "en";
  if (pathname === "/region" || pathname.startsWith("/region/")) return "sv";
  if (pathname === "/regions" || pathname.startsWith("/regions/")) return "en";
  if (pathname === "/om-oss") return "sv";
  if (pathname === "/about") return "en";
  if (pathname === "/vanliga-fragor") return "sv";
  if (pathname === "/faq") return "en";
  if (
    pathname === "/villkor" ||
    pathname === "/integritetspolicy" ||
    pathname === "/cookies"
  ) {
    return "sv";
  }
  if (
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname === "/cookie-policy"
  ) {
    return "en";
  }
  return null;
}
