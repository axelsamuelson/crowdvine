"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";

import { isDwLayoutSegment } from "@/lib/b2b-site";
import { useDirtywineHost } from "@/lib/b2b-site-client";
import type { MenuBDirectory } from "@/lib/nav/menu-b-types";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import type { HeaderProducerLink } from "@/lib/shop/shop-producer-link";
import { CheckoutMinimalHeader } from "./checkout-minimal-header";
import { DirtyWineHeaderFromHost } from "./dirtywine-header";
import { Header } from "./index";

interface ConditionalHeaderProps {
  popularCollections: HeaderProducerLink[];
  shopMega: { sv: MegaMenuColumn[]; en: MegaMenuColumn[] };
  menuDirectory?: MenuBDirectory | null;
}

function shouldHideHeader(pathname: string, isDirtywineSite: boolean): boolean {
  const isAdminRoute = pathname.startsWith("/admin");
  const isAccessRequestRoute = pathname === "/access-request";
  const isLogInRoute = pathname === "/log-in";
  const isMapTopoRoute = pathname === "/map-topo";
  const isTastingRoute = pathname.startsWith("/tasting");
  const isInvitationRoute =
    pathname.startsWith("/i/") ||
    pathname.startsWith("/ib/") ||
    pathname.startsWith("/b/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/c/");
  // Dirty Wine open sign-up keeps the site header + logo; PACT token signup stays chrome-free.
  const isSignupRoute = pathname === "/signup" && !isDirtywineSite;

  return (
    isTastingRoute ||
    isAdminRoute ||
    isAccessRequestRoute ||
    isLogInRoute ||
    isMapTopoRoute ||
    isInvitationRoute ||
    isSignupRoute
  );
}

export function ConditionalHeader({
  popularCollections,
  shopMega,
  menuDirectory = null,
}: ConditionalHeaderProps) {
  const pathname = usePathname() || "/";
  const segments = useSelectedLayoutSegments();
  const isDirtywineSite = useDirtywineHost();

  // `app/dw` renders DirtyWineHeaderServer. Pathname is rewritten to the
  // public URL by PublicPathnameBridge, so the segment is the SSR signal.
  if (isDwLayoutSegment(segments)) {
    return null;
  }

  const isCheckoutChromeRoute =
    pathname === "/checkout" ||
    pathname === "/en/checkout" ||
    pathname === "/checkout/success" ||
    pathname === "/en/checkout/success" ||
    pathname.startsWith("/checkout/stripe-return") ||
    pathname.startsWith("/en/checkout/stripe-return");

  if (isCheckoutChromeRoute) {
    return <CheckoutMinimalHeader />;
  }

  if (shouldHideHeader(pathname, isDirtywineSite)) {
    return null;
  }

  if (isDirtywineSite) {
    return <DirtyWineHeaderFromHost />;
  }

  return (
    <Header
      popularCollections={popularCollections}
      shopMega={shopMega}
      menuDirectory={menuDirectory}
    />
  );
}
