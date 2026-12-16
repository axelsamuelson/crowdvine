"use client";

import { useEffect, useState } from "react";

import type { MenuBDirectory } from "@/lib/nav/menu-b-types";

let cached: MenuBDirectory | null = null;
let inflight: Promise<MenuBDirectory | null> | null = null;

function loadMenuDirectory(): Promise<MenuBDirectory | null> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = fetch("/api/menu-directory")
      .then((res) => (res.ok ? (res.json() as Promise<MenuBDirectory>) : null))
      .then((data) => {
        cached = data;
        return data;
      })
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/**
 * Loads the A–Ö lists only once `enabled` is true, i.e. after the user opened
 * the panel. Must never be enabled on mount, hover or prefetch: anything fetched
 * without a user action ends up in the DOM Google renders.
 */
export function useMenuDirectory(enabled: boolean): {
  directory: MenuBDirectory | null;
  loading: boolean;
  failed: boolean;
} {
  const [directory, setDirectory] = useState<MenuBDirectory | null>(cached);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || directory) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    loadMenuDirectory().then((data) => {
      if (!active) return;
      setDirectory(data);
      setFailed(data == null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [enabled, directory]);

  return { directory, loading, failed };
}
