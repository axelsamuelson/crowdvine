"use client";

import { useSyncExternalStore } from "react";

import { isDirtywineHost } from "@/lib/b2b-site";

function subscribe(): () => void {
  return () => {};
}

/** Host is read during render, before paint, not in an effect. */
function snapshot(): boolean {
  return isDirtywineHost(
    window.location.hostname,
    new URLSearchParams(window.location.search),
  );
}

export function useDirtywineHost(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
