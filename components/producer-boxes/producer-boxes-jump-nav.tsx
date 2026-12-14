"use client";

import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";

export type ProducerBoxJumpChip = {
  id: string;
  label: string;
  priceLabel: string;
};

export function ProducerBoxesJumpNav({
  ariaLabel,
  chips,
}: {
  ariaLabel: string;
  chips: readonly ProducerBoxJumpChip[];
}) {
  function onChipClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const section = document.getElementById(`box-${id}`);
    const heading = document.getElementById(`box-${id}-title`);
    if (!section) return;
    event.preventDefault();
    section.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
    if (heading) {
      heading.focus({ preventScroll: true });
    }
  }

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        // Mobile: edge-to-edge horizontal scroll (negative margin = --sides 16).
        "-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0",
        "[&::-webkit-scrollbar]:hidden",
      )}
    >
      {chips.map((chip) => (
        <a
          key={chip.id}
          href={`#box-${chip.id}`}
          onClick={(e) => onChipClick(e, chip.id)}
          className={cn(
            "relative flex h-9 shrink-0 items-center whitespace-nowrap rounded-md border border-[#bdbdbd] bg-white px-3",
            "text-sm leading-5 text-[#0a0a0a]",
            "hover:bg-[#e0e0e0] active:bg-[#e0e0e0]",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]",
            // Expand hit target toward 44px without changing visual height.
            "before:absolute before:inset-y-[-4px] before:inset-x-0 before:content-['']",
          )}
        >
          <span>{chip.label}</span>
          <span className="ml-1 font-semibold tabular-nums">{chip.priceLabel}</span>
        </a>
      ))}
    </nav>
  );
}
