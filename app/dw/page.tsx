import type { Metadata } from "next";

import {
  buildHomeMetadata,
  renderHomePage,
} from "@/lib/home/render-home-page";

/** Separate ISR cache from pactwines.com `/` (middleware rewrite from dirtywine.se). */
export const dynamic = "force-static";
export const revalidate = 600;

export function generateMetadata(): Promise<Metadata> {
  return buildHomeMetadata("sv", { isB2BSite: true });
}

export default function DirtyWineHome() {
  return renderHomePage("sv", { isB2BSite: true });
}
