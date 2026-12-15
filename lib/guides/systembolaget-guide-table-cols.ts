import { cn } from "@/lib/utils";

/**
 * Shared desktop grid for ranked 21+ and Nya compact rows.
 * Stil · Region uses minmax(0, …) so long regions wrap instead of overlapping Pris.
 */
export function systembolagetGuideTableCols({
  showRank,
  showScores,
}: {
  showRank: boolean;
  showScores: boolean;
}): string {
  if (showScores) {
    return showRank
      ? "md:grid-cols-[48px_minmax(0,1.4fr)_minmax(0,1.15fr)_72px_72px_72px_72px_68px_24px]"
      : "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.15fr)_72px_72px_72px_72px_68px_24px]";
  }
  return showRank
    ? "md:grid-cols-[48px_minmax(0,1.4fr)_minmax(0,1.15fr)_72px_24px]"
    : "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.15fr)_72px_24px]";
}

/** Header + row shell: white surface on gray page (popover token = white). */
export function systembolagetGuideTableShellClassName(className?: string): string {
  return cn("overflow-clip rounded-md bg-popover", className);
}

export function systembolagetGuideTableHeaderClassName(
  opts: { showRank: boolean; showScores: boolean },
): string {
  return cn(
    "hidden border-b border-muted px-4 py-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:grid md:gap-3",
    systembolagetGuideTableCols(opts),
  );
}
