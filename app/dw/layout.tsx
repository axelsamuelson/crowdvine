import type { ReactNode } from "react";

import { B2BModeProvider } from "@/lib/context/b2b-mode-context";

/**
 * Internal Dirty Wine ISR shell (rewrite targets from middleware).
 * Nested provider so product cards/stock badges SSR with B2B mode before
 * the root layout's host-hydration effect runs. Header still hydrates via
 * the root provider (browser host).
 */
export default function DirtyWineInternalLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <B2BModeProvider isB2B={true}>{children}</B2BModeProvider>;
}
