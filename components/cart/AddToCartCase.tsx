"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ChevronRight, Minus, Plus, X } from "lucide-react";
import type { Product, ProductVariant, Cart } from "@/lib/shopify/types";
import { producerDisplayName } from "@/lib/producer-display-name";
import { useSelectedVariant } from "@/components/products/variant-selector";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { Loader } from "@/components/ui/loader";
import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { ApproxShipToPrice } from "@/components/product/approx-ship-to-price";
import { useDisplayMoney } from "@/lib/hooks/use-display-money";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AddToCart } from "./add-to-cart";
import { CaseModeSelector } from "./case-mode-selector";
import { MixedCaseWineGallery } from "./mixed-case-wine-gallery";
import { WineSpecsList } from "@/components/product/wine-specs-list";
import { PdpStickyBuyBar } from "@/components/product/pdp-sticky-buy-bar";
import Prose from "@/components/prose";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import { emitOnce } from "@/lib/analytics/emit-once";
import { pricesFromCartAfterAdd } from "@/lib/analytics/cart-event-prices";
import {
  MIX_BOX_OPEN_ATTR,
  setDocumentFlag,
} from "@/lib/pdp/overlay-open";
import { useCartOptional } from "./cart-context";
import {
  buildOptimisticCaseCart,
  requestCartOpen,
} from "@/lib/cart/optimistic-case-cart";
import {
  openWaitlistForCurrentShipTo,
  shipToBlocksPurchase,
} from "@/lib/market/ship-to-client";
import {
  ADD_TO_CART_FETCH_TIMEOUT_MS,
  fetchWithTimeout,
} from "@/lib/cart/cart-merge-client";
import { getDirectBoxPriceMarkupPercent } from "@/lib/commerce/direct-box-pricing";
import {
  changeSelectionBlocksPlus,
  changeSelectionIsComplete,
  changeSelectionRemaining,
  changeSelectionUnitPriceSek,
  mergePrefillQuantities,
  partitionWinesForChangeSelection,
  sumChangeSelectionBoxPriceSek,
} from "@/lib/producer-boxes/change-selection";
import { producerBoxWineTypeLabel } from "@/lib/producer-boxes/contents-line";
import type { AppLocale } from "@/lib/i18n/locale";

/** Producer-box “Ändra urval” handoff into the mixed-case sheet. */
export type ChangeSelectionSheetConfig = {
  initialQuantities: Record<string, number>;
  preferredWineIds: string[];
  /** Direct shipping SEK for one 6-bottle box (same as the card). */
  shippingSek: number;
  producerLabel: string;
};

function trackSixPackRuleFirstAdd() {
  emitOnce("six_pack_rule_viewed:first_add", () => {
    void AnalyticsTracker.trackEvent({
      eventType: "six_pack_rule_viewed",
      eventCategory: "engagement",
      metadata: { surface: "first_add" },
    });
  });
}

type PurchaseMode = "same" | "mixed";

export type ProducerWineRow = {
  id: string;
  wine_name: string;
  vintage: string;
  handle: string;
  base_price_cents: number;
  label_image_path?: string | null;
  image_url: string;
  images: { url: string; alt: string }[];
  description?: string | null;
  description_html?: string | null;
  tasting_notes?: string | null;
  grape_varieties?: string | string[] | null;
  color?: string | null;
  appellation?: string | null;
  terroir?: string | null;
  vinification?: string | null;
  abv?: string | null;
  summary?: string | null;
  producer_name?: string | null;
  producer_region?: string | null;
  available_for_sale?: boolean;
};

const getBaseProductVariant = (product: Product): ProductVariant => {
  return {
    id: product.id,
    title: product.title,
    availableForSale: product.availableForSale,
    selectedOptions: [],
    price: product.priceRange.minVariantPrice,
  };
};

function useSheetSide(): "bottom" | "right" {
  const [side, setSide] = useState<"bottom" | "right">("bottom");
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const apply = () => setSide(mq.matches ? "right" : "bottom");
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return side;
}

function dispatchCartRefresh(cart: unknown) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("cart-refresh", { detail: cart }));
}

function formatGrapes(g: ProducerWineRow["grape_varieties"]): string | null {
  if (g == null) return null;
  if (Array.isArray(g)) return g.map((x) => String(x).trim()).filter(Boolean).join(", ");
  const s = String(g).trim();
  return s || null;
}

function buildWineSpecs(w: ProducerWineRow): Record<string, string> {
  const specs: Record<string, string> = {};
  if (w.producer_region?.trim()) specs["Region"] = w.producer_region.trim();
  if (w.appellation?.trim()) specs["Appellation"] = w.appellation.trim();
  if (w.terroir?.trim()) specs["Terroir"] = w.terroir.trim();
  if (w.vinification?.trim()) specs["Vinification"] = w.vinification.trim();
  if (w.abv?.trim()) specs["ABV"] = w.abv.trim();
  const grapes = formatGrapes(w.grape_varieties);
  if (grapes) specs["Grape varieties"] = grapes;
  if (w.color?.trim()) specs["Color"] = w.color.trim();
  return specs;
}

function MixedCaseQuantityStepper({
  wineId,
  quantity,
  blockPlus,
  onBump,
  compact = false,
  appearance = "dark",
}: {
  wineId: string;
  quantity: number;
  blockPlus: boolean;
  onBump: (id: string, delta: number) => void;
  /** Tighter block for wine detail footer (less vertical space). */
  compact?: boolean;
  /** Light steppers for producer-box change-selection (mockup v2). */
  appearance?: "dark" | "light";
}) {
  const { t } = useTranslations();
  if (appearance === "light") {
    const minusDisabled = quantity <= 0;
    const plusDisabled = blockPlus;
    return (
      <div
        className="flex h-10 w-[7rem] shrink-0 items-center justify-between overflow-hidden rounded-md border border-[#bdbdbd] bg-white"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onBump(wineId, -1)}
          disabled={minusDisabled}
          className={cn(
            "flex h-full w-10 items-center justify-center transition-colors",
            minusDisabled
              ? "cursor-not-allowed text-[#bdbdbd]"
              : "text-[#0a0a0a] hover:bg-[#f0f0f0]",
          )}
          aria-label={t("cart.quantityDecrease")}
        >
          <Minus className="size-4" />
        </button>
        <span className="min-w-[1.75rem] text-center text-[15px] font-medium leading-5 text-[#0a0a0a] tabular-nums">
          {quantity}
        </span>
        <button
          type="button"
          onClick={() => onBump(wineId, 1)}
          disabled={plusDisabled}
          className={cn(
            "flex h-full w-10 items-center justify-center transition-colors",
            plusDisabled
              ? "cursor-not-allowed text-[#bdbdbd]"
              : "text-[#0a0a0a] hover:bg-[#f0f0f0]",
          )}
          aria-label={t("cart.quantityIncrease")}
        >
          <Plus className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "mx-auto flex items-center justify-center overflow-hidden rounded-md border-2 border-black bg-black",
        compact ? "max-w-[200px]" : "max-w-[220px]",
      )}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => onBump(wineId, -1)}
        disabled={quantity <= 0}
        className={cn(
          "border-r border-gray-700 transition-colors hover:bg-gray-900",
          compact ? "px-2.5 py-1.5" : "px-3 py-2.5",
          quantity <= 0 ? "cursor-not-allowed opacity-40" : "",
        )}
        aria-label={t("cart.quantityDecrease")}
      >
        <Minus className={cn("text-white", compact ? "size-3.5" : "h-4 w-4")} />
      </button>
      <div
        className={cn(
          "min-w-[2.75rem] text-center",
          compact ? "px-3 py-1.5" : "px-4 py-2.5",
        )}
      >
        <span
          className={cn(
            "font-semibold text-white tabular-nums",
            compact ? "text-sm" : "text-base",
          )}
        >
          {quantity}
        </span>
      </div>
      <button
        type="button"
        onClick={() => onBump(wineId, 1)}
        disabled={blockPlus}
        className={cn(
          "border-l border-gray-700 transition-colors hover:bg-gray-900",
          compact ? "px-2.5 py-1.5" : "px-3 py-2.5",
          blockPlus ? "cursor-not-allowed opacity-40" : "",
        )}
        aria-label={t("cart.quantityIncrease")}
      >
        <Plus className={cn("text-white", compact ? "size-3.5" : "h-4 w-4")} />
      </button>
    </div>
  );
}

function MixedCaseWineDetailBody({
  wine,
  specs,
  hideTitleBlock = false,
  unitPriceSek,
}: {
  wine: ProducerWineRow;
  specs: Record<string, string>;
  /** When true, wine name/vintage is shown in the shell header; skip duplicate title here. */
  hideTitleBlock?: boolean;
  /** When set (change-selection), show Direct unit price instead of catalog. */
  unitPriceSek?: number;
}) {
  const { t } = useTranslations();
  const { formatSek } = useDisplayMoney();
  const tasting = wine.tasting_notes?.trim();
  const tastingLooksHtml = tasting && /<\s*\w+/.test(tasting);
  const priceSek =
    unitPriceSek ?? b2cWholeKronorFromOre(wine.base_price_cents);

  return (
    <div className="space-y-4 pb-2">
      <MixedCaseWineGallery images={wine.images} className="w-full" />

      {wine.producer_name ? (
        <p className="text-sm text-muted-foreground">{wine.producer_name}</p>
      ) : null}

      <div>
        {!hideTitleBlock ? (
          <h2 className="text-lg font-semibold leading-tight">
            {wine.wine_name}{" "}
            <span className="text-muted-foreground font-normal">{wine.vintage}</span>
          </h2>
        ) : null}
        <p className={cn("text-base font-semibold", !hideTitleBlock && "mt-1")}>
          <ApproxShipToPrice sek={priceSek}>
            {formatSek(priceSek)}
          </ApproxShipToPrice>
          <span className="text-xs font-normal text-muted-foreground">
            {" "}
            {t("cart.wineDetailsPerBottle")}
          </span>
        </p>
      </div>

      {wine.summary?.trim() ? (
        <p className="text-sm font-medium text-foreground/90">{wine.summary.trim()}</p>
      ) : null}

      <WineSpecsList specs={specs} className="text-xs" />

      {wine.description_html?.trim() ? (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            {t("cart.wineDetailsDescription")}
          </h3>
          <Prose html={wine.description_html} className="prose-sm max-w-none" />
        </div>
      ) : wine.description?.trim() ? (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            {t("cart.wineDetailsDescription")}
          </h3>
          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
            {wine.description.trim()}
          </p>
        </div>
      ) : null}

      {tasting ? (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            {t("cart.wineDetailsTastingNotes")}
          </h3>
          {tastingLooksHtml ? (
            <Prose html={tasting} className="prose-sm max-w-none" />
          ) : (
            <p className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
              {tasting}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export interface AddToCartCaseProps {
  product: Product;
  className?: string;
  /** Opens the mixed-case drawer once after mount (e.g. shop -> mixed handoff). */
  initialMixedSheetOpen?: boolean;
  /** Fired when the mixed-case sheet `open` state changes (for shop handoff cleanup). */
  onMixedSheetOpenChange?: (open: boolean) => void;
  /** Only render the mixed-case sheet (no PDP segmented control) - shop handoff. */
  sheetOnly?: boolean;
  /** Renders live UI but blocks cart mutations (dev PDP preview). */
  previewDisabled?: boolean;
  /** Rendered beside the Add case CTA. */
  ctaAside?: ReactNode;
  /** Beside ×6 segments (overrides the default (?) help). */
  segmentsAside?: ReactNode;
  /**
   * Show the (?) case-help trigger beside ×6 segments.
   * PDP hides this (`false`) so help lives in the mix accordion.
   */
  showHelpTrigger?: boolean;
  /** D5c buy column: segments above CTA. */
  segmentsFirst?: boolean;
  /** Analytics surface for add_to_cart.source */
  analyticsSource?: "list" | "product" | "guide";
  /**
   * Producer-box “Ändra urval” mode: Direct pricing, light steppers,
   * box-order list, prefill after load, C4b CTA.
   */
  changeSelection?: ChangeSelectionSheetConfig;
}

/**
 * B2C PDP: choose full case same wine (6) or mixed 6-pack from producer.
 */
export function AddToCartCase({
  product,
  className,
  initialMixedSheetOpen = false,
  onMixedSheetOpenChange,
  sheetOnly = false,
  previewDisabled = false,
  ctaAside,
  segmentsAside,
  showHelpTrigger = true,
  segmentsFirst = false,
  analyticsSource = "product",
  changeSelection,
}: AddToCartCaseProps) {
  if (!product.producerId || product.productType !== "wine") {
    return (
      <AddToCart
        product={product}
        className={className}
        previewDisabled={previewDisabled}
      />
    );
  }

  const { t, context } = useTranslations();
  const locale = context.locale as AppLocale;
  const isDirtywineSite = useB2BModeServerHint();
  const cartApi = useCartOptional();
  const isChangeSelection = Boolean(changeSelection);
  const [mode, setMode] = useState<PurchaseMode>("same");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [detailWineId, setDetailWineId] = useState<string | null>(null);
  const [wines, setWines] = useState<ProducerWineRow[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [winesError, setWinesError] = useState<string | null>(null);
  const [batchAddError, setBatchAddError] = useState<string | null>(null);
  const [loadingWines, setLoadingWines] = useState(false);
  const [isSamePending, startSameTransition] = useTransition();
  const [isBatchPending, startBatchTransition] = useTransition();
  const sheetSide = useSheetSide();
  const [showTapRowHint, setShowTapRowHint] = useState(false);
  /** Once true, the one-time row hint is never shown again this session. */
  const tapRowHintShownThisSessionRef = useRef(false);
  const mixedAutoOpenDoneRef = useRef(false);
  const mainCtaRef = useRef<HTMLButtonElement | null>(null);
  /** Sticky bar: PACT full PDP only (not Dirty Wine, not shop handoff sheetOnly). */
  const showStickyBuyBar = !sheetOnly && !isDirtywineSite;
  const markupPercent = getDirectBoxPriceMarkupPercent();
  const { formatSek } = useDisplayMoney();

  useEffect(() => {
    if (!initialMixedSheetOpen || mixedAutoOpenDoneRef.current) return;
    mixedAutoOpenDoneRef.current = true;
    setMode("mixed");
    setSheetOpen(true);
  }, [initialMixedSheetOpen]);

  useEffect(() => {
    if (!sheetOpen) {
      setShowTapRowHint(false);
      return;
    }
    if (loadingWines || wines.length === 0) return;
    if (tapRowHintShownThisSessionRef.current) return;

    tapRowHintShownThisSessionRef.current = true;
    setShowTapRowHint(true);
    const timer = window.setTimeout(() => {
      setShowTapRowHint(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [sheetOpen, loadingWines, wines.length]);

  const openRowDetail = useCallback((id: string) => {
    setShowTapRowHint(false);
    setDetailWineId(id);
  }, []);

  const selectedVariant = useSelectedVariant(product);
  const pathname = useParams<{ handle?: string }>();
  const searchParams = useSearchParams();

  const { variants } = product;
  const hasNoVariants = variants.length === 0;
  const defaultVariantId = variants.length === 1 ? variants[0]?.id : undefined;
  const selectedVariantId = selectedVariant?.id || defaultVariantId;
  const isTargetingProduct =
    pathname.handle === product.id || searchParams.get("pid") === product.id;

  const resolvedVariant = useMemo(() => {
    if (hasNoVariants) return getBaseProductVariant(product);
    if (!isTargetingProduct && !defaultVariantId) return undefined;
    return variants.find((variant) => variant.id === selectedVariantId);
  }, [
    hasNoVariants,
    product,
    isTargetingProduct,
    defaultVariantId,
    variants,
    selectedVariantId,
  ]);

  const totalSelected = useMemo(
    () => Object.values(quantities).reduce((s, n) => s + n, 0),
    [quantities],
  );

  const detailWine = useMemo(
    () => wines.find((w) => w.id === detailWineId) ?? null,
    [wines, detailWineId],
  );

  const detailSpecs = useMemo(
    () => (detailWine ? buildWineSpecs(detailWine) : {}),
    [detailWine],
  );

  const loadProducerWines = useCallback(() => {
    if (!product.producerId) return;
    setLoadingWines(true);
    setWinesError(null);
    const prefill = changeSelection?.initialQuantities;
    fetch(`/api/producers/${product.producerId}/wines`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.text();
          throw new Error(body || res.statusText);
        }
        return res.json() as Promise<{ wines?: ProducerWineRow[] }>;
      })
      .then((data) => {
        const list = data.wines ?? [];
        setWines(list);
        // Prefill AFTER load — load always zeroed quantities before this mode.
        setQuantities(
          mergePrefillQuantities(
            list.map((w) => w.id),
            prefill,
          ),
        );
        setDetailWineId(null);
      })
      .catch(() => {
        setWinesError(t("cart.loadWinesError"));
        setWines([]);
        setQuantities({});
        setDetailWineId(null);
      })
      .finally(() => setLoadingWines(false));
  }, [changeSelection?.initialQuantities, product.producerId, t]);

  useEffect(() => {
    if (!sheetOpen) return;
    loadProducerWines();
  }, [sheetOpen, loadProducerWines]);

  const bumpQty = (wineId: string, delta: number) => {
    const wine = wines.find((w) => w.id === wineId);
    if (wine?.available_for_sale === false) return;
    setQuantities((prev) => {
      const cur = prev[wineId] ?? 0;
      const sumOthers = Object.entries(prev).reduce(
        (s, [id, q]) => (id === wineId ? s : s + q),
        0,
      );
      const next = Math.max(0, Math.min(6, cur + delta));
      if (delta > 0 && sumOthers + next > 6) return prev;
      if (delta > 0 && changeSelectionBlocksPlus(sumOthers + cur)) return prev;
      return { ...prev, [wineId]: next };
    });
  };

  const changeSelectionBoxPriceSek = useMemo(() => {
    if (!isChangeSelection) return 0;
    return sumChangeSelectionBoxPriceSek(wines, quantities, markupPercent);
  }, [isChangeSelection, markupPercent, quantities, wines]);

  const changeSelectionShippingSek = changeSelection?.shippingSek ?? 0;

  const handleMainCta = () => {
    if (previewDisabled) return;
    if (!resolvedVariant) return;
    if (mode === "mixed") {
      setSheetOpen(true);
      return;
    }
    if (shipToBlocksPurchase()) {
      openWaitlistForCurrentShipTo(
        resolvedVariant.id.replace(/-default$/, ""),
        6,
        {
          title: product.title,
          producerName: producerDisplayName({
            name: product.producerName,
            display_name: product.producerDisplayName,
          }),
        },
      );
      return;
    }

    // Optimistic UI: open cart drawer immediately with local lines while the
    // server add-quantity (+ early-bird getCart) runs in the background.
    const optimisticCart = buildOptimisticCaseCart(
      cartApi?.cart,
      product,
      resolvedVariant,
      6,
    );
    dispatchCartRefresh(optimisticCart);
    requestCartOpen();

    startSameTransition(async () => {
      try {
        const response = await fetchWithTimeout(
          "/api/cart/add-quantity",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              variantId: resolvedVariant.id,
              quantity: 6,
              source: "producer",
            }),
          },
          ADD_TO_CART_FETCH_TIMEOUT_MS,
        );
        if (response.ok) {
          const result = (await response.json()) as { cart?: Cart };
          if (result.cart) dispatchCartRefresh(result.cart);
          const { list_price, unit_price } = pricesFromCartAfterAdd(
            result.cart ?? optimisticCart,
            product.id,
            product,
          );
          void AnalyticsTracker.trackAddToCart(
            product.id,
            product.title,
            list_price,
            {
              quantity: 6,
              source: analyticsSource,
              list_price,
              unit_price,
              price_version: "v1",
            },
          );
          trackSixPackRuleFirstAdd();
        } else {
          // Revert optimistic snapshot on failure (best-effort).
          // Keep optimistic lines when prior cart was empty (guest first add)
          // so a late merge/hydrate 401 path cannot blank the drawer.
          if (cartApi?.cart && (cartApi.cart.totalQuantity ?? 0) > 0) {
            dispatchCartRefresh(cartApi.cart);
          }
          void AnalyticsTracker.trackAddToCartFailed({
            reason: "http_error",
            productId: product.id,
            source: analyticsSource,
            http_status: response.status,
          });
        }
      } catch {
        // Timeout / network: stop spinner; keep optimistic cart for recovery.
        if (cartApi?.cart && (cartApi.cart.totalQuantity ?? 0) > 0) {
          dispatchCartRefresh(cartApi.cart);
        }
        void AnalyticsTracker.trackAddToCartFailed({
          reason: "network_error",
          productId: product.id,
          source: analyticsSource,
        });
      }
    });
  };

  useEffect(() => {
    return () => {
      setDocumentFlag(MIX_BOX_OPEN_ATTR, false);
    };
  }, []);

  const handleConfirmMixed = () => {
    if (previewDisabled) return;
    if (totalSelected !== 6) return;
    setBatchAddError(null);
    startBatchTransition(async () => {
      try {
        const items = Object.entries(quantities)
          .filter(([, q]) => q > 0)
          .map(([id, quantity]) => ({ variantId: id, quantity }));
        const response = await fetch("/api/cart/batch-add", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
        let result: { success?: boolean; cart?: unknown; error?: string } = {};
        try {
          result = (await response.json()) as typeof result;
        } catch {
          /* non-JSON error body */
        }

        if (!response.ok) {
          setBatchAddError(
            typeof result.error === "string" && result.error.trim()
              ? result.error
              : t("cart.addMixedCaseError"),
          );
          void AnalyticsTracker.trackAddToCartFailed({
            reason: "http_error",
            productId: product.id,
            source: analyticsSource,
            http_status: response.status,
          });
          return;
        }

        if (result.cart) {
          dispatchCartRefresh(result.cart);
        }
        const { list_price, unit_price } = pricesFromCartAfterAdd(
          result.cart as Cart | undefined,
          product.id,
          product,
        );
        void AnalyticsTracker.trackAddToCart(
          product.id,
          product.title,
          list_price,
          {
            quantity: totalSelected,
            source: analyticsSource,
            list_price,
            unit_price,
            price_version: "v1",
          },
        );
        trackSixPackRuleFirstAdd();
        setDetailWineId(null);
        setSheetOpen(false);
        setDocumentFlag(MIX_BOX_OPEN_ATTR, false);
        if (isChangeSelection) {
          requestCartOpen();
        }
      } catch {
        setBatchAddError(t("cart.networkError"));
        void AnalyticsTracker.trackAddToCartFailed({
          reason: "network_error",
          productId: product.id,
          source: analyticsSource,
        });
      }
    });
  };

  const handleSheetOpenChange = (open: boolean) => {
    setSheetOpen(open);
    setDocumentFlag(MIX_BOX_OPEN_ATTR, open);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("mix-box-open-change", { detail: { open } }),
      );
    }
    onMixedSheetOpenChange?.(open);
    if (open) {
      setBatchAddError(null);
    } else {
      setDetailWineId(null);
      setBatchAddError(null);
    }
  };

  const closeMixedCaseSheet = useCallback(() => {
    setDetailWineId(null);
    setBatchAddError(null);
    setSheetOpen(false);
  }, []);

  const producerLabelForSheet =
    changeSelection?.producerLabel ??
    producerDisplayName({
      name: product.producerName,
      display_name: product.producerDisplayName,
    });

  const listPanelProps = {
    loadingWines,
    winesError,
    wines,
    quantities,
    totalSelected,
    bumpQty,
    onOpenDetail: openRowDetail,
    producerName: producerLabelForSheet,
    mixedCaseHeader: true as const,
    mixedCaseHeaderSheetSide: sheetSide,
    showTapRowHint,
    onCloseMixedCase: closeMixedCaseSheet,
    changeSelectionMode: isChangeSelection,
    preferredWineIds: changeSelection?.preferredWineIds ?? [],
    shippingSek: changeSelectionShippingSek,
    boxPriceSek: changeSelectionBoxPriceSek,
    locale,
    markupPercent,
  };

  const detailUnitPrice = (wine: ProducerWineRow) =>
    isChangeSelection
      ? changeSelectionUnitPriceSek(wine.base_price_cents, markupPercent)
      : undefined;

  const changeSelectionComplete = changeSelectionIsComplete(totalSelected);
  const footerCtaLabel = isChangeSelection
    ? changeSelectionComplete
      ? t("cart.changeSelectionAddWithPrice", {
          price: formatSek(changeSelectionBoxPriceSek, { round: "round" }),
        })
      : t("cart.changeSelectionSelectMore", {
          n: changeSelectionRemaining(totalSelected),
        })
    : t("cart.addMixedCase");

  const mixedCaseSheet = (
      <Sheet modal={false} open={sheetOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent
          side={sheetSide}
          className={cn(
            "flex min-h-0 flex-col gap-0 p-0",
            sheetSide === "bottom" &&
              "h-[100dvh] max-h-[100dvh] min-h-0 w-full rounded-t-2xl rounded-b-none border-x-0",
            sheetSide === "right" &&
              cn(
                "h-[100dvh] max-h-[100dvh] w-full transition-[max-width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
                detailWineId ? "sm:max-w-4xl" : "sm:max-w-md",
              ),
          )}
        >
          {sheetSide === "right" ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-row overflow-hidden">
              <div
                className={cn(
                  "flex h-full min-h-0 min-w-0 flex-col overflow-hidden transition-[flex-basis] duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)]",
                  detailWineId
                    ? "basis-1/2 shrink-0 grow-0"
                    : "min-w-0 basis-full shrink grow",
                )}
              >
                <MixedCaseWineListPanel {...listPanelProps} />
              </div>
              <div
                className={cn(
                  "flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background transition-[flex-basis] duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)]",
                  detailWineId
                    ? "basis-1/2 shrink-0 grow-0 border-l border-border"
                    : "basis-0 shrink-0 grow-0 overflow-hidden border-l-0",
                )}
              >
                {detailWine ? (
                  <MixedCaseWineDetailPanel
                    wine={detailWine}
                    specs={detailSpecs}
                    quantity={quantities[detailWine.id] ?? 0}
                    totalSelected={totalSelected}
                    bumpQty={bumpQty}
                    onBack={() => setDetailWineId(null)}
                    layout="desktop-split"
                    stepperAppearance={isChangeSelection ? "light" : "dark"}
                    unitPriceSek={detailUnitPrice(detailWine)}
                  />
                ) : (
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-6 text-sm text-muted-foreground">
                    {t("cart.wineDetailsSelectPrompt")}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
              <MixedCaseWineListPanel {...listPanelProps} />
              {/*
                Must stay under SheetContent in the DOM. Portaling to document.body
                made Radix treat taps as outside the sheet and closed the whole drawer.
              */}
              <AnimatePresence>
                {sheetOpen && sheetSide === "bottom" && detailWineId && detailWine ? (
                  <motion.div
                    key="mixed-case-detail-in-sheet"
                    className="pointer-events-none fixed inset-0 z-[60] flex flex-col"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <button
                      type="button"
                      aria-label={t("cart.closeWineDetails")}
                      className="pointer-events-auto absolute inset-0 bg-black/70"
                      onClick={() => setDetailWineId(null)}
                    />
                    <div className="pointer-events-none relative z-[1] flex min-h-0 flex-1 flex-col justify-end">
                      <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={`mixed-case-detail-${detailWine.id}`}
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                        exit={{ y: "100%" }}
                        transition={{
                          duration: 0.32,
                          ease: [0.32, 0.72, 0, 1],
                        }}
                        className="pointer-events-auto flex h-[100dvh] max-h-[100dvh] w-full min-h-0 flex-col overflow-x-hidden rounded-t-2xl border-t border-border bg-background shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
                      >
                        <div className="flex h-full min-h-0 min-w-0 flex-1 basis-0 flex-col pt-[env(safe-area-inset-top)]">
                          <MixedCaseWineDetailPanel
                            wine={detailWine}
                            specs={detailSpecs}
                            quantity={quantities[detailWine.id] ?? 0}
                            totalSelected={totalSelected}
                            bumpQty={bumpQty}
                            onBack={() => setDetailWineId(null)}
                            layout="mobile-fullscreen"
                            stepperAppearance={isChangeSelection ? "light" : "dark"}
                            unitPriceSek={detailUnitPrice(detailWine)}
                          />
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          )}

          {batchAddError ? (
            <div
              className="shrink-0 border-t border-destructive/30 bg-destructive/10 px-6 py-3"
              role="alert"
            >
              <p className="text-sm text-destructive">{batchAddError}</p>
            </div>
          ) : null}

          <SheetFooter className="shrink-0 border-t border-border bg-background px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              className={cn(
                "w-full text-white",
                isChangeSelection
                  ? "h-12 rounded-md bg-[#0a0a0a] text-[15px] font-semibold leading-5 hover:bg-[#0a0a0a]/90 disabled:opacity-50"
                  : "bg-black hover:bg-black/90",
              )}
              disabled={
                totalSelected !== 6 || isBatchPending || loadingWines
              }
              onClick={handleConfirmMixed}
            >
              {isBatchPending ? (
                <Loader size="default" />
              ) : (
                footerCtaLabel
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
  );

  if (sheetOnly) {
    return mixedCaseSheet;
  }

  const isSoldOut = !product.availableForSale;

  return (
    <div className={cn("w-full", className)}>
      <CaseModeSelector
        mode={mode}
        onModeChange={setMode}
        onConfirm={handleMainCta}
        disabled={
          !resolvedVariant ||
          isSoldOut ||
          (mode === "mixed" && isBatchPending)
        }
        pending={mode === "same" && isSamePending}
        ctaAside={ctaAside}
        segmentsAside={segmentsAside}
        showHelpTrigger={showHelpTrigger}
        segmentsFirst={segmentsFirst}
        ctaRef={mainCtaRef}
        productId={
          analyticsSource === "product" ? product.id : undefined
        }
        label={
          !resolvedVariant
            ? t("product.selectOne")
            : isSoldOut
              ? t("product.outOfStock")
              : // PACT: Köp/Buy. Dirty Wine keeps Reservera / Reserve.
                isDirtywineSite
                ? t("shop.reserveDirty")
                : t("shop.buy")
        }
      />

      {mixedCaseSheet}

      {showStickyBuyBar ? (
        <PdpStickyBuyBar
          product={product}
          mainCtaRef={mainCtaRef}
          onBuy={handleMainCta}
          disabled={
            !resolvedVariant ||
            isSoldOut ||
            (mode === "mixed" && isBatchPending)
          }
          pending={mode === "same" && isSamePending}
          mixBoxOpen={sheetOpen}
        />
      ) : null}
    </div>
  );
}

function MixedCaseWineListPanel({
  loadingWines,
  winesError,
  wines,
  quantities,
  totalSelected,
  bumpQty,
  onOpenDetail,
  producerName,
  mixedCaseHeader = false,
  mixedCaseHeaderSheetSide,
  showTapRowHint = false,
  onCloseMixedCase,
  changeSelectionMode = false,
  preferredWineIds = [],
  shippingSek = 0,
  boxPriceSek = 0,
  locale = "sv",
  markupPercent = getDirectBoxPriceMarkupPercent(),
}: {
  loadingWines: boolean;
  winesError: string | null;
  wines: ProducerWineRow[];
  quantities: Record<string, number>;
  totalSelected: number;
  bumpQty: (id: string, d: number) => void;
  onOpenDetail: (id: string) => void;
  producerName?: string | null;
  mixedCaseHeader?: boolean;
  /** Controls top padding for sticky list header (align with sheet close on desktop). */
  mixedCaseHeaderSheetSide?: "bottom" | "right";
  showTapRowHint?: boolean;
  /** Close the mixed-case sheet (list view). */
  onCloseMixedCase?: () => void;
  changeSelectionMode?: boolean;
  preferredWineIds?: string[];
  shippingSek?: number;
  boxPriceSek?: number;
  locale?: AppLocale;
  markupPercent?: number;
}) {
  const { t } = useTranslations();
  const { formatSek } = useDisplayMoney();
  const selectedCaseTotalCents = useMemo(
    () =>
      wines.reduce(
        (sum, w) => sum + (quantities[w.id] ?? 0) * w.base_price_cents,
        0,
      ),
    [wines, quantities],
  );

  const { boxWines, moreWines } = useMemo(() => {
    if (!changeSelectionMode) {
      return { boxWines: wines, moreWines: [] as ProducerWineRow[] };
    }
    return partitionWinesForChangeSelection(wines, preferredWineIds);
  }, [changeSelectionMode, preferredWineIds, wines]);

  const renderWineRow = (w: ProducerWineRow) => {
    const q = quantities[w.id] ?? 0;
    const soldOut = w.available_for_sale === false;
    const blockPlus = soldOut || q >= 6 || totalSelected >= 6;
    const unitSek = changeSelectionMode
      ? changeSelectionUnitPriceSek(w.base_price_cents, markupPercent)
      : b2cWholeKronorFromOre(w.base_price_cents);
    const typeLabel = changeSelectionMode
      ? producerBoxWineTypeLabel(w.color, locale)
      : null;
    const selected = changeSelectionMode && q >= 1;

    return (
      <li
        key={w.id}
        className={cn(
          "flex items-stretch gap-2 rounded-md",
          changeSelectionMode
            ? cn(
                "border",
                selected ? "border-[#0a0a0a]" : "border-[#bdbdbd]",
              )
            : "rounded-lg border border-border",
          soldOut && "opacity-60",
        )}
      >
        <div
          role="button"
          tabIndex={0}
          className={cn(
            "flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 text-left outline-none ring-offset-background transition-colors",
            "focus-visible:ring-2 focus-visible:ring-ring",
            !changeSelectionMode &&
              "hover:bg-[color:var(--color-background-secondary,hsl(var(--secondary)))]",
          )}
          aria-label={t("cart.wineDetailsOpenAria", {
            name: w.wine_name,
            vintage: w.vintage,
          })}
          onClick={() => onOpenDetail(w.id)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            onOpenDetail(w.id);
          }}
        >
          {/* pointer-events-none so wheel scroll hits the scroll parent, not inert media/text nodes */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={w.image_url}
            alt=""
            draggable={false}
            className={cn(
              "pointer-events-none shrink-0 rounded object-contain bg-[#faf5ee]",
              changeSelectionMode
                ? "h-12 w-10 sm:h-12 sm:w-11"
                : "size-14",
            )}
          />
          <div className="pointer-events-none min-w-0 flex-1 py-0.5">
            <p className="text-sm font-medium leading-5">
              {w.wine_name}{" "}
              <span className="text-[#737373] font-normal">{w.vintage}</span>
            </p>
            <p className="mt-0.5 text-xs leading-4 text-[#737373]">
              {soldOut ? (
                t("product.outOfStock")
              ) : changeSelectionMode ? (
                <>
                  {typeLabel ? `${typeLabel} · ` : null}
                  <ApproxShipToPrice sek={unitSek}>
                    {formatSek(unitSek, { round: "round" })}
                  </ApproxShipToPrice>
                </>
              ) : (
                <ApproxShipToPrice sek={unitSek}>
                  {formatSek(unitSek)}
                </ApproxShipToPrice>
              )}
            </p>
          </div>
          <ChevronRight
            className={cn(
              "pointer-events-none size-5 shrink-0 text-[color:var(--color-text-secondary,hsl(var(--muted-foreground)))]",
              changeSelectionMode && "hidden sm:block",
            )}
            aria-hidden
          />
        </div>
        <div className="flex shrink-0 items-center pr-2">
          {!soldOut ? (
            <MixedCaseQuantityStepper
              wineId={w.id}
              quantity={q}
              blockPlus={blockPlus}
              onBump={bumpQty}
              appearance={changeSelectionMode ? "light" : "dark"}
            />
          ) : null}
        </div>
      </li>
    );
  };

  const listBody = (
    <>
      {loadingWines ? (
        <div className="flex justify-center py-12">
          <Loader size="default" />
        </div>
      ) : winesError ? (
        <p className="text-sm text-destructive">{winesError}</p>
      ) : wines.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("cart.noWinesForProducer")}
        </p>
      ) : changeSelectionMode ? (
        <div className="space-y-1.5">
          <ul className="space-y-1.5">{boxWines.map(renderWineRow)}</ul>
          {moreWines.length > 0 ? (
            <>
              <p
                className={cn(
                  "text-xs font-medium leading-4 text-[#737373]",
                  mixedCaseHeaderSheetSide === "bottom"
                    ? "pb-2 pt-4"
                    : "pb-1.5 pt-3",
                )}
              >
                {t("cart.changeSelectionMoreFrom", {
                  producer: producerName ?? "",
                })}
              </p>
              <ul className="space-y-1.5">{moreWines.map(renderWineRow)}</ul>
            </>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-4">{wines.map(renderWineRow)}</ul>
      )}
    </>
  );

  if (mixedCaseHeader) {
    const producerFallback =
      producerName?.trim() ||
      (locale === "en" ? "this producer" : "denna producent");
    const title = changeSelectionMode
      ? t("cart.changeSelectionTitle", { producer: producerFallback })
      : t("cart.mixedCaseTitle");
    const descriptionResolved = changeSelectionMode
      ? t("cart.changeSelectionDescription", {
          producer: producerFallback,
        })
      : t("cart.mixedCaseDescription", {
          producer: producerFallback,
        });

    const boxPriceLabel = formatSek(boxPriceSek, { round: "round" });
    const totalInclLabel = formatSek(boxPriceSek + shippingSek, {
      round: "round",
    });
    const catalogTotalSek = b2cWholeKronorFromOre(selectedCaseTotalCents);
    const priceLineTemplate = t("cart.changeSelectionPriceLine", {
      boxPrice: "{{BOX}}",
      totalPrice: "{{TOTAL}}",
    });
    const [priceLineBefore = "", priceLineRest = ""] =
      priceLineTemplate.split("{{BOX}}");
    const [priceLineMid = "", priceLineAfter = ""] =
      priceLineRest.split("{{TOTAL}}");

    return (
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div
          className={cn(
            "sticky top-0 z-10 shrink-0 border-b border-border bg-background px-6 pb-3",
            mixedCaseHeaderSheetSide === "bottom"
              ? "pt-[max(1.25rem,env(safe-area-inset-top))]"
              : "pt-4",
          )}
        >
          {onCloseMixedCase ? (
            <div className="mb-3 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5 -mr-2 h-9 text-muted-foreground hover:text-foreground"
                onClick={onCloseMixedCase}
              >
                <X className="size-4 shrink-0" aria-hidden />
                {t("cart.closeDialog")}
              </Button>
            </div>
          ) : null}
          <SheetHeader className="space-y-1 text-left pr-8">
            <SheetTitle className="text-lg font-semibold leading-6">
              {title}
            </SheetTitle>
            <SheetDescription className="text-sm leading-5 text-[#737373]">
              {descriptionResolved}
            </SheetDescription>
          </SheetHeader>
          <p className="mt-3 text-sm font-semibold leading-5 tabular-nums">
            {t("cart.mixedCaseBottlesSelected", { n: totalSelected })}
          </p>
          {changeSelectionMode ? (
            <p className="mt-1 text-sm leading-5 text-foreground">
              {priceLineBefore}
              <strong className="font-semibold tabular-nums">
                <ApproxShipToPrice sek={boxPriceSek}>
                  {boxPriceLabel}
                </ApproxShipToPrice>
              </strong>
              {priceLineMid}
              <strong className="font-semibold tabular-nums">
                <ApproxShipToPrice sek={boxPriceSek + shippingSek}>
                  {totalInclLabel}
                </ApproxShipToPrice>
              </strong>
              {priceLineAfter}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("cart.mixedCaseTotal", {
                price: formatSek(catalogTotalSek),
              })}
            </p>
          )}
          {showTapRowHint ? (
            <p className="mt-2 text-xs text-muted-foreground" role="status">
              {t("cart.mixedCaseTapHint")}
            </p>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-6 py-4">
          {listBody}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-6 py-4">
      {listBody}
    </div>
  );
}

function MixedCaseWineDetailPanel({
  wine,
  specs,
  quantity,
  totalSelected,
  bumpQty,
  onBack,
  layout = "desktop-split",
  stepperAppearance = "dark",
  unitPriceSek,
}: {
  wine: ProducerWineRow;
  specs: Record<string, string>;
  quantity: number;
  totalSelected: number;
  bumpQty: (id: string, d: number) => void;
  onBack: () => void;
  layout?: "desktop-split" | "mobile-fullscreen";
  stepperAppearance?: "dark" | "light";
  unitPriceSek?: number;
}) {
  const { t } = useTranslations();
  const blockPlus = quantity >= 6 || totalSelected >= 6;
  const titleId = `mixed-case-detail-${wine.id}`;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 basis-0 flex-col">
      <div
        className={cn(
          "flex shrink-0 items-center gap-2 border-b border-border px-4",
          layout === "desktop-split"
            ? "pb-3 pt-4 pr-12"
            : "py-3 pr-14 pt-2",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 gap-1 px-2 text-foreground"
          onClick={onBack}
        >
          ‹ {t("cart.wineDetailsBack")}
        </Button>
        {layout === "mobile-fullscreen" ? (
          <p
            id={titleId}
            className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"
          >
            {wine.wine_name} {wine.vintage}
          </p>
        ) : null}
      </div>
      <div
        data-mixed-case-detail-scroll
        className="min-h-0 flex-1 basis-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-4 [-webkit-overflow-scrolling:touch] [transform:translateZ(0)]"
      >
        <MixedCaseWineDetailBody
          wine={wine}
          specs={specs}
          hideTitleBlock={layout === "mobile-fullscreen"}
          unitPriceSek={unitPriceSek}
        />
      </div>
      <div
        className={cn(
          "shrink-0 border-t border-border bg-background px-4 py-2",
          layout === "mobile-fullscreen" &&
            "pb-[max(0.5rem,env(safe-area-inset-bottom))]",
        )}
      >
        <p className="mb-1 text-center text-[11px] leading-tight text-muted-foreground">
          {t("cart.wineDetailsBottlesInCase")}
        </p>
        <MixedCaseQuantityStepper
          wineId={wine.id}
          quantity={quantity}
          blockPlus={blockPlus}
          onBump={bumpQty}
          compact
          appearance={stepperAppearance}
        />
      </div>
    </div>
  );
}
