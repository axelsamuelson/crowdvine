"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode, Ref } from "react";
import { CasePurchaseHelpTrigger } from "@/components/cart/case-purchase-help-trigger";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { trackPdpDeliveryInfoClick } from "@/lib/analytics/pdp-click-events";
import { cn } from "@/lib/utils";
import { useTranslations } from "@/lib/hooks/use-translations";

export type CaseMode = "same" | "mixed";

export interface CaseModeSelectorProps {
  mode: CaseMode;
  onModeChange: (mode: CaseMode) => void;
  onConfirm: () => void;
  disabled?: boolean;
  /** CTA label (default "Add case") */
  label?: string;
  /** Shows loading state on the CTA */
  pending?: boolean;
  /** Optional control rendered beside the primary CTA (e.g. B2B link on PDP). */
  ctaAside?: ReactNode;
  /** Optional control beside the ×6 segments (overrides the default (?) help). */
  segmentsAside?: ReactNode;
  /**
   * Show the (?) case-help trigger beside ×6 segments.
   * PDP hides this (`false`) so help lives in the mix accordion; other callers keep the default.
   */
  showHelpTrigger?: boolean;
  /**
   * D5c buy column: segments then CTA. Shop/default keeps CTA then segments.
   */
  segmentsFirst?: boolean;
  className?: string;
  /** Ref on the primary CTA for sticky-bar IntersectionObserver. */
  ctaRef?: Ref<HTMLButtonElement>;
  /** When set (PDP), fire pdp_delivery_info_click on ×6 same/mixed rows. */
  productId?: string;
}

/**
 * Shared pill segmented control + full-width CTA for ×6 same vs ×6 mixed (PDP + shop).
 */
export function CaseModeSelector({
  mode,
  onModeChange,
  onConfirm,
  disabled = false,
  label,
  pending = false,
  ctaAside,
  segmentsAside,
  showHelpTrigger = true,
  segmentsFirst = false,
  className,
  ctaRef,
  productId,
}: CaseModeSelectorProps) {
  const { t } = useTranslations();
  const ctaLabel = label ?? t("shop.addCase");
  const segmentBase =
    "flex-1 min-w-0 rounded-md px-2 py-2 text-center text-xs font-medium leading-none transition-colors sm:text-sm";

  const selectMode = (next: CaseMode) => {
    if (productId) {
      trackPdpDeliveryInfoClick({
        element: next === "same" ? "case_same" : "case_mixed",
        productId,
      });
    }
    onModeChange(next);
  };

  const ctaRow = (
    <div className="flex w-full items-center gap-3">
      <Button
        ref={ctaRef}
        type="button"
        size="lg"
        disabled={disabled || pending}
        onClick={onConfirm}
        data-pdp-main-cta=""
        className="h-11 min-w-0 flex-1 rounded-md border-0 bg-black text-white hover:bg-black/90"
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.span
            key={pending ? "loading" : "label"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-center gap-2"
          >
            {pending ? <Loader size="default" /> : ctaLabel}
          </motion.span>
        </AnimatePresence>
      </Button>
      {ctaAside ? (
        <div className="shrink-0 whitespace-nowrap">{ctaAside}</div>
      ) : null}
    </div>
  );

  const resolvedSegmentsAside = showHelpTrigger
    ? (segmentsAside ?? (
        <CasePurchaseHelpTrigger variant="plain" productId={productId} />
      ))
    : null;

  const segmentsRow = (
    <div
      className={cn(
        "flex w-full items-center",
        resolvedSegmentsAside ? "gap-2" : null,
      )}
    >
      <div
        className="flex min-w-0 w-full flex-1 gap-1 rounded-md p-1"
        style={{
          background:
            "var(--color-background-secondary, hsl(var(--secondary)))",
        }}
      >
        <button
          type="button"
          onClick={() => selectMode("same")}
          className={cn(
            segmentBase,
            mode === "same"
              ? "bg-black text-white"
              : "bg-transparent text-[color:var(--color-text-secondary,hsl(var(--muted-foreground)))]",
          )}
        >
          {t("cart.caseSame")}
        </button>
        <button
          type="button"
          onClick={() => selectMode("mixed")}
          className={cn(
            segmentBase,
            mode === "mixed"
              ? "bg-black text-white"
              : "bg-transparent text-[color:var(--color-text-secondary,hsl(var(--muted-foreground)))]",
          )}
        >
          {t("cart.caseMixed")}
        </button>
      </div>
      {resolvedSegmentsAside ? (
        <div className="shrink-0">{resolvedSegmentsAside}</div>
      ) : null}
    </div>
  );

  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      {segmentsFirst ? (
        <>
          {segmentsRow}
          {ctaRow}
        </>
      ) : (
        <>
          {ctaRow}
          {segmentsRow}
        </>
      )}
    </div>
  );
}
