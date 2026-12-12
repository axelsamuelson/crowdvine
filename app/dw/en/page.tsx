import type { Metadata } from "next";

import {
  buildHomeMetadata,
  renderHomePage,
} from "@/lib/home/render-home-page";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return buildHomeMetadata("en", { isB2BSite: true });
}

export default function DirtyWineEnglishHome() {
  return renderHomePage("en", { isB2BSite: true });
}
