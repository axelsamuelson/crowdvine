"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CART_DRAWER_OPEN_ATTR,
  isCookieBannerOpen,
  isDocumentFlagOpen,
  isOnScreenKeyboardOpen,
  observeBodyChildList,
} from "@/lib/pdp/overlay-open";
import { cn } from "@/lib/utils";
import type { ProducerBoxAnalyticsLine } from "@/lib/analytics/producer-box-events";
import { trackProducerBoxBatchAddOutcome } from "@/lib/analytics/producer-box-events";
import {
  PRODUCER_BOX_BOTTLE_COUNT,
  PRODUCER_BOX_MAX_PER_WINE,
} from "@/lib/producer-boxes/config";
import type { Cart } from "@/lib/shopify/types";

export type ProducerBoxStickyEntry = {
  boxId: string;
  name: string;
  totalLabel: string | null;
  shippingFallbackLabel: string;
  items: { variantId: string; quantity: number }[] | null;
  analyticsLines: ProducerBoxAnalyticsLine[] | null;
  purchasable: boolean;
};

type Props = {
  boxes: readonly ProducerBoxStickyEntry[];
  addLabel: string;
  pendingLabel: string;
  unavailableLabel: string;
};

const STICKY_SCROLL_PADDING = "calc(4.5rem + env(safe-area-inset-bottom, 0px))";
const HEADER_MOBILE_PX = 56;

/**
 * Mobile sticky buy strip for producer boxes (mirrors PDP sticky chrome).
 * Active box = section intersecting 40% viewport line; shown after that box's
 * CTA has scrolled fully above the header.
 */
export function ProducerBoxesStickyBuyBar({
  boxes,
  addLabel,
  pendingLabel,
  unavailableLabel,
}: Props) {
  const [isMobile, setIsMobile] = useState(false);
  const [activeBoxId, setActiveBoxId] = useState<string | null>(
    boxes[0]?.boxId ?? null,
  );
  const lastActiveRef = useRef<string | null>(boxes[0]?.boxId ?? null);
  const [ctaPast, setCtaPast] = useState(false);
  const [footerOrFaqVisible, setFooterOrFaqVisible] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const reduceMotionRef = useRef(false);

  const active =
    boxes.find((b) => b.boxId === activeBoxId) ??
    boxes.find((b) => b.boxId === lastActiveRef.current) ??
    boxes[0] ??
    null;

  const recomputeOverlays = useCallback(() => {
    const cartOpen = isDocumentFlagOpen(CART_DRAWER_OPEN_ATTR);
    setOverlayOpen(cartOpen || isCookieBannerOpen());
    setKeyboardOpen(isOnScreenKeyboardOpen());
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    reduceMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  }, []);

  useEffect(() => {
    if (!isMobile) return;
    const root = document.documentElement;
    const prev = root.style.scrollPaddingBottom;
    root.style.scrollPaddingBottom = STICKY_SCROLL_PADDING;
    return () => {
      root.style.scrollPaddingBottom = prev;
    };
  }, [isMobile]);

  useEffect(() => {
    recomputeOverlays();
    const onFlag = () => recomputeOverlays();
    window.addEventListener("cart-drawer-open-change", onFlag);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", onFlag);
    vv?.addEventListener("scroll", onFlag);
    const attrMo = new MutationObserver(onFlag);
    attrMo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [CART_DRAWER_OPEN_ATTR],
    });
    const stopBody = observeBodyChildList(onFlag, 100);
    return () => {
      window.removeEventListener("cart-drawer-open-change", onFlag);
      vv?.removeEventListener("resize", onFlag);
      vv?.removeEventListener("scroll", onFlag);
      attrMo.disconnect();
      stopBody();
    };
  }, [recomputeOverlays]);

  // Active section: intersects a line 40% down the viewport.
  useEffect(() => {
    if (!isMobile || typeof IntersectionObserver === "undefined") return;
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>('section[id^="box-"]'),
    );
    if (sections.length === 0) return;

    const update = () => {
      const y = window.innerHeight * 0.4;
      let hit: string | null = null;
      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= y && rect.bottom >= y) {
          hit = section.id.replace(/^box-/, "");
          break;
        }
      }
      if (hit) {
        lastActiveRef.current = hit;
        setActiveBoxId(hit);
      }
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [isMobile, boxes]);

  // CTA past + FAQ/footer visibility for active box.
  useEffect(() => {
    if (!isMobile || !active || typeof IntersectionObserver === "undefined") {
      return;
    }
    const cta = document.querySelector<HTMLElement>(
      `[data-producer-box-cta="${active.boxId}"]`,
    );
    let ctaObs: IntersectionObserver | null = null;
    if (cta) {
      ctaObs = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const rect = entry.boundingClientRect;
          // Fully above header → sticky may show.
          setCtaPast(rect.bottom < HEADER_MOBILE_PX);
        },
        { threshold: [0, 1], rootMargin: `-${HEADER_MOBILE_PX}px 0px 0px 0px` },
      );
      ctaObs.observe(cta);
    }

    const hideTargets = [
      document.querySelector("[data-producer-boxes-faq]"),
      document.querySelector("footer"),
      document.querySelector("[data-site-footer]"),
    ].filter(Boolean) as Element[];

    const hideObs = new IntersectionObserver(
      (entries) => {
        setFooterOrFaqVisible(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0 },
    );
    for (const el of hideTargets) hideObs.observe(el);

    return () => {
      ctaObs?.disconnect();
      hideObs.disconnect();
    };
  }, [isMobile, active?.boxId]);

  const disabled =
    !active?.purchasable ||
    !active.items ||
    active.items.reduce((s, i) => s + i.quantity, 0) !==
      PRODUCER_BOX_BOTTLE_COUNT ||
    active.items.some(
      (item) => item.quantity < 1 || item.quantity > PRODUCER_BOX_MAX_PER_WINE,
    );

  const shouldShow =
    isMobile &&
    Boolean(active) &&
    !disabled &&
    ctaPast &&
    !footerOrFaqVisible &&
    !overlayOpen &&
    !keyboardOpen;

  async function onClick() {
    if (!active?.items || pending || disabled) return;
    setPending(true);
    try {
      const response = await fetch("/api/cart/batch-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: active.items }),
      });
      let result: { cart?: Cart; error?: string } = {};
      try {
        result = (await response.json()) as typeof result;
      } catch {
        /* non-JSON */
      }
      if (!response.ok || !result.cart) {
        trackProducerBoxBatchAddOutcome({
          boxId: active.boxId,
          analyticsLines: active.analyticsLines,
          responseOk: false,
          httpStatus: response.status,
          cart: result.cart ?? null,
          placement: "sticky",
        });
        return;
      }
      window.dispatchEvent(
        new CustomEvent("cart-refresh", { detail: result.cart }),
      );
      trackProducerBoxBatchAddOutcome({
        boxId: active.boxId,
        analyticsLines: active.analyticsLines,
        responseOk: true,
        cart: result.cart,
        placement: "sticky",
      });
    } catch {
      trackProducerBoxBatchAddOutcome({
        boxId: active.boxId,
        analyticsLines: active.analyticsLines,
        responseOk: false,
        networkError: true,
        placement: "sticky",
      });
    } finally {
      setPending(false);
    }
  }

  if (overlayOpen || !isMobile || !active) return null;

  const reduced = reduceMotionRef.current;
  const totalLine = active.totalLabel ?? active.shippingFallbackLabel;

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden",
        "border-t border-[#bdbdbd] bg-white",
        "pb-[env(safe-area-inset-bottom,0px)]",
        "shadow-none",
        !shouldShow && "invisible",
      )}
      aria-hidden={!shouldShow}
      data-testid="producer-boxes-sticky-buy-bar"
    >
      <div
        className={cn(
          "pointer-events-auto mx-auto flex w-full max-w-lg items-center gap-3",
          "min-h-14 bg-white px-4 py-2",
          "font-sans",
          reduced
            ? shouldShow
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
            : "transition-[transform,opacity] duration-[350ms] ease-out",
          !reduced &&
            (shouldShow
              ? "translate-y-0 opacity-100"
              : "translate-y-3 opacity-0 pointer-events-none"),
        )}
        data-visible={shouldShow ? "true" : "false"}
      >
        <div className="min-w-0 flex-1">
          <p className="overflow-clip text-ellipsis whitespace-nowrap text-sm font-medium leading-5 text-foreground">
            {active.name}
          </p>
          <p className="text-xs leading-4 tabular-nums text-muted-foreground">
            {totalLine}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onClick()}
          disabled={disabled || pending}
          aria-busy={pending || undefined}
          className={cn(
            "h-11 shrink-0 rounded-md bg-[#0a0a0a] px-4 text-sm font-medium leading-5 text-white",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]",
            "hover:bg-[#0a0a0a]/90",
            "disabled:pointer-events-none disabled:opacity-50",
          )}
        >
          {pending ? pendingLabel : addLabel}
        </button>
      </div>
    </div>
  );
}
