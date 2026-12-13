import type { Metadata } from "next";

import {
  buildProducersDirectoryMetadata,
  renderProducersDirectoryPage,
} from "@/lib/i18n/producers-directory-page";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return buildProducersDirectoryMetadata("en", true);
}

export default function DirtyWineProducersPage() {
  return renderProducersDirectoryPage("en", true);
}
