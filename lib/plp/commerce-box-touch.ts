/**
 * PLP commerce-box pointer helpers.
 *
 * Mobile / touch: never intercept the first tap — the product card navigates
 * straight to the PDP. Desktop (hover:hover + pointer:fine) still shows the
 * white commerce box via CSS :hover / :focus-within only.
 *
 * Real phones can disagree about (hover: none) vs (pointer: coarse). Detection
 * still gates on either, plus an explicit "seen a touch" latch, for callers
 * that need to know they are on a touch UI.
 */

export type MatchMediaFn = (query: string) => { matches: boolean };

export function isPlpTouchUi(
  media: MatchMediaFn = (q) => window.matchMedia(q),
  touchSeen = false,
): boolean {
  if (touchSeen) return true;
  try {
    return media("(hover: none)").matches || media("(pointer: coarse)").matches;
  } catch {
    return touchSeen;
  }
}

/**
 * Product decision: never intercept card taps. A single tap always navigates
 * (or runs the link’s normal click handler). Kept as a named helper so call
 * sites and tests document the contract explicitly.
 */
export function shouldInterceptPlpCardTap(_opts: {
  isTouchUi: boolean;
  isRevealed: boolean;
}): boolean {
  return false;
}

/** Ignore finger-drags that are clearly scrolls, not taps. */
export function isTapGesture(
  start: { x: number; y: number } | null,
  end: { x: number; y: number },
  thresholdPx = 12,
): boolean {
  if (!start) return true;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return dx * dx + dy * dy <= thresholdPx * thresholdPx;
}
