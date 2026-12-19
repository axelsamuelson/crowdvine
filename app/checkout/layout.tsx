import type { Metadata } from "next";

import { CheckoutOverlayGuard } from "./checkout-overlay-guard";
import { withDirtywineDocumentMetadata } from "@/lib/seo/dirtywine-document-metadata";
import { privatePageMetadata } from "@/lib/seo/private-page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return withDirtywineDocumentMetadata(privatePageMetadata);
}

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <CheckoutOverlayGuard />
      {children}
    </>
  );
}
