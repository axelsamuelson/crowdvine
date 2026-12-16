import { NextResponse } from "next/server";

import { getMenuBDirectory } from "@/lib/nav/menu-b-directory";
import { isGrapeEntryIndexable } from "@/lib/seo/grape-indexability";

export const revalidate = 3600;

/**
 * A–Ö producer and grape lists for the header menu. Fetched by the client only
 * when the user opens "Alla producenter" / "Alla druvor", never on page load.
 * Only indexable grape pages are listed (the menu never links to noindex pages).
 */
export async function GET() {
  const directory = await getMenuBDirectory();
  const body = {
    ...directory,
    grapes: directory.grapes.filter(isGrapeEntryIndexable),
  };
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
