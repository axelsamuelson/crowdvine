"use client";

import { ArrowRight, Plus, PlusCircleIcon, ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFormStatus } from "react-dom";
import { useCart } from "./cart-context";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "../ui/button";
import { Loader } from "../ui/loader";
import { CartItemCard } from "./cart-item";
import { cartLineB2bLineTotalExclVat } from "@/lib/b2b/inquiry-price-math";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { formatCartLinePrice } from "@/lib/shopping-context/format";
import { ApproxShipToPrice } from "@/components/product/approx-ship-to-price";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { useBodyScrollLock } from "@/lib/hooks/use-body-scroll-lock";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { CartValidationDisplay } from "./cart-validation-display";
import type { ProducerValidation } from "@/lib/checkout-validation";
import { CartValidationHeader } from "./CartValidationHeader";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import {
  B2B_PRODUCER_ORDERS_ENABLED,
  isDirtywineInquiryMode,
} from "@/lib/b2b/flags";
import { B2B_INQUIRY_PATH } from "@/lib/b2b/inquiry-login";
import { homeDeliveryGuidePath } from "@/lib/guides/home-delivery-guide";
import { CART_ADD_ERROR_EVENT } from "@/lib/cart/optimistic-case-cart";
import { shouldAutoOpenCartOnQuantityChange } from "@/lib/cart/should-auto-open-cart";
import { resolvePackingSourceId } from "@/lib/cart/packing-source";
import {
  formatPackingSourceCustomerLabel,
  wholesalerBoxRegionLabel,
} from "@/lib/cart/packing-source-display";
import { producerDisplayName } from "@/lib/producer-display-name";

const CartContainer = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  return <div className={cn("px-3 md:px-4", className)}>{children}</div>;
};

const CartItems = ({
  closeCart,
  validations,
  isValidating,
  requiredQuantity,
  neededTotal,
}: {
  closeCart: () => void;
  validations: ProducerValidation[];
  isValidating: boolean;
  requiredQuantity?: number;
  neededTotal?: number;
}) => {
  const { cart } = useCart();
  const { t, context } = useTranslations();
  const isDirtywineSite = useB2BModeServerHint();
  const showExclVat = useB2BPriceMode();
  const totalAmount = cart ? parseFloat(cart.cost.totalAmount.amount) : 0;
  const displayTotal = showExclVat
    ? (cart?.lines ?? []).reduce(
        (sum, line) =>
          sum +
          cartLineB2bLineTotalExclVat(
            line.merchandise.product ?? {},
            line.quantity,
          ),
        0,
      )
    : totalAmount;
  const [pactPointsBalance, setPactPointsBalance] = useState<number | null>(null);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/user/membership");
        if (res.status === 401) {
          setPactPointsBalance(null);
          return;
        }
        if (!res.ok) return;
        const data: unknown = await res.json();
        const balance =
          data &&
          typeof data === "object" &&
          "pactPoints" in data &&
          (data as { pactPoints?: unknown }).pactPoints &&
          typeof (data as { pactPoints: { balance?: unknown } }).pactPoints
            .balance === "number"
            ? (data as { pactPoints: { balance: number } }).pactPoints.balance
            : 0;
        setPactPointsBalance(balance);
      } catch {
        // fail open: cart must never break
        setPactPointsBalance(null);
      }
    };
    void run();
  }, []);

  if (!cart) return <></>;

  const locale = context.locale === "en" ? "en" : "sv";
  // Always group on PACT B2C — never flash a flat list while validations load
  // (empty validations.every(cart) was true and caused duplicate flat+grouped).
  const sourceGroups = (() => {
    if (showExclVat) return null;
    const isLegacyCartScope =
      validations.length > 0 && validations.every((v) => v.scope === "cart");
    if (isLegacyCartScope) return null;

    const byId = new Map<
      string,
      {
        validation: ProducerValidation | null;
        lines: typeof cart.lines;
        label: string;
      }
    >();
    for (const item of cart.lines) {
      const product = item.merchandise.product;
      const packingId = resolvePackingSourceId({
        sourceType: product?.sourceType,
        sourceName: product?.sourceName,
        producerId: product?.producerId,
        displayName: producerDisplayName({
          name: product?.producerName,
          display_name: product?.producerDisplayName,
        }),
      });
      const validation =
        validations.find((v) => v.producerId === packingId) ?? null;
      const label = validation
        ? validation.sourceKind === "wholesaler"
          ? formatPackingSourceCustomerLabel({
              kind: "wholesaler",
              regions: validation.regions,
              locale,
            })
          : formatPackingSourceCustomerLabel({
              kind: "producer",
              producerName:
                validation.producerDisplayName || validation.producerName,
              locale,
            })
        : formatPackingSourceCustomerLabel({
            kind:
              product?.sourceType?.toLowerCase() === "wholesaler" ||
              product?.sourceType?.toLowerCase() === "wholesale"
                ? "wholesaler"
                : "producer",
            producerName: producerDisplayName({
              name: product?.producerName,
              display_name: product?.producerDisplayName,
            }),
            regions: product?.region ? [product.region] : [],
            locale,
          });
      const prev = byId.get(packingId);
      if (prev) {
        prev.lines.push(item);
        if (!prev.validation && validation) prev.validation = validation;
      } else {
        byId.set(packingId, { validation, lines: [item], label });
      }
    }
    return [...byId.values()].sort((a, b) => {
      const aOk = a.validation?.isValid ? 1 : 0;
      const bOk = b.validation?.isValid ? 1 : 0;
      return aOk - bOk;
    });
  })();

  return (
    <div className="flex flex-col justify-between h-full overflow-hidden">
      {/* PACT only: Dirty Wine has no bottle minimum / pack rule. */}
      {!showExclVat ? (
        <CartValidationHeader
          validations={validations}
          isValidating={isValidating}
          requiredQuantity={requiredQuantity}
          neededTotal={neededTotal}
        />
      ) : null}

      <CartContainer className="flex justify-between text-sm text-muted-foreground">
        {/* Match group header inset (px-0.5) so Produkter aligns with cards. */}
        <div className="flex w-full justify-between px-0.5">
          <span>{t("cart.products")}</span>
          <span>{t("cart.bottlesCount", { count: cart.totalQuantity })}</span>
        </div>
      </CartContainer>
      <div className="flex flex-col flex-1 min-h-0">
        <div className="relative flex min-h-0 flex-1 flex-col py-4 overflow-x-hidden">
          <CartContainer className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-y-4">
              <AnimatePresence mode="sync">
                {sourceGroups
                  ? sourceGroups.map((group, gi) => {
                      const v = group.validation;
                      const current = v?.quantity ?? 0;
                      const needed = v?.needed ?? 0;
                      const total =
                        v?.required ??
                        (current + needed || 6);
                      const progress =
                        total > 0
                          ? Math.min((current / total) * 100, 100)
                          : 0;
                      const isComplete = Boolean(v?.isValid);
                      return (
                      <motion.div
                        key={`group-${group.validation?.producerId || group.label}`}
                        layout
                        className="flex flex-col gap-y-2"
                      >
                        <div className="space-y-1.5 px-0.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {group.label}
                            </p>
                            {v ? (
                              <p className="text-[11px] tabular-nums text-muted-foreground shrink-0">
                                {isComplete
                                  ? t("cart.bottleProgressFull", {
                                      current,
                                      total: current,
                                      boxes: Math.max(
                                        1,
                                        Math.floor(current / 6),
                                      ),
                                    })
                                  : t("cart.bottleProgress", {
                                      current,
                                      total,
                                    })}
                              </p>
                            ) : null}
                          </div>
                          {v ? (
                            <>
                              <div className="relative h-1.5 bg-foreground/[0.08] rounded-full overflow-hidden">
                                <div
                                  className="absolute inset-y-0 left-0 rounded-full bg-[#0A0A0A] transition-all duration-500 ease-out"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              {!isComplete && needed > 0 ? (
                                <p className="text-[11px] text-muted-foreground">
                                  {t("cart.needMoreBottlesShort", { needed })}
                                </p>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                        {group.lines.map((item, i) => (
                          <motion.div
                            key={item.merchandise.id}
                            layout
                            exit={{ opacity: 0, x: -20 }}
                            transition={{
                              duration: 0.2,
                              delay: (gi + i) * 0.03,
                              ease: "easeOut",
                            }}
                          >
                            <CartItemCard
                              item={item}
                              onCloseCart={closeCart}
                            />
                          </motion.div>
                        ))}
                      </motion.div>
                      );
                    })
                  : cart.lines.map((item, i) => (
                      <motion.div
                        key={item.merchandise.id}
                        layout
                        exit={{ opacity: 0, x: -20 }}
                        transition={{
                          duration: 0.3,
                          delay: i * 0.1,
                          ease: "easeOut",
                        }}
                      >
                        <CartItemCard item={item} onCloseCart={closeCart} />
                      </motion.div>
                    ))}
              </AnimatePresence>
            </div>
          </CartContainer>
        </div>

        {/* Validation Display - hidden since we show validation in the button */}
        {/* <CartValidationDisplay 
        validations={validations} 
        isLoading={isValidating}
      /> */}

        <CartContainer className="shrink-0">
        <div className="py-4 text-sm text-foreground/50 shrink-0">
          {typeof pactPointsBalance === "number" && pactPointsBalance > 0 ? (
            <div className="flex items-center justify-between border-t border-border py-2 mt-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">{t("cart.pactPoints")}</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {t("cart.pactPointsAvailable", { balance: pactPointsBalance })}
                {t("cart.pactPointsCheckout")}
              </span>
            </div>
          ) : null}
          <div className="pb-1 mb-1 border-b border-muted-foreground/20">
            <div className="flex justify-between items-center">
              <p>{t("cart.shipping")}</p>
              <p className="text-right whitespace-nowrap">
                {isDirtywineSite
                  ? t("cart.shippingIncludedInPrice")
                  : t("cart.shippingAtCheckout")}
              </p>
            </div>
            {isDirtywineSite ? (
              <p className="mt-1 text-[13px] text-neutral-500">
                {t("cart.shippingBudbeeCoverage")}
              </p>
            ) : null}
          </div>
          {!isDirtywineSite ? (
            <p className="mb-3 text-xs">
              <Link
                href={homeDeliveryGuidePath(context.locale)}
                onClick={closeCart}
                className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t("cart.homeDeliveryGuideLink")}
              </Link>
            </p>
          ) : null}
          <div className="flex justify-between items-center pt-1 pb-1 mb-1.5 text-lg font-semibold text-[#0A0A0A]">
            <p className="text-[#0A0A0A]">{t("cart.total")}</p>
            <div className="text-right">
              <span className="text-base text-[#0A0A0A] block">
                <ApproxShipToPrice sek={displayTotal}>
                  {formatCartLinePrice(
                    displayTotal,
                    cart.cost.totalAmount.currencyCode,
                    context.locale,
                  )}
                </ApproxShipToPrice>
              </span>
              {showExclVat && (
                <span className="text-[10px] font-normal text-muted-foreground">
                  {t("common.exclVat")}
                </span>
              )}
            </div>
          </div>
        </div>
        <CheckoutButton
          closeCart={closeCart}
          validations={validations}
          isValidating={isValidating}
          inquiryMode={showExclVat && isDirtywineInquiryMode()}
          producerOrdersPaused={
            showExclVat &&
            !B2B_PRODUCER_ORDERS_ENABLED &&
            (cart?.lines ?? []).some((line) => line.source === "producer")
          }
        />
        </CartContainer>
      </div>
    </div>
  );
};

export default function CartModal({
  defaultOpen = false,
  hideTrigger = false,
}: {
  /** Open the drawer on mount (design-review fixtures). */
  defaultOpen?: boolean;
  /** Hide the header bag button when the page hosts its own open drawer. */
  hideTrigger?: boolean;
} = {}) {
  const { t } = useTranslations();
  const paths = useLocalizedPaths();
  const isDirtywineSite = useB2BModeServerHint();
  const { cart, isPending, cartReady } = useCart();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [addError, setAddError] = useState<string | null>(null);
  const [validations, setValidations] = useState<ProducerValidation[]>([]);
  const [requiredQuantity, setRequiredQuantity] = useState<number | undefined>();
  const [neededTotal, setNeededTotal] = useState<number | undefined>();
  const [isValidating, setIsValidating] = useState(false);
  /** Portal target ready — CartModal mounts inside the header stacking context. */
  const [portalReady, setPortalReady] = useState(false);
  /** Previous total bottles in this page view; undefined until first silent init. */
  const knownTotalQuantityRef = useRef<number | undefined>(undefined);
  const wasOpenRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  // Focus trap + restore trigger focus when the portaled drawer closes.
  useEffect(() => {
    if (!isOpen) return;
    const panel = panelEl;
    if (!panel) return;

    const focusableSelector =
      'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

    const getFocusable = () =>
      Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (el) =>
          !el.hasAttribute("disabled") &&
          el.getAttribute("aria-hidden") !== "true" &&
          el.tabIndex !== -1,
      );

    const previouslyFocused =
      (document.activeElement as HTMLElement | null) ?? null;

    // Defer until after portal paint / motion mount.
    const focusTimer = window.setTimeout(() => {
      const list = getFocusable();
      (list[0] ?? panel).focus();
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const list = getFocusable();
      if (list.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    // Capture phase so Tab cannot escape to page content under the portal.
    document.addEventListener("keydown", onKeyDown, true);
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (target && !panel.contains(target)) {
        const list = getFocusable();
        (list[0] ?? panel).focus();
      }
    };
    document.addEventListener("focusin", onFocusIn, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocusIn, true);
      const restoreTo =
        triggerRef.current && document.contains(triggerRef.current)
          ? triggerRef.current
          : previouslyFocused;
      restoreTo?.focus?.();
    };
  }, [isOpen, panelEl]);

  useEffect(() => {
    // Signal sticky ATC / overlays without coupling React trees.
    document.documentElement.setAttribute(
      "data-cart-drawer-open",
      isOpen ? "true" : "false",
    );
    if (!isOpen) {
      document.documentElement.removeAttribute("data-cart-drawer-open");
    }
    window.dispatchEvent(
      new CustomEvent("cart-drawer-open-change", { detail: { open: isOpen } }),
    );
    if (isOpen && !wasOpenRef.current) {
      void AnalyticsTracker.trackEvent({
        eventType: "cart_opened",
        eventCategory: "cart",
        metadata: {},
      });
    }
    wasOpenRef.current = isOpen;
    return () => {
      document.documentElement.removeAttribute("data-cart-drawer-open");
    };
  }, [isOpen]);

  // Validate cart whenever it changes (with debounce)
  useEffect(() => {
    if (!cart || cart.lines.length === 0) {
      // Still show validation header even with empty cart for educational purposes
      setValidations([]);
      setRequiredQuantity(undefined);
      setNeededTotal(undefined);
      return;
    }

    // Debounce validation to avoid too many API calls
    const timeoutId = setTimeout(async () => {
      setIsValidating(true);
      try {
        console.log(
          "🔍 [Cart Modal] Validating cart with",
          cart.lines.length,
          "items",
        );

        // Call API with the cart we already have — avoids a second CartService.getCart()
        // (which on PACT runs zone matching + geocoding).
        const response = await fetch("/api/cart/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cart }),
        });
        if (!response.ok) {
          throw new Error(`cart validate HTTP ${response.status}`);
        }
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error("cart validate returned non-JSON");
        }
        const result = await response.json();

        console.log("✅ [Cart Modal] Validation result:", result);
        setValidations(result.producerValidations || []);
        setRequiredQuantity(
          typeof result.requiredQuantity === "number"
            ? result.requiredQuantity
            : undefined,
        );
        setNeededTotal(
          typeof result.neededTotal === "number" ? result.neededTotal : undefined,
        );
      } catch (error) {
        console.error("❌ [Cart Modal] Validation error:", error);
        setValidations([]);
        setRequiredQuantity(undefined);
        setNeededTotal(undefined);
      } finally {
        setIsValidating(false);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [cart]);

  // Auto-open only when total bottles increase in this page view (user add).
  // Never open on first hydrate / server refetch of an existing cart.
  useEffect(() => {
    if (!cart) return;

    const { shouldOpen, nextKnownQuantity } = shouldAutoOpenCartOnQuantityChange(
      knownTotalQuantityRef.current,
      cart.totalQuantity,
    );
    knownTotalQuantityRef.current = nextKnownQuantity;

    if (shouldOpen) {
      setIsOpen(true);
    }
  }, [cart]);

  // Explicit open from PDP Reservera (fires with optimistic cart-refresh).
  useEffect(() => {
    const onOpenRequest = () => setIsOpen(true);
    const onAddError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail
        ?.message;
      if (typeof message === "string" && message.trim()) {
        setAddError(message.trim());
        setIsOpen(true);
      }
    };
    window.addEventListener("cart-open-request", onOpenRequest);
    window.addEventListener(CART_ADD_ERROR_EVENT, onAddError);
    return () => {
      window.removeEventListener("cart-open-request", onOpenRequest);
      window.removeEventListener(CART_ADD_ERROR_EVENT, onAddError);
    };
  }, []);

  useEffect(() => {
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscapeKey);
    }

    return () => {
      document.removeEventListener("keydown", handleEscapeKey);
    };
  }, [isOpen]);

  // Welcome modal (and others) must not cover the cart drawer.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("cart-drawer-state", { detail: { open: isOpen } }),
    );
  }, [isOpen]);

  const openCart = () => setIsOpen(true);
  const closeCart = () => {
    setIsOpen(false);
    setAddError(null);
  };

  // Check if there are validation errors
  const hasValidationErrors = validations.some((v) => !v.isValid);

  const renderCartContent = () => {
    if (!cart || cart.lines.length === 0) {
      return (
        <div className="flex flex-col justify-between h-full overflow-hidden">
          {/* PACT only: Dirty Wine has no bottle minimum / pack rule. */}
          {!isDirtywineSite ? (
            <CartValidationHeader validations={[]} isValidating={false} />
          ) : null}

          <CartContainer className="flex w-full">
            <Link
              href={paths.shop}
              className="p-2 w-full rounded-lg border border-dashed bg-background border-border"
              onClick={closeCart}
            >
              <div className="flex flex-row gap-6">
                <div className="flex overflow-hidden relative justify-center items-center rounded-sm border border-dashed size-20 shrink-0 border-border">
                  <PlusCircleIcon className="size-6 text-muted-foreground" />
                </div>
                <div className="flex flex-col flex-1 gap-2 justify-center 2xl:gap-3">
                  <span className="text-lg font-semibold 2xl:text-xl">
                    {t("cart.emptyCart")}
                  </span>
                  <p className="text-sm text-muted-foreground hover:underline">
                    {t("cart.emptyCartHint")}
                  </p>
                </div>
              </div>
            </Link>
          </CartContainer>
        </div>
      );
    }

    return (
      <CartItems
        closeCart={closeCart}
        validations={validations}
        isValidating={isValidating}
        requiredQuantity={requiredQuantity}
        neededTotal={neededTotal}
      />
    );
  };

  // After hydrate: always show a real cart control (including empty (0)).
  // While hydrating / first-add in flight: invisible same-size spacer — no grey box.
  const showNeutralLoading =
    isPending && (!cart || cart.totalQuantity === 0);
  const showCartBadge =
    !!cart && (cartReady || cart.totalQuantity > 0) && !showNeutralLoading;

  return (
    <>
      {!hideTrigger && showCartBadge ? (
      <Button
        ref={triggerRef}
        data-testid="cart-open-button"
        aria-label={t("cart.openCart")}
        onClick={openCart}
        className={cn(
          "font-semibold cursor-pointer inline-flex items-center justify-center whitespace-nowrap text-base transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive border border-transparent text-white shadow-xs h-7 rounded-sm gap-1.5 py-1 px-2 [&_svg:not([class*='size-'])]:size-4 has-[>svg]:pr-1.5",
          // Dirtywine: "Varukorg (0)" sentence case; PACT keeps uppercase "CART".
          isDirtywineSite ? "normal-case" : "uppercase",
          hasValidationErrors
            ? "bg-amber-600 hover:bg-amber-700"
            : "bg-black hover:bg-black/90",
        )}
        size={"sm"}
        disabled={false}
      >
        {isPending ? (
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border border-current/40 border-t-current rounded-full animate-spin"></div>
            <span className="max-md:hidden">{t("cart.cartLabel")}</span>
          </div>
        ) : (
          <span className="inline-flex items-center tabular-nums leading-none">
            <span className="max-md:hidden">
              {t("cart.cartLabel")} ({cart.totalQuantity})
            </span>
            <span className="md:hidden">({cart.totalQuantity})</span>
          </span>
        )}
      </Button>
      ) : !hideTrigger ? (
        // Invisible spacer only — no grey placeholder box when empty/hydrating.
        <span
          className="inline-block h-7 w-10 shrink-0 md:w-16"
          aria-hidden
          data-testid="cart-badge-spacer"
        />
      ) : null}
      {portalReady
        ? createPortal(
            <AnimatePresence>
              {isOpen && cart && (
                <>
                  {/* Backdrop — portaled to body so header MENY (z-[60] in header
                      stacking context) cannot paint above the drawer. */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                    className="fixed inset-0 z-[70] bg-foreground/30"
                    onClick={closeCart}
                    aria-hidden="true"
                    data-testid="cart-drawer-backdrop"
                  />

                  {/* Panel — z-[70] above header (z-50) */}
                  <motion.div
                    ref={(node) => {
                      panelRef.current = node;
                      setPanelEl(node);
                    }}
                    role="dialog"
                    aria-modal="true"
                    aria-label={t("cart.cartTitle")}
                    tabIndex={-1}
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                    // Mobile: full-bleed to the bottom (safe-area on inner panel) so no
                    // gap reveals the PDP sticky bar under the drawer.
                    className="fixed inset-y-0 right-0 z-[70] flex w-full md:top-0 md:bottom-0 md:w-[500px] md:p-modal-sides outline-none"
                    data-testid="cart-drawer-panel"
                  >
                    <div className="flex h-full w-full flex-col bg-muted pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:rounded md:py-4">
                      <CartContainer className="flex justify-between items-center mb-10">
                        {/* Back to Shop Button */}
                        <Link href={paths.shop} onClick={closeCart}>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t("cart.backToShopAria")}
                            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors hover:bg-muted-foreground/10"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            <span>{t("cart.backToShop")}</span>
                          </Button>
                        </Link>

                        {/* Centered Cart Title */}
                        <p className="text-2xl font-semibold">
                          {t("cart.cartTitle")}
                        </p>

                        {/* Close Button */}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("cart.closeAria")}
                          onClick={closeCart}
                          className="text-muted-foreground hover:text-foreground transition-colors hover:bg-muted-foreground/5"
                        >
                          {t("cart.close")}
                        </Button>
                      </CartContainer>

                      {addError ? (
                        <p
                          role="alert"
                          className="mx-4 mb-3 text-sm text-red-700"
                        >
                          {addError}
                        </p>
                      ) : null}
                      {renderCartContent()}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}

function CheckoutButton({
  closeCart,
  validations = [],
  isValidating = false,
  producerOrdersPaused = false,
  inquiryMode = false,
}: {
  closeCart: () => void;
  validations?: ProducerValidation[];
  isValidating?: boolean;
  producerOrdersPaused?: boolean;
  /** Dirtywine inquiry checkout mode — CTA goes to /b2b/inquiry. */
  inquiryMode?: boolean;
}) {
  const { t, context: shopping } = useTranslations();
  const paths = useLocalizedPaths();
  const isDirtywineSite = useB2BModeServerHint();
  const { pending } = useFormStatus();
  const { cart, isPending } = useCart();
  const router = useRouter();

  const checkoutUrl = inquiryMode
    ? B2B_INQUIRY_PATH
    : shopping.locale === "en"
      ? "/en/checkout"
      : cart?.checkoutUrl || "/checkout";

  const hasValidationErrors = validations.some((v) => !v.isValid);
  const invalidValidations = validations.filter((v) => !v.isValid);
  const isCartScoped = validations.some((v) => v.scope === "cart");
  const locale = shopping.locale === "en" ? "en" : "sv";
  const firstIncomplete = invalidValidations[0];
  const neededBottles = firstIncomplete?.needed || 0;

  // B2C incomplete source → shop (PLP). B2B pack lines → producer pages when known.
  let redirectUrl = paths.shop;
  if (!isCartScoped && invalidValidations.length === 1) {
    const firstInvalidValidation = invalidValidations[0];
    redirectUrl = firstInvalidValidation?.groupId
      ? paths.shopGroup(firstInvalidValidation.groupId)
      : firstInvalidValidation?.producerHandle
        ? paths.shopCollection(firstInvalidValidation.producerHandle)
        : paths.shop;
  } else if (!isCartScoped && invalidValidations.length > 1) {
    const producerHandles = invalidValidations
      .filter((v) => v.producerHandle)
      .map((v) => v.producerHandle)
      .join(",");
    redirectUrl = producerHandles
      ? paths.shopQuery({ producers: producerHandles })
      : paths.shop;
  }

  const isLoading = pending || isValidating;
  const showAddMore = !isDirtywineSite && hasValidationErrors && neededBottles > 0;
  const checkoutLocked = showAddMore;
  const checkoutDisabled =
    producerOrdersPaused ||
    isValidating ||
    checkoutLocked ||
    ((!checkoutUrl || isPending) && !hasValidationErrors);

  const addMoreLabel = (() => {
    if (!firstIncomplete) {
      return t("cart.addMoreBottlesOutlineCta", { needed: neededBottles });
    }
    if (firstIncomplete.sourceKind === "wholesaler") {
      const region = wholesalerBoxRegionLabel(
        firstIncomplete.regions ?? [],
        locale,
      );
      return t("cart.addMoreFromWholesalerShortCta", {
        needed: neededBottles,
        region,
      });
    }
    const name =
      firstIncomplete.producerDisplayName ||
      firstIncomplete.producerName ||
      "";
    return t("cart.addMoreFromProducerShortCta", {
      needed: neededBottles,
      name,
    });
  })();

  const goAddMore = () => {
    if (isValidating || producerOrdersPaused) return;
    closeCart();
    router.push(redirectUrl);
  };

  const goCheckout = () => {
    if (checkoutLocked || isValidating || producerOrdersPaused || !checkoutUrl) {
      return;
    }
    closeCart();
    router.push(checkoutUrl);
  };

  return (
    <div className="flex w-full flex-col gap-2">
      {showAddMore ? (
        <Button
          type="button"
          disabled={isValidating || producerOrdersPaused}
          onClick={goAddMore}
          className="font-semibold cursor-pointer text-sm sm:text-base transition-all disabled:pointer-events-none disabled:opacity-50 min-h-12 h-auto py-2.5 rounded-md px-3 flex items-center justify-center gap-2 w-full max-w-full overflow-hidden bg-white text-[#0A0A0A] border border-[#0A0A0A] hover:bg-neutral-50 shadow-none"
        >
          <span className="leading-snug text-center text-balance break-words">
            {addMoreLabel}
          </span>
        </Button>
      ) : null}

      <Button
        type="submit"
        disabled={checkoutDisabled}
        aria-disabled={checkoutLocked || checkoutDisabled}
        className={cn(
          "font-semibold whitespace-nowrap text-base transition-all [&_svg]:pointer-events-none shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] shadow-xs h-12 rounded-md px-3 flex relative items-center w-full",
          checkoutLocked
            ? "bg-neutral-100 text-neutral-400 border border-neutral-200 pointer-events-none cursor-not-allowed hover:bg-neutral-100 justify-center gap-0 opacity-100"
            : "cursor-pointer border border-transparent bg-[#0A0A0A] hover:bg-[#0A0A0A]/90 text-white disabled:pointer-events-none disabled:opacity-50 justify-between gap-3 has-[>svg]:pr-3 [&_svg:not([class*='size-'])]:size-6",
        )}
        onClick={(e) => {
          if (checkoutLocked) {
            e.preventDefault();
            return;
          }
          goCheckout();
        }}
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={isLoading ? "loading" : checkoutLocked ? "locked" : "content"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex justify-center items-center w-full"
          >
            {isLoading ? (
              <Loader size="default" />
            ) : checkoutLocked ? (
              <span className="text-center leading-snug text-neutral-400">
                {t("cart.proceedToCheckout")}
              </span>
            ) : (
              <div className="flex justify-between items-center w-full gap-2">
                <span className="text-left leading-snug whitespace-nowrap">
                  {inquiryMode
                    ? t("cart.sendInquiry")
                    : t("cart.proceedToCheckout")}
                </span>
                <ArrowRight className="size-6 shrink-0" />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Button>
    </div>
  );
}
