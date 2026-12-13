"use client";

import type { ReactNode } from "react";
import { HowWeCountButton } from "../v2/how-we-count-panel";

/** Same layout as AnalyticsPageShell but without the global V2 filter bar. */
export function ReportsShell({
  title,
  subtitle,
  children,
  actions,
  hideHeader,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
  hideHeader?: boolean;
}) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {!hideHeader ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {subtitle}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <HowWeCountButton labeled />
            {actions}
          </div>
        </div>
      ) : null}
      {children}
    </div>
  );
}
