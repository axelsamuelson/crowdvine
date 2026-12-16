import type { Metadata } from "next";

import {
  buildGrapesDirectoryMetadata,
  renderGrapesDirectoryPage,
} from "@/lib/i18n/grapes-directory-page";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return buildGrapesDirectoryMetadata("en");
}

export default async function GrapesPage() {
  return renderGrapesDirectoryPage("en");
}
