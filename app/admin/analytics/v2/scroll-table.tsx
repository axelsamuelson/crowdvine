"use client";

import type { ReactNode } from "react";

/** Horizontally scrollable table with sticky first column + optional edge fade. */
export function ScrollTable({
  children,
  minWidth = "640px",
  edgeFade = true,
  fixed = false,
}: {
  children: ReactNode;
  /** Fallback min width for narrow viewports; table stays 100% wide when wider. */
  minWidth?: string;
  /** Soft right fade for long tables. Off when the card border must stay fully visible. */
  edgeFade?: boolean;
  /** Prefer percentage/fixed column widths (list pages that must fit at 1440). */
  fixed?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-[#1F1F23] dark:bg-[#0F0F12]">
      <div className="overflow-x-auto">
        <table
          className={`w-full text-left text-sm ${fixed ? "table-fixed" : ""}`}
          style={{ minWidth }}
        >
          {children}
        </table>
      </div>
      {edgeFade ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent dark:from-[#0F0F12]"
        />
      ) : null}
    </div>
  );
}

export const stickyFirstTh =
  "sticky left-0 z-10 bg-white py-2 pr-3 dark:bg-[#0F0F12]";
export const stickyFirstTd =
  "sticky left-0 z-10 bg-white py-2 pr-3 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] dark:bg-[#0F0F12]";
