import type { Metadata } from "next";

import {
  buildHomeMetadata,
  renderHomePage,
} from "@/lib/home/render-home-page";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return buildHomeMetadata("sv", { isB2BSite: true });
}

export default function DirtyWineHome() {
  return renderHomePage("sv", { isB2BSite: true });
}
