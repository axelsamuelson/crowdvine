"use client";

import { AlertTriangle, BarChart3, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_REPORTS_OUTLINE_BUTTON_CLASS } from "@/lib/admin-form-styles";

export function ReportQueryError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Rapporten kunde inte köras</p>
        <p className="mt-0.5 text-xs">{message}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={`${ADMIN_REPORTS_OUTLINE_BUTTON_CLASS} !border-red-200 !text-red-700 dark:!border-red-900 dark:!text-red-300`}
        onClick={onRetry}
      >
        <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden />
        Försök igen
      </Button>
    </div>
  );
}

export function ReportEmptyState() {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center dark:border-zinc-700">
      <BarChart3 className="h-8 w-8 text-gray-400" aria-hidden />
      <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-white">
        Inga besök i urvalet
      </p>
      <p className="text-xs text-gray-500 dark:text-zinc-400">
        Prova ett längre datumintervall eller ta bort ett filter.
      </p>
    </div>
  );
}

export function ReportRemovedSelectionsBanner({
  warnings,
  onSave,
  onDismiss,
  saving,
}: {
  warnings: string[];
  onSave: () => void;
  onDismiss: () => void;
  saving?: boolean;
}) {
  if (warnings.length === 0) return null;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Rapporten har justerats</p>
        <p className="mt-0.5 text-xs">{warnings.join(" · ")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
            disabled={saving}
            onClick={onSave}
          >
            Spara justerad rapport
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs text-gray-600 hover:bg-gray-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            onClick={onDismiss}
          >
            <X className="mr-1 h-3.5 w-3.5" aria-hidden />
            Stäng
          </Button>
        </div>
      </div>
    </div>
  );
}
