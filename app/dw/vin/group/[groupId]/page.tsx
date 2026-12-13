import type { Metadata } from "next";

import { renderProducerGroupPage } from "@/app/vin/group/[groupId]/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Producer group",
  robots: { index: false, follow: true },
};

export default function DirtyWineProducerGroupPage(props: {
  params: Promise<{ groupId: string }>;
}) {
  return renderProducerGroupPage(props, true);
}
