"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  /** Stable key so the same logical element fires once per mount. */
  onceKey: string;
  onVisible: () => void;
  children: ReactNode;
  className?: string;
  /** Fraction of element (or viewport, for tall targets) that must be visible (0–1). */
  threshold?: number;
};

const firedKeys = new Set<string>();

/** Dense steps so tall elements still get IO callbacks before ratio can hit threshold. */
const OBSERVER_RATIO_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1] as const;

export function observerThresholdsFor(threshold: number): number[] {
  const t = Math.min(1, Math.max(0, threshold));
  return Array.from(new Set([...OBSERVER_RATIO_STEPS, t])).sort((a, b) => a - b);
}

type VisibleOnceEntry = {
  isIntersecting: boolean;
  intersectionRatio: number;
  intersectionRect?: { height: number } | null;
  boundingClientRect?: { height: number } | null;
  rootBounds?: { height: number } | null;
};

/**
 * True when enough of the target is visible.
 * For short targets: intersectionRatio >= threshold (classic IO).
 * For targets taller than the root: also accept when visible height covers
 * `threshold * min(targetH, rootH)` — otherwise a tall column can never fire.
 */
export function isVisibleOnceHit(
  entry: VisibleOnceEntry,
  threshold: number,
  rootFallbackHeight = 0,
): boolean {
  if (!entry.isIntersecting) return false;
  if (entry.intersectionRatio >= threshold) return true;

  const visibleH = entry.intersectionRect?.height ?? 0;
  const targetH = entry.boundingClientRect?.height ?? 0;
  const rootH = entry.rootBounds?.height || rootFallbackHeight;
  if (targetH > 0 && rootH > 0) {
    return visibleH >= threshold * Math.min(targetH, rootH);
  }
  return false;
}

/**
 * Fires `onVisible` once the child enters the viewport (IntersectionObserver).
 * Dedupes by `onceKey` for the lifetime of the tab (module Set + ref).
 */
export function VisibleOnceTracker({
  onceKey,
  onVisible,
  children,
  className,
  threshold = 0.4,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const calledRef = useRef(false);

  useEffect(() => {
    if (calledRef.current || firedKeys.has(onceKey)) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const obs = new IntersectionObserver(
      (entries) => {
        const rootFallback =
          typeof window !== "undefined" ? window.innerHeight : 0;
        const hit = entries.some((e) =>
          isVisibleOnceHit(e, threshold, rootFallback),
        );
        if (!hit || calledRef.current || firedKeys.has(onceKey)) return;
        calledRef.current = true;
        firedKeys.add(onceKey);
        obs.disconnect();
        onVisible();
      },
      { threshold: observerThresholdsFor(threshold) },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [onceKey, onVisible, threshold]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
