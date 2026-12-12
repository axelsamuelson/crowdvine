"use client";

import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Strip the internal Dirty Wine route prefix so client UI still sees `/vin`. */
export function toPublicPathname(pathname: string): string {
  if (pathname === "/dw" || pathname === "/_dw") return "/";
  if (pathname.startsWith("/_dw/")) return pathname.slice("/_dw".length) || "/";
  if (pathname.startsWith("/dw/")) return pathname.slice("/dw".length) || "/";
  return pathname;
}

export function PublicPathnameBridge({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const publicPath = toPublicPathname(pathname);
  if (publicPath === pathname) return children;

  return (
    <PathnameContext.Provider value={publicPath}>
      {children}
    </PathnameContext.Provider>
  );
}
