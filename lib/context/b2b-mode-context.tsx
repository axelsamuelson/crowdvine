"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useDirtywineHost } from "@/lib/b2b-site-client";

/**
 * Host-derived B2B / Dirty Wine hint.
 * Root layout stays request-free for ISR (`isB2B={false}`); this provider
 * hydrates from `window.location` so Dirty Wine chrome/prices work without
 * `headers()` in the shared shell.
 */
const B2BModeServerHintContext = createContext<boolean>(false);

export function B2BModeProvider({
  isB2B,
  children,
}: {
  isB2B: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const hostDirty = useDirtywineHost();
  // Re-read the host when the public path changes (localhost ?b2b=1).
  void pathname;
  const resolved = isB2B || hostDirty;

  return (
    <B2BModeServerHintContext.Provider value={resolved}>
      {children}
    </B2BModeServerHintContext.Provider>
  );
}

export function useB2BModeServerHint(): boolean {
  return useContext(B2BModeServerHintContext);
}