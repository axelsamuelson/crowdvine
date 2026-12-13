import type { Metadata } from "next";

import {
  buildProducersDirectoryMetadata,
  renderProducersDirectoryPage,
} from "@/lib/i18n/producers-directory-page";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return buildProducersDirectoryMetadata("sv", true);
}

export default function DirtyWineProducenterPage() {
  return renderProducersDirectoryPage("sv", true);
}
