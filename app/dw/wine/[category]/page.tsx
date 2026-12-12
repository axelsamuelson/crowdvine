import type { Metadata } from "next";

import {
  buildWineCategoryMetadata,
  renderWineCategoryPage,
} from "@/app/wine/[category]/page";

export const dynamic = "force-dynamic";

export function generateMetadata(props: {
  params: Promise<{ category: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  return buildWineCategoryMetadata(props, true);
}

export default function DirtyWineWineCategoryPage(props: {
  params: Promise<{ category: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderWineCategoryPage(props, true);
}
