import { withDirtywineDocumentMetadata } from "@/lib/seo/dirtywine-document-metadata";
import { privatePageMetadata } from "@/lib/seo/private-page-metadata";

export function generateMetadata() {
  return withDirtywineDocumentMetadata({
    ...privatePageMetadata,
    title: "Log in",
  });
}

export default function LogInLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
