"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ADMIN_NAV_HIDDEN_KEY,
  readLocalStorageFlag,
  writeLocalStorageFlag,
} from "@/lib/admin/panel-visibility";

type AdminNavVisibilityContextValue = {
  /** Resolved after mount; false until then (SSR-safe). */
  navHidden: boolean;
  /** True once localStorage has been read. */
  ready: boolean;
  setNavHidden: (hidden: boolean) => void;
  toggleNavHidden: () => void;
};

const AdminNavVisibilityContext =
  createContext<AdminNavVisibilityContextValue | null>(null);

export function AdminNavVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [navHidden, setNavHiddenState] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setNavHiddenState(readLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY));
    setReady(true);
  }, []);

  const setNavHidden = useCallback((hidden: boolean) => {
    setNavHiddenState(hidden);
    writeLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY, hidden);
  }, []);

  const toggleNavHidden = useCallback(() => {
    setNavHiddenState((prev) => {
      const next = !prev;
      writeLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ navHidden, ready, setNavHidden, toggleNavHidden }),
    [navHidden, ready, setNavHidden, toggleNavHidden],
  );

  return (
    <AdminNavVisibilityContext.Provider value={value}>
      {children}
    </AdminNavVisibilityContext.Provider>
  );
}

export function useAdminNavVisibility(): AdminNavVisibilityContextValue {
  const ctx = useContext(AdminNavVisibilityContext);
  if (!ctx) {
    return {
      navHidden: false,
      ready: true,
      setNavHidden: () => {},
      toggleNavHidden: () => {},
    };
  }
  return ctx;
}
