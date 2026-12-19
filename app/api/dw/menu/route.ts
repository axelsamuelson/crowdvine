import { NextResponse } from "next/server";

import { isDirtywineHost } from "@/lib/b2b-site";
import type { AppLocale } from "@/lib/i18n/locale";
import { getDirtyWineMenu } from "@/lib/nav/dirtywine-menu";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function requestHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host");
  const host = (forwarded ?? request.headers.get("host") ?? "").split(",")[0]?.trim();
  return host || null;
}

function requestLocale(request: Request): AppLocale {
  const locale = new URL(request.url).searchParams.get("locale");
  return locale === "en" ? "en" : "sv";
}

/** Live Dirty Wine menu. 404 on pactwines.com. Never cached. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = requestHost(request);
  if (!isDirtywineHost(host, url.searchParams)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const menu = await getDirtyWineMenu(requestLocale(request));
  return NextResponse.json(menu, {
    headers: { "Cache-Control": "no-store" },
  });
}
