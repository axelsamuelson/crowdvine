import type { Metadata } from "next";

import {
  buildGrapesDirectoryMetadata,
  renderGrapesDirectoryPage,
} from "@/lib/i18n/grapes-directory-page";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return buildGrapesDirectoryMetadata("sv");
}

export default async function DruvorPage() {
  return renderGrapesDirectoryPage("sv");
}
