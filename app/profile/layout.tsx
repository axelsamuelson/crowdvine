import type { Metadata } from "next";

import { withDirtywineDocumentMetadata } from "@/lib/seo/dirtywine-document-metadata";
import { privatePageMetadata } from "@/lib/seo/private-page-metadata";

/** /profile* and /en/profile* (middleware rewrite) — never index. */
export function generateMetadata(): Promise<Metadata> {
  return withDirtywineDocumentMetadata(privatePageMetadata);
}

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
