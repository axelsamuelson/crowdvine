import type { Metadata } from "next";

import { DirtyWineHeaderServer } from "@/components/layout/header/dirtywine-header-server";
import { B2BModeProvider } from "@/lib/context/b2b-mode-context";
import {
  buildRootTwitterMetadata,
  defaultOpenGraphImages,
} from "@/lib/seo/default-social";
import { DIRTY_WINE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const config = DIRTY_WINE_CONFIG;
  return {
    metadataBase: new URL(config.baseUrl),
    title: {
      default: config.defaultTitle,
      template: `%s | ${config.siteName}`,
    },
    description: config.defaultDescription,
    openGraph: {
      siteName: config.siteName,
      title: config.defaultTitle,
      description: config.defaultDescription,
      locale: "sv_SE",
      type: "website",
      images: defaultOpenGraphImages({
        siteName: config.siteName,
        locale: "sv",
      }),
    },
    twitter: buildRootTwitterMetadata(config.siteName, config.twitterHandle),
  };
}

export default function DirtyWineLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <B2BModeProvider isB2B>
      <DirtyWineHeaderServer />
      {children}
    </B2BModeProvider>
  );
}
