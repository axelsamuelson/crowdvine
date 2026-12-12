import type { Metadata } from "next";

import {
  buildVinCollectionMetadata,
  renderVinCollectionPage,
} from "@/app/vin/[collection]/page";

export const dynamic = "force-dynamic";

export function generateMetadata(props: {
  params: Promise<{ collection: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  return buildVinCollectionMetadata(props, true);
}

export default function DirtyWineVinCollectionPage(props: {
  params: Promise<{ collection: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderVinCollectionPage(props, true);
}
