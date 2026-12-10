const STOREFRONT_PREFIXES = [
  "/en",
  "/vin",
  "/wine",
  "/produkt",
  "/product",
  "/producenter",
  "/producers",
] as const;

/** Public storefront path → internal `/_dw` path. Null when the path is not a product surface. */
export function dirtywineStorefrontRewritePath(pathname: string): string | null {
  if (
    pathname === "/_dw" ||
    pathname.startsWith("/_dw/") ||
    pathname === "/dw" ||
    pathname.startsWith("/dw/")
  ) {
    return null;
  }

  if (pathname === "/") return "/_dw";

  for (const prefix of STOREFRONT_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return `/_dw${pathname}`;
    }
  }

  return null;
}
