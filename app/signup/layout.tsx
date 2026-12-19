import { withDirtywineDocumentMetadata } from "@/lib/seo/dirtywine-document-metadata";
import { privatePageMetadata } from "@/lib/seo/private-page-metadata";

export function generateMetadata() {
  return withDirtywineDocumentMetadata({
    ...privatePageMetadata,
    title: "Sign up",
  });
}

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
