"use client";

import { useState } from "react";
import {
  type ProducerBoxAnalyticsLine,
  trackProducerBoxBatchAddOutcome,
} from "@/lib/analytics/producer-box-events";
import { cn } from "@/lib/utils";
import {
  PRODUCER_BOX_BOTTLE_COUNT,
  PRODUCER_BOX_MAX_PER_WINE,
} from "@/lib/producer-boxes/config";
import type { Cart } from "@/lib/shopify/types";

interface AddProducerBoxButtonProps {
  boxId: string;
  items: { variantId: string; quantity: number }[] | null;
  /** Catalog lines for analytics (ids, names, prices). Required for add_to_cart. */
  analyticsLines: ProducerBoxAnalyticsLine[] | null;
  label: string;
  pendingLabel: string;
  addedLabel: string;
  unavailableLabel: string;
  className?: string;
  /** Optional secondary link rendered between button and status. */
  secondaryLink?: { href: string; label: string };
}

export function AddProducerBoxButton({
  boxId,
  items,
  analyticsLines,
  label,
  pendingLabel,
  addedLabel,
  unavailableLabel,
  className,
  secondaryLink,
}: AddProducerBoxButtonProps) {
  const [pending, setPending] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottleCount = items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const disabled =
    !items ||
    bottleCount !== PRODUCER_BOX_BOTTLE_COUNT ||
    items.some(
      (item) => item.quantity < 1 || item.quantity > PRODUCER_BOX_MAX_PER_WINE,
    );

  async function onClick() {
    if (!items || pending || disabled) return;
    setPending(true);
    setError(null);
    setAdded(false);
    try {
      const response = await fetch("/api/cart/batch-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      let result: { cart?: Cart; error?: string } = {};
      try {
        result = (await response.json()) as typeof result;
      } catch {
        /* non-JSON body */
      }
      if (!response.ok || !result.cart) {
        setError(
          typeof result.error === "string" && result.error.trim()
            ? result.error
            : unavailableLabel,
        );
        trackProducerBoxBatchAddOutcome({
          boxId,
          analyticsLines,
          responseOk: false,
          httpStatus: response.status,
          cart: result.cart ?? null,
          placement: "card",
        });
        return;
      }
      window.dispatchEvent(
        new CustomEvent("cart-refresh", { detail: result.cart }),
      );
      trackProducerBoxBatchAddOutcome({
        boxId,
        analyticsLines,
        responseOk: true,
        cart: result.cart,
        placement: "card",
      });
      setAdded(true);
    } catch {
      setError(unavailableLabel);
      trackProducerBoxBatchAddOutcome({
        boxId,
        analyticsLines,
        responseOk: false,
        networkError: true,
        placement: "card",
      });
    } finally {
      setPending(false);
    }
  }

  const unavailableId = `${boxId}-unavailable`;
  const statusId = `${boxId}-status`;

  return (
    <div className="flex w-full flex-col items-stretch">
      <button
        type="button"
        data-testid="producer-box-cta"
        data-producer-box-cta={boxId}
        disabled={disabled || pending}
        aria-busy={pending || undefined}
        aria-describedby={disabled ? unavailableId : undefined}
        onClick={() => void onClick()}
        className={cn(
          "mt-3.5 h-12 w-full rounded-md bg-[#0a0a0a] px-5 text-[15px] font-semibold leading-5 text-white",
          "hover:bg-[#0a0a0a]/90",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]",
          "disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        {pending ? pendingLabel : label}
      </button>
      {secondaryLink ? (
        <a
          href={secondaryLink.href}
          className={cn(
            "mt-2 flex items-center justify-center text-[13px] font-medium leading-5 text-foreground",
            "underline underline-offset-4 hover:decoration-2",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]",
          )}
        >
          {secondaryLink.label}
          <span aria-hidden className="ml-1">
            ⌄
          </span>
        </a>
      ) : null}
      <div
        id={statusId}
        className="mt-1 min-h-[1.25rem] text-sm leading-5 text-foreground"
        aria-live="polite"
      >
        {disabled ? (
          <p id={unavailableId}>{unavailableLabel}</p>
        ) : null}
        {added ? <p>{addedLabel}</p> : null}
        {error ? <p>{error}</p> : null}
      </div>
    </div>
  );
}
