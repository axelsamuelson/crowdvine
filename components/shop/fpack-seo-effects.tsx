"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { PDP_PACKING_SOURCE_QUERY } from "@/lib/pdp/six-pack-source";

const ROBOTS_META_ATTR = "data-fpack-robots";
const CANONICAL_REMOVED_ATTR = "data-fpack-canonical-removed";

/**
 * Force-static /vin and /wine cannot read ?fpack in generateMetadata.
 * When fpack is present: inject robots noindex,follow and strip canonical
 * so the filtered URL is not treated as the clean shop page (Margaux).
 */
export function FpackSeoEffects() {
  const searchParams = useSearchParams();
  const fpack = searchParams.get(PDP_PACKING_SOURCE_QUERY)?.trim() ?? "";

  useEffect(() => {
    if (!fpack) {
      document
        .querySelectorAll(`meta[${ROBOTS_META_ATTR}]`)
        .forEach((el) => el.remove());
      document
        .querySelectorAll(`link[rel="canonical"][${CANONICAL_REMOVED_ATTR}]`)
        .forEach((el) => {
          el.removeAttribute(CANONICAL_REMOVED_ATTR);
          // Cannot restore prior href reliably; leaving stripped is only for fpack.
        });
      return;
    }

    let robots = document.querySelector(
      `meta[name="robots"][${ROBOTS_META_ATTR}]`,
    ) as HTMLMetaElement | null;
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      robots.setAttribute(ROBOTS_META_ATTR, "1");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", "noindex, follow");

    document.querySelectorAll('link[rel="canonical"]').forEach((el) => {
      el.setAttribute(CANONICAL_REMOVED_ATTR, "1");
      el.remove();
    });
  }, [fpack]);

  if (!fpack) return null;

  // SSR/hydration-friendly hint for crawlers that execute little JS.
  return (
    <meta
      name="robots"
      content="noindex, follow"
      data-fpack-robots="1"
    />
  );
}
