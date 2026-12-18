"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
  useCallback,
} from "react";
import { CartMergeModal } from "@/components/cart/cart-merge-modal";
import { CheckoutEmailAuth } from "@/components/checkout/checkout-email-auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { meetsAgeRequirement, resolveMarketAgeMinimum } from "@/lib/age-limits";
import { PRICE_VERSION } from "@/lib/analytics/price-version";
import { pricesFromCheckoutCart } from "@/lib/analytics/cart-event-prices";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import Link from "next/link";
import { homeDeliveryGuidePath } from "@/lib/guides/home-delivery-guide";
import type { Cart, CartItem } from "@/lib/shopify/types";
import {
  DIRECT_BOX_DEFAULT_SHIPPING_PER_BOX_ORE,
  directBoxCountFromBottles,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import {
  catalogUnitSekFromCartLine,
  sumDirectBoxCartMoney,
} from "@/lib/commerce/direct-box-cart-subtotal";
import { producerDisplayName } from "@/lib/producer-display-name";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProfileInfoModal } from "@/components/checkout/profile-info-modal";
import { PaymentMethodSelectorB2B } from "@/components/checkout/payment-method-selector-b2b";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ReservationLoadingModal } from "@/components/checkout/reservation-loading-modal";
import {
  StripePaymentSection,
  warmStripeJs,
  type PrefetchedStripeIntent,
  type StripeConfirmResult,
} from "@/components/checkout/stripe-payment-section";
import type { CheckoutQuote } from "@/lib/checkout/checkout-quote";
import {
  DualOfferCheckoutPanel,
  DualOfferPurchaseActions,
  buildSharedPalletBindCopy,
  type DualOfferPurchaseActionsModel,
} from "@/components/checkout/dual-offer-checkout-panel";
import type { OfferCheckoutSessionState } from "@/lib/checkout/offer-acceptance";
import { formatOfferSek } from "@/lib/checkout/dual-offer-display";
import {
  isDualOfferReviewCheckoutActive,
  mayRunLegacySharedPalletPaymentUi,
  mayStartSharedPalletCardSave,
} from "@/lib/checkout/dual-offer-checkout-isolation";
import { sharedPalletLinkEnabled } from "@/lib/checkout/shared-pallet-stripe-link";
import {
  customerZoneSaveErrorMessage,
  dualOfferMsg,
} from "@/lib/checkout/dual-offer-customer-copy";
import {
  checkoutChargeTimingMessageKey,
  checkoutPaymentModeMatchesChannel,
  checkoutPlaceOrderCtaMessageKey,
  expectedCheckoutPaymentMode,
} from "@/lib/checkout/charge-timing-copy";
import {
  GUEST_ENSURE_SESSION_TIMEOUT_MS,
  resolveGuestEnsureSessionOutcome,
  shouldClearGuestEnsureAttemptOnCleanup,
} from "@/lib/checkout/guest-ensure-session-client";
import {
  CHECKOUT_FETCH_TIMEOUT_MS,
  checkoutFlagsAfterCartSettled,
  emptyCheckoutCartPlaceholder,
  planCheckoutHydrate,
  shouldCheckoutRunInitialMerge,
  shouldShowCheckoutCartSkeleton,
} from "@/lib/checkout/checkout-cart-hydrate";
import { fetchWithTimeout } from "@/lib/cart/cart-merge-client";
import { toast } from "sonner";
import {
  MapPin,
  AlertCircle,
  Check,
  ArrowRight,
  FileText,
} from "lucide-react";
import { ensureVisitorIdentity } from "@/lib/analytics/visitor-identity";
import {
  isInternalDevice,
  setInternalDevice,
} from "@/lib/analytics/internal-device";
import {
  CHECKOUT_STARTED_KEY,
  ageVerificationPassedKey,
  ageVerificationShownKey,
  clearCheckoutAnalyticsSession,
  deliveryCapturedEmitKey,
  contactCapturedEmitKey,
  emitOnce,
  postalStartedEmitKey,
  termsAcceptedEmitKey,
  checkoutStepViewedKey,
  checkoutStepCompletedKey,
  checkoutAbandonedEmitKey,
} from "@/lib/analytics/once-per-session";
import {
  deliveryLinesForAnalytics,
  missingCheckoutFields,
  postalDraftAnalytics,
} from "@/lib/analytics/checkout-draft-metadata";
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import {
  mapCheckoutStepToFunnelStep,
  postalPrefixFromRaw,
  trackCheckoutError,
} from "@/lib/analytics/checkout-errors";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { formatCartLinePrice } from "@/lib/shopping-context/format";
import { resolveWineImageSrc } from "@/lib/cart/wine-image-url";
import { localizeCartDiscountLabel } from "@/lib/cart/discount-label";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import {
  clearZoneCache,
  isLikelyStockholmAreaPostal,
  preferDeliveryZoneWithAcceptingPallet,
  sanitizeDeliveryCityForZoneMatch,
  type PalletInfo,
} from "@/lib/zone-matching";
import {
  ShareBottlesDialog,
  type ShareAllocation,
} from "@/components/checkout/share-bottles-dialog";
import {
  allocatePactRedemptionPoints,
  calculateBoostAwareMaxRedemption,
} from "@/lib/membership/pact-points-redemption-math";
import { isPactPointsConversionCoupon } from "@/lib/membership/pact-points-conversion";
import { isPromoDiscountReducedByConversionHalfCap } from "@/lib/discount-codes";
import { cn } from "@/lib/utils";
import { isProducerSourcedWine } from "@/lib/commerce/direct-box-delivery";
import {
  defaultFulfillmentChannel,
  requiresSelectedPallet,
  type FulfillmentChannel,
} from "@/lib/commerce/fulfillment-channel";
import type { DirectBoxUiAvailability } from "@/lib/commerce/direct-box-ui-contract";
import {
  mayOpenComplianceWithoutPallet,
  resolveCheckoutZoneMatchForAvailability,
  resolveFulfillmentPostalAvailability,
  shouldShowNoPickupForCart,
} from "@/lib/commerce/fulfillment-postal-availability";
import { DirectBoxDeliveryPromise } from "@/components/commerce/direct-box-delivery-promise";
import type { ProducerValidation } from "@/lib/checkout-validation";
import { Checkbox } from "@/components/ui/checkbox";
import {
  getCountryCodeFromProfileCountry,
  getCountryDisplayName,
  getCountryMarketMode,
  isValidUsStateCode,
  listUsStateCodesSorted,
} from "@/lib/countries";
import { isUsConditionalReservationsEnabledClient } from "@/lib/market/feature-flags";
import { useShoppingContext } from "@/lib/context/shopping-context-provider";
import { localizedPathsForLocale } from "@/lib/i18n/localized-paths";
import { useDisplayMoney } from "@/lib/hooks/use-display-money";
import type { ResolvedActiveGeoZone } from "@/lib/market/resolve-active-geo-zone";
import {
  isZoneDeliveryCompleteForActiveGeo,
  userZoneRowToDeliveryLines,
  type UserZoneAddressTemplate,
  type ZoneDeliveryLines,
} from "@/lib/checkout/user-zone-delivery-template";
import {
  profileAddressToDeliveryLines,
  resolveDeliveryAfterProfileSave,
  resolveEffectiveCheckoutDelivery,
} from "@/lib/checkout/resolve-delivery-after-profile-save";
import { buildCheckoutEditDeliveryDraft } from "@/lib/checkout/profile-modal-form-seed";
import {
  shouldClearDeliveryDraftOnSeed,
  shouldResetAddressFocusWhenDraftMissing,
} from "@/lib/checkout/address-step-seed";
import {
  clearCheckoutSessionDrafts,
  clearStoredFulfillmentChannel,
  clearStoredPostalDraft,
  mergeProfileContactIntoDelivery,
  readStoredFulfillmentChannel,
  readStoredFulfillmentPostal,
  readStoredFulfillmentUserSet,
  readStoredPostalDraft,
  resolveCheckoutShoppingLocationLabel,
  resolveFulfillmentChannelAfterReload,
  shouldResetFulfillmentOnPostalChange,
  storeFulfillmentChannel,
  storePostalDraft,
} from "@/lib/checkout/resolve-checkout-zone-from-postal";
import {
  checkoutContactBlockReason,
  isCheckoutContactComplete,
  isCheckoutEmailComplete,
  isCheckoutPhoneComplete,
  isCheckoutStreetComplete,
} from "@/lib/checkout/delivery-contact";
import {
  formatCheckoutShippingLabel,
  resolveCheckoutShippingLabelState,
} from "@/lib/checkout/shipping-label";
import {
  checkoutCtaMissingPostalHintKey,
  resolveCheckoutShippingSummaryDisplay,
  resolveCheckoutSummaryTotalSek,
  shippingSummaryUnavailableMessageKey,
} from "@/lib/checkout/shipping-summary-display";
import {
  buildCheckoutQuoteRequestBody,
  checkoutHasShippingQuoteContext,
  isQuoteBoundToChannel,
  shouldBlockCheckoutOnQuote,
  type QuoteUiStatus,
} from "@/lib/commerce/direct-box-quote-ui-contract";
import {
  computeDeliveryCompleteForAgeUnlock,
  isCheckoutPurchaseBlockedByQuote,
} from "@/lib/commerce/delivery-complete-gates";
import {
  trackCheckoutStepBlocked,
  trackShippingQuoteFailed,
  trackShippingPreviewFailed,
  type CheckoutBlockReason,
} from "@/lib/analytics/checkout-block-events";
import { getAnalyticsSessionId } from "@/lib/analytics/event-tracker";
import { resolveDisplayShippingSek } from "@/lib/checkout/shipping-preview";
import {
  resolveShippingDisplayPending,
  resolveShippingPreviewRetryVisible,
} from "@/lib/checkout/shipping-display-pending";
import {
  resolveChannelDisplaySubtotalSek,
  resolveCheckoutPricingChannel,
  selectChannelBoundQuote,
  shouldShowDirectBoxLinePrices,
} from "@/lib/checkout/channel-display-totals";
import { scrubCheckoutDobFromBrowserStorage } from "@/lib/checkout/scrub-checkout-dob-storage";


interface UserProfile {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  address?: string;
  city?: string;
  postal_code?: string;
  country?: string;
  region?: string;
  date_of_birth?: string;
  created_at: string;
}

function CheckoutContent({
  platformOpen,
  directBoxCheckoutEnabled = false,
  directBoxAvailability = {
    offered: false,
    deliverySelectable: false,
    reason: "flag_off" as const,
    messageKey: null,
  },
  dualOfferCompareSurfaceAllowed = false,
  palletCloseSwitchDirect = null,
}: {
  platformOpen: boolean;
  /** Server-gated; default false — shared_pallet behaviour unchanged. */
  directBoxCheckoutEnabled?: boolean;
  /** Server-derived carrier/quote availability — no env secrets. */
  directBoxAvailability?: DirectBoxUiAvailability;
  /**
   * Dual-offer compare panel (test/preview only). Default false — OFF checkout
   * unchanged. Never enables DIRECT_BOX or live dual payment.
   */
  dualOfferCompareSurfaceAllowed?: boolean;
  /**
   * Pallet-close switch-to-direct entry (server-resolved). Requires DIRECT flag;
   * forces a new quote + explicit acceptance.
   */
  palletCloseSwitchDirect?: {
    reservationId: string;
    requireNewQuote: true;
    requireExplicitAcceptance: true;
    preferredFulfillment: "direct_box";
  } | null;
}) {
  const { t, context: shopping } = useShoppingContext();
  const paths = localizedPathsForLocale(shopping.locale);
  const { formatSek } = useDisplayMoney();
  const countryDisplayLocale = shopping.locale === "sv" ? "sv" : "en";
  const uiLocalizationEnabled = shopping.uiLocalizationEnabled;
  const [cart, setCart] = useState<Cart | null>(null);
  /** True after the first /api/crowdvine/cart attempt finishes (ok or error). */
  const [cartFetchDone, setCartFetchDone] = useState(false);
  /**
   * OTP / post-auth merge gate: false while merge+cart must finish before an
   * empty cart is shown. Initial paint sets this true without awaiting merge
   * (CartProvider merges in the background — see shouldCheckoutRunInitialMerge).
   */
  const [postAuthCartReady, setPostAuthCartReady] = useState(false);
  /** Set when cart fetch timed out or failed — show retry instead of hanging. */
  const [cartLoadError, setCartLoadError] = useState<string | null>(null);
  const formatChargedAmount = useCallback(
    (amount: number, currencyCode?: string | null) =>
      formatCartLinePrice(
        amount,
        currencyCode ||
          cart?.cost?.totalAmount?.currencyCode ||
          shopping.currencyCode,
        shopping.locale,
      ),
    [cart?.cost?.totalAmount?.currencyCode, shopping.currencyCode, shopping.locale],
  );
  const [loading, setLoading] = useState(true);
  const [zoneLoading, setZoneLoading] = useState(false);
  /** True when zone match exceeded the client watchdog (AC3 — never hang). */
  const [zoneTimedOut, setZoneTimedOut] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [isStripeConfirming, setIsStripeConfirming] = useState(false);
  const [isFinalizingReservation, setIsFinalizingReservation] = useState(false);
  const [paymentMode, setPaymentMode] = useState<
    "setup_intent" | "payment_intent" | null
  >(null);
  const [stripeIntentId, setStripeIntentId] = useState<string | null>(null);
  const [stripeConfirmFn, setStripeConfirmFn] = useState<
    (() => Promise<StripeConfirmResult>) | null
  >(null);
  const [stripeError, setStripeError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  /** Stable for this checkout mount — sent on every confirm for server dedupe. */
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `chk_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
  );
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  /** Open-platform: last ensure-session error (no login wall). */
  const [guestSessionError, setGuestSessionError] = useState<string | null>(
    null,
  );
  /** Existing account: show OTP login instead of auto-session. */
  const [guestRequiresLogin, setGuestRequiresLogin] = useState(false);
  const [guestSessionPending, setGuestSessionPending] = useState(false);
  const [guestRetryNonce, setGuestRetryNonce] = useState(0);
  const guestEnsureAttemptedRef = useRef<string | null>(null);
  /** Bumps on cleanup so stale error UI does not overwrite a newer attempt. */
  const guestEnsureGenRef = useRef(0);
  const checkoutTRef = useRef(t);
  checkoutTRef.current = t;
  const [cartMergeOpen, setCartMergeOpen] = useState(false);
  const [cartMergeLoading, setCartMergeLoading] = useState(false);
  const [activeShop, setActiveShop] = useState<ResolvedActiveGeoZone | null>(
    null,
  );
  const [zoneAddressRow, setZoneAddressRow] =
    useState<UserZoneAddressTemplate | null>(null);
  const [zoneTemplatesLoaded, setZoneTemplatesLoaded] = useState(false);
  const [deliveryDraft, setDeliveryDraft] = useState<ZoneDeliveryLines | null>(
    () => {
      if (typeof window === "undefined") return null;
      const stored = readStoredPostalDraft();
      if (!stored) return null;
      return {
        street: stored.street ?? "",
        city: stored.city ?? "",
        postal: stored.postal,
        countryCode: stored.countryCode ?? "SE",
        regionCode: stored.regionCode ?? null,
        fullName: stored.fullName ?? null,
        phone: stored.phone ?? null,
        email: stored.email ?? null,
      };
    },
  );
  // Payment method selection removed - payment happens when pallet fills
  const [selectedPallet, setSelectedPallet] = useState<PalletInfo | null>(null);
  const checkoutCompletedRef = useRef(false);
  const paymentStepCompletedRef = useRef(false);
  /** Bottle count for abandon guards (effect has [] deps — must not close over cart). */
  const cartQuantityRef = useRef(0);
  const checkoutPhaseRef = useRef<"delivery" | "compliance" | "payment">(
    "delivery",
  );
  const checkoutMetaRef = useRef({
    market: "SE",
    currency: "SEK",
    cart_value: 0,
    bottle_count: 0,
  });
  const checkoutStepRef = useRef<
    "postal" | "delivery" | "age_terms" | "payment"
  >("postal");
  /** Last validation/blocker shown — attached to checkout_abandoned as abandon_reason. */
  const lastCheckoutBlockerRef = useRef<{
    reason: string;
    field?: string;
    code?: string;
    required_quantity?: number;
  } | null>(null);
  const dateOfBirthFilledRef = useRef(false);
  const termsAcceptedRef = useRef(false);
  const zoneInfoFetchInProgressRef = useRef(false);
  const zoneInfoNeedsRefetchRef = useRef(false);
  const pendingZoneOverrideRef = useRef<ZoneDeliveryLines | null>(null);
  const lastZoneLocationKeyRef = useRef("");
  const [discountCodeInput, setDiscountCodeInput] = useState("");
  const [discountCodeOpen, setDiscountCodeOpen] = useState(false);
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string;
    discount_code_id: string;
    discount_amount_sek: number;
    final_total_sek: number;
    type: "percent" | "sek";
    value: number;
    purpose: "normal" | "testkop";
    description: string | null;
  } | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [discountApplying, setDiscountApplying] = useState(false);
  const [accountCoupons, setAccountCoupons] = useState<
    Array<{
      id: string;
      code: string;
      type: "percent" | "sek";
      value: number;
      value_sek?: number;
      valid_until: string | null;
      description: string | null;
    }>
  >([]);
  const [pendingTestkopDiscount, setPendingTestkopDiscount] = useState<{
    code: string;
    discount_code_id: string;
    discount_amount_sek: number;
    final_total_sek: number;
    type: "percent" | "sek";
    value: number;
    purpose: "testkop";
    description: string | null;
  } | null>(null);
  const [postalCodeDraft, setPostalCodeDraft] = useState(() => {
    if (typeof window === "undefined") return "";
    return readStoredPostalDraft()?.postal ?? "";
  });
  /** True after an explicit channel radio click (not auto-select). */
  const fulfillmentUserSetRef = useRef(false);
  /**
   * Postal the current sticky channel choice applies to. Changing to another
   * valid postal resets Direkt + user_set (prices must follow default again).
   */
  const fulfillmentChannelPostalRef = useRef<string>(
    typeof window === "undefined"
      ? ""
      : readStoredFulfillmentPostal() ||
          readStoredPostalDraft()?.postal ||
          "",
  );
  const [editingAddress, setEditingAddress] = useState(false);
  /** True while any progressive address input has focus — blocks auto-save/collapse. */
  const [addressFieldFocused, setAddressFieldFocused] = useState(false);
  /** Street-specific focus/touch for inline incomplete-address error after blur. */
  const [streetInputFocused, setStreetInputFocused] = useState(false);
  const [streetFieldTouched, setStreetFieldTouched] = useState(false);
  const addressFocusBlurTimerRef = useRef<number | null>(null);
  const addressAutoSaveRef = useRef(false);
  const addressPersistedRef = useRef(false);
  const authAddressPersistRef = useRef(false);
  const [complianceStepRevealed, setComplianceStepRevealed] = useState(false);
  const [paymentCardRevealed, setPaymentCardRevealed] = useState(false);
  const [prefetchedStripeIntent, setPrefetchedStripeIntent] =
    useState<PrefetchedStripeIntent | null>(null);
  const stripePrefetchKeyRef = useRef<string | null>(null);
  const complianceSectionRef = useRef<HTMLElement | null>(null);
  const paymentSectionRef = useRef<HTMLElement | null>(null);
  const [postalModalOpen, setPostalModalOpen] = useState(false);
  const [budbeeAvailable, setBudbeeAvailable] = useState<boolean | null>(
    null,
  );
  /** Channel UI state — only selectable when directBoxCheckoutEnabled. */
  const [fulfillmentChannel, setFulfillmentChannel] =
    useState<FulfillmentChannel>(() =>
      palletCloseSwitchDirect && directBoxCheckoutEnabled
        ? "direct_box"
        : defaultFulfillmentChannel(),
    );
  /** Last quoted shipping SEK per channel (quote / dual-offer — not invented). */
  const [shippingByChannel, setShippingByChannel] = useState<{
    shared_pallet?: number;
    direct_box?: number;
  }>({});
  /**
   * Public pre-session shipping preview (POST /api/checkout/shipping-preview).
   * Fills radios + Frakt/Totalt as soon as postal is known — does not call
   * authenticated /api/checkout/quote (B1). Quote still wins when ready.
   */
  const [shippingPreviewStatus, setShippingPreviewStatus] = useState<
    "idle" | "loading" | "ready" | "missing"
  >("idle");
  /** Bump to re-run public shipping-preview after a failure (AC3). */
  const [shippingPreviewRetryNonce, setShippingPreviewRetryNonce] =
    useState(0);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  /** Dual-offer purchase bar (sticky under Totalt / mobile after address). */
  const [dualOfferPurchase, setDualOfferPurchase] =
    useState<DualOfferPurchaseActionsModel | null>(null);
  const [dualOfferSession, setDualOfferSession] =
    useState<OfferCheckoutSessionState | null>(null);
  /** Mobile order summary starts collapsed (Inès 390). */
  const [orderSummaryExpanded, setOrderSummaryExpanded] = useState(false);
  /**
   * Discreet pallet fill status on dual-offer block. Flip to false for CRO
   * hide without removing the wiring.
   */
  const showCheckoutPalletFillStatus = true;
  const [shareAllocation, setShareAllocation] = useState<ShareAllocation | null>(
    null,
  );

  const browseOnlyCountryMessage = t("checkout.browseOnlyUnsupported");
  const [shareFriendIds, setShareFriendIds] = useState<string[] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "invoice">("card");
  const [pactPointsBalance, setPactPointsBalance] = useState(0);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [ageDobError, setAgeDobError] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsStale, setTermsStale] = useState(false);
  const [usConditionalAck, setUsConditionalAck] = useState(false);

  // B2B vs B2C cart split — needed early for deliveryComplete / compliance gates.
  // Keep a single definition here (do not redeclare later in the component).
  const isB2BSite = useB2BPriceMode();
  const producerItems = isB2BSite
    ? cart?.lines?.filter(
        (line) => line.source === "producer" || !line.source,
      ) || []
    : cart?.lines || [];
  const warehouseItems = isB2BSite
    ? cart?.lines?.filter((line) => line.source === "warehouse") || []
    : [];
  const hasProducerItems = isB2BSite
    ? producerItems.length > 0
    : (cart?.lines?.length || 0) > 0;
  const hasWarehouseItems = isB2BSite && warehouseItems.length > 0;

  /** Authoritative totals from /api/checkout/quote (or payment-intent). */
  const [serverQuote, setServerQuote] = useState<CheckoutQuote | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<QuoteUiStatus>("idle");

  // 6-bottle validation state
  const [validations, setValidations] = useState<ProducerValidation[]>([]);
  const [isValidCart, setIsValidCart] = useState(true);
  const [zoneInfo, setZoneInfo] = useState<{
    pickupZone: string | null;
    pickupZoneId?: string | null;
    deliveryZone: string | null;
    selectedDeliveryZoneId: string | null;
    availableDeliveryZones?: Array<{
      id: string;
      name: string;
      centerLat: number;
      centerLon: number;
      radiusKm: number;
    }>;
    pallets?: PalletInfo[];
    usingFallbackAddress?: boolean;
    zoneError?: "NO_DELIVERY_ZONE" | "UNSUPPORTED_COUNTRY" | null;
    zoneErrorMessage?: string;
  }>({ pickupZone: null, deliveryZone: null, selectedDeliveryZoneId: null });
  /** True after at least one /api/checkout/zones response was applied for current postal. */
  const [zoneFetchCompleted, setZoneFetchCompleted] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);

  const profileCountryCode = useMemo(
    () => getCountryCodeFromProfileCountry(profile?.country ?? "") ?? null,
    [profile?.country],
  );

  const checkoutMarketCountry = activeShop?.countryCode ?? profileCountryCode;

  const isUsConditional =
    isUsConditionalReservationsEnabledClient() &&
    checkoutMarketCountry != null &&
    getCountryMarketMode(checkoutMarketCountry) === "conditional_reservation";

  const effectiveDelivery = useMemo(() => {
    const base = resolveEffectiveCheckoutDelivery(
      zoneAddressRow,
      deliveryDraft,
    );
    // Auth profile contact wins over stale zone-address email/name/phone (D).
    return mergeProfileContactIntoDelivery(base, {
      fullName: profile?.full_name,
      email: profile?.email,
      phone: profile?.phone,
    });
  }, [
    zoneAddressRow,
    deliveryDraft,
    profile?.full_name,
    profile?.email,
    profile?.phone,
  ]);

  const ageCountryCode = (
    effectiveDelivery?.countryCode ||
    checkoutMarketCountry ||
    "SE"
  ).toUpperCase();
  const requiredAge = resolveMarketAgeMinimum({
    countryCode: ageCountryCode,
    ageMinimum: shopping.market.ageMinimum,
  });

  type CheckoutAnalyticsStep = "postal" | "delivery" | "age_terms" | "payment";

  function checkoutEventMeta(step: CheckoutAnalyticsStep) {
    const base = checkoutMetaRef.current;
    const meta: Record<string, string | number | boolean> = {
      step,
      market: base.market,
      currency: base.currency,
      cart_value: base.cart_value,
      bottle_count: base.bottle_count,
    };
    // Card-step CRO: always stamp Link policy on payment-step analytics.
    if (step === "payment") {
      meta.link_enabled = sharedPalletLinkEnabled();
    }
    return meta;
  }

  function emitCheckoutError(
    step: CheckoutAnalyticsStep,
    field: string,
    code: string,
  ) {
    lastCheckoutBlockerRef.current = {
      reason: "validation_error",
      field,
      code,
    };
    void AnalyticsTracker.trackEvent({
      eventType: "checkout_error",
      eventCategory: "checkout",
      metadata: { ...checkoutEventMeta(step), field, code },
    });
  }

  function emitCheckoutStepCompleted(step: CheckoutAnalyticsStep) {
    if (step === "payment") paymentStepCompletedRef.current = true;
    emitOnce(checkoutStepCompletedKey(step), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_step_completed",
        eventCategory: "checkout",
        metadata: checkoutEventMeta(step),
      });
    });
  }

  function cartIdsForCheckoutError(): {
    wineIds: string[];
    producerIds: string[];
  } {
    const lines = cart?.lines ?? [];
    const wineIds = lines.map((l) => String(l.merchandise?.id ?? ""));
    const producerIds = lines.map((l) =>
      String(l.merchandise?.product?.producerId ?? ""),
    );
    return { wineIds, producerIds };
  }

  // Track delivery-zone errors as soon as they appear so Nära köp can answer
  // "why did checkout fail?" instead of just "checkout abandoned".
  // postal_out_of_zone only when no fulfillment channel remains (direct may still work).
  const zoneErrorTrackRef = useRef<string | null>(null);
  useEffect(() => {
    const err = zoneInfo.zoneError ?? null;
    if (!err) {
      zoneErrorTrackRef.current = null;
      return;
    }

    const zoneMatch =
      err === "UNSUPPORTED_COUNTRY"
        ? ("unsupported_country" as const)
        : err === "NO_DELIVERY_ZONE"
          ? ("out_of_zone" as const)
          : ("unknown" as const);
    const availability = resolveFulfillmentPostalAvailability({
      zoneMatch,
      budbeeAvailable,
      directBoxCheckoutEnabled,
      directBoxDeliverySelectable: directBoxAvailability.deliverySelectable,
      countryCode: ageCountryCode,
    });

    const trackKey = `${err}|${availability.availableChannels.join(",")}`;
    if (zoneErrorTrackRef.current === trackKey) return;
    zoneErrorTrackRef.current = trackKey;

    const postalDraft = postalDraftAnalytics(postalCodeDraft);
    const { wineIds, producerIds } = cartIdsForCheckoutError();
    void AnalyticsTracker.trackEvent({
      eventType: "checkout_zone_error",
      eventCategory: "checkout",
      metadata: {
        zoneError: err,
        zoneErrorMessage: zoneInfo.zoneErrorMessage ?? null,
        // postal_prefix (first 3 digits) only — never full postcode.
        ...(postalDraft
          ? {
              ...(postalDraft.postal_prefix
                ? { postal_prefix: postalDraft.postal_prefix }
                : {}),
              digits: postalDraft.digits,
              postal_complete: postalDraft.complete,
            }
          : {}),
        country_code: ageCountryCode,
        available_fulfillment_channels: availability.availableChannels,
      },
    });
    if (err === "NO_DELIVERY_ZONE" && availability.shouldLogPostalOutOfZone) {
      lastCheckoutBlockerRef.current = {
        reason: "postal_out_of_zone",
        field: "postal",
        code: "postal_out_of_zone",
      };
      // Keep event name/code; add which channels were still possible (usually []).
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_error",
        eventCategory: "checkout",
        metadata: {
          ...checkoutEventMeta("postal"),
          field: "postal",
          code: "postal_out_of_zone",
          available_fulfillment_channels: availability.availableChannels,
        },
      });
      void trackCheckoutError({
        errorCode: "no_delivery_zone",
        message: zoneInfo.zoneErrorMessage ?? t("checkout.noDeliveryZoneYet"),
        step: "delivery",
        postalRaw: postalCodeDraft,
        wineIds,
        producerIds,
        metadataExtra: {
          available_fulfillment_channels: availability.availableChannels,
        },
      });
    }
    if (err === "UNSUPPORTED_COUNTRY") {
      lastCheckoutBlockerRef.current = {
        reason: "market_not_available",
        field: "country",
        code: "market_not_available",
      };
      emitCheckoutError("postal", "country", "market_not_available");
      void trackCheckoutError({
        errorCode: "unsupported_country",
        message: zoneInfo.zoneErrorMessage ?? browseOnlyCountryMessage,
        step: "delivery",
        postalRaw: postalCodeDraft,
        wineIds,
        producerIds,
      });
      void AnalyticsTracker.trackEvent({
        eventType: "delivery_ineligible",
        eventCategory: "checkout",
        metadata: {
          ...checkoutEventMeta("postal"),
          country: ageCountryCode,
          reason: zoneInfo.zoneErrorMessage || "UNSUPPORTED_COUNTRY",
          available_fulfillment_channels: availability.availableChannels,
        },
      });
    }
  }, [
    zoneInfo.zoneError,
    zoneInfo.zoneErrorMessage,
    postalCodeDraft,
    ageCountryCode,
    budbeeAvailable,
    directBoxCheckoutEnabled,
    directBoxAvailability.deliverySelectable,
    t,
    browseOnlyCountryMessage,
  ]);

  const hasZoneDeliveryReady = useMemo(() => {
    if (activeShop?.geoZoneId) {
      return Boolean(
        effectiveDelivery &&
          isCheckoutStreetComplete(effectiveDelivery.street) &&
          effectiveDelivery.city?.trim() &&
          effectiveDelivery.postal?.trim() &&
          isZoneDeliveryCompleteForActiveGeo(activeShop, effectiveDelivery),
      );
    }
    const fromProfile = Boolean(
      isCheckoutStreetComplete(profile?.address) &&
        profile?.city &&
        profile?.postal_code,
    );
    const fromDraft = Boolean(
      isCheckoutStreetComplete(effectiveDelivery?.street) &&
        effectiveDelivery?.city?.trim() &&
        effectiveDelivery?.postal?.trim(),
    );
    return fromProfile || fromDraft;
  }, [activeShop, effectiveDelivery, profile]);

  const hasPostalCode = Boolean(
    (() => {
      const postal =
        effectiveDelivery?.postal?.trim() ||
        profile?.postal_code?.trim() ||
        postalCodeDraft.trim();
      if (!postal) return false;
      return isUsConditional ? postal.length >= 3 : /^\d{5}$/.test(postal);
    })(),
  );

  // User-visible delivery blockers (CRO envelope via lib/analytics/checkout-errors.ts).
  // Camille-owned file: import + zoneError trackCheckoutError calls + this effect only.
  const deliveryBlockerTrackRef = useRef<string | null>(null);
  useEffect(() => {
    if (zoneLoading || !zoneFetchCompleted || !hasPostalCode) {
      deliveryBlockerTrackRef.current = null;
      return;
    }
    const { wineIds, producerIds } = cartIdsForCheckoutError();
    const noPickupForCart = shouldShowNoPickupForCart({
      fulfillmentChannel,
      hasProducerItems,
      hasSelectedPallet: Boolean(selectedPallet),
      palletCount: zoneInfo.pallets?.length ?? 0,
      hasZoneWithoutPallet:
        Boolean(zoneInfo.deliveryZone) ||
        zoneInfo.selectedDeliveryZoneId != null ||
        Boolean(zoneInfo.pickupZone),
      zoneError: zoneInfo.zoneError ?? null,
    });
    // direct_box never needs a pickup zone label — skip legacy no_pickup_zone.
    const noPickupZone =
      fulfillmentChannel === "shared_pallet" &&
      !zoneInfo.pickupZone &&
      !zoneInfo.deliveryZone &&
      !zoneInfo.selectedDeliveryZoneId &&
      (zoneInfo.pallets?.length ?? 0) === 0 &&
      !selectedPallet &&
      zoneInfo.zoneError == null;

    let code: string | null = null;
    let message: string | null = null;
    if (noPickupForCart) {
      code = "no_pickup_for_cart";
      message = t("checkout.noPickupForCart");
    } else if (noPickupZone) {
      code = "no_pickup_zone";
      message = t("checkout.noPickupZone");
    }
    if (!code) {
      deliveryBlockerTrackRef.current = null;
      return;
    }
    if (deliveryBlockerTrackRef.current === code) return;
    deliveryBlockerTrackRef.current = code;
    lastCheckoutBlockerRef.current = {
      reason: code,
      field: "delivery",
      code,
    };
    void trackCheckoutError({
      errorCode: code,
      message,
      step: "delivery",
      postalRaw: postalCodeDraft,
      wineIds,
      producerIds,
    });
  }, [
    zoneLoading,
    zoneFetchCompleted,
    hasPostalCode,
    hasProducerItems,
    selectedPallet,
    fulfillmentChannel,
    zoneInfo.pallets,
    zoneInfo.deliveryZone,
    zoneInfo.selectedDeliveryZoneId,
    zoneInfo.pickupZone,
    zoneInfo.zoneError,
    postalCodeDraft,
    t,
  ]);

  const hasFullAddress = hasZoneDeliveryReady;
  const hasContactForCheckout = isCheckoutContactComplete({
    fullName:
      effectiveDelivery?.fullName?.trim() ||
      profile?.full_name?.trim() ||
      null,
    email:
      effectiveDelivery?.email?.trim() || profile?.email?.trim() || null,
    phone: effectiveDelivery?.phone?.trim() || profile?.phone?.trim() || null,
  });
  const addressStepComplete = hasZoneDeliveryReady && hasContactForCheckout;
  /** Address step unlocks as soon as postal is set — zone loading must not lock the form. */
  const deliveryPreviewReady = hasPostalCode;

  /**
   * Dual-offer review isolation (preview/test only): when the dual panel is
   * mounted, legacy shared-pallet Pay / PI prefetch must not run.
   * Flag OFF → both helpers keep normal checkout.
   */
  const [dualOfferCardStepUnlocked, setDualOfferCardStepUnlocked] =
    useState(false);
  const [paymentElementComplete, setPaymentElementComplete] = useState(false);

  const dualOfferReviewActive = isDualOfferReviewCheckoutActive({
    dualOfferCompareSurfaceAllowed,
    hasSelectedPallet: Boolean(selectedPallet?.id),
    deliveryPreviewReady,
    zoneLoading,
  });
  const legacySharedPalletPaymentAllowed = mayRunLegacySharedPalletPaymentUi({
    dualOfferCompareSurfaceAllowed,
    hasSelectedPallet: Boolean(selectedPallet?.id),
    deliveryPreviewReady,
    zoneLoading,
    sharedPalletCardStepUnlocked: dualOfferCardStepUnlocked,
  });

  const zoneLocationKey = useMemo(() => {
    const postal =
      effectiveDelivery?.postal?.trim() || postalCodeDraft.trim() || "";
    const city = effectiveDelivery?.city?.trim() || "";
    const cc =
      effectiveDelivery?.countryCode?.trim() ||
      activeShop?.countryCode ||
      "";
    const rc = effectiveDelivery?.regionCode?.trim() || "";
    return `${postal}|${city}|${cc}|${rc}`;
  }, [
    effectiveDelivery?.postal,
    effectiveDelivery?.city,
    effectiveDelivery?.countryCode,
    effectiveDelivery?.regionCode,
    postalCodeDraft,
    activeShop?.countryCode,
  ]);
  const hasUsState =
    !isUsConditional ||
    isValidUsStateCode(effectiveDelivery?.regionCode?.trim() ?? "");
  const hasZoneSelected = Boolean(zoneInfo.selectedDeliveryZoneId);

  const deliveryZoneReady = useMemo(
    () =>
      Boolean(zoneInfo.selectedDeliveryZoneId) ||
      (typeof selectedPallet?.delivery_zone_id === "string" &&
        selectedPallet.delivery_zone_id.trim() !== ""),
    [zoneInfo.selectedDeliveryZoneId, selectedPallet?.delivery_zone_id],
  );

  const postalFulfillment = useMemo(() => {
    const postalForMatch =
      effectiveDelivery?.postal?.trim() ||
      postalCodeDraft.trim() ||
      profile?.postal_code?.trim() ||
      "";
    const zoneMatch = resolveCheckoutZoneMatchForAvailability({
      zoneError: zoneInfo.zoneError,
      deliveryZoneReady,
      zoneFetchCompleted,
      postal: postalForMatch,
    });
    // After zones settle: Delad requires an accepting open pall, not only a
    // covering geo zone (Gothenburg 150 km without a pall ≠ selectable).
    const hasAcceptingSharedPallet = !zoneFetchCompleted
      ? null
      : zoneInfo.zoneError === "NO_DELIVERY_ZONE"
        ? false
        : (zoneInfo.pallets?.length ?? 0) > 0 || Boolean(selectedPallet?.id);
    return resolveFulfillmentPostalAvailability({
      zoneMatch,
      budbeeAvailable,
      hasAcceptingSharedPallet,
      directBoxCheckoutEnabled,
      directBoxDeliverySelectable: directBoxAvailability.deliverySelectable,
      countryCode: ageCountryCode,
    });
  }, [
    zoneInfo.zoneError,
    zoneInfo.pallets,
    deliveryZoneReady,
    zoneFetchCompleted,
    selectedPallet?.id,
    effectiveDelivery?.postal,
    postalCodeDraft,
    profile?.postal_code,
    budbeeAvailable,
    directBoxCheckoutEnabled,
    directBoxAvailability.deliverySelectable,
    ageCountryCode,
  ]);

  // When shared pallet is unavailable for the postal but direct works, select it.
  useEffect(() => {
    if (!postalFulfillment.directBoxAvailable) return;
    if (postalFulfillment.sharedPalletAvailable) return;
    if (fulfillmentChannel === "direct_box") return;
    setServerQuote(null);
    setQuoteStatus("loading");
    setFulfillmentChannel("direct_box");
  }, [
    postalFulfillment.directBoxAvailable,
    postalFulfillment.sharedPalletAvailable,
    fulfillmentChannel,
  ]);

  // Persist *user* channel choice across reload (acceptance B). Never persist
  // auto-selected Direct (out_of_zone → Direct) — that poisoned 11151 after
  // GBG/Malmö in Camille's guest runs (22/11). Bind to current postal so a
  // later postal change can clear stickiness.
  const fulfillmentRestoredRef = useRef(false);
  useEffect(() => {
    if (!fulfillmentRestoredRef.current) return;
    if (!fulfillmentUserSetRef.current) return;
    const postalForStore =
      fulfillmentChannelPostalRef.current ||
      postalCodeDraft.trim() ||
      effectiveDelivery?.postal?.trim() ||
      "";
    storeFulfillmentChannel(fulfillmentChannel, {
      userSet: true,
      postal: postalForStore,
    });
  }, [fulfillmentChannel, postalCodeDraft, effectiveDelivery?.postal]);
  useEffect(() => {
    if (fulfillmentRestoredRef.current) return;
    if (!hasPostalCode || zoneLoading || !zoneFetchCompleted) return;
    const stored = readStoredFulfillmentChannel();
    const storedPostal = readStoredFulfillmentPostal();
    const currentPostal =
      postalCodeDraft.trim() ||
      effectiveDelivery?.postal?.trim() ||
      fulfillmentChannelPostalRef.current ||
      "";
    // A different committed postal must not keep sticky Direkt / user_set.
    if (
      shouldResetFulfillmentOnPostalChange({
        previousPostal: storedPostal,
        nextPostal: currentPostal,
      })
    ) {
      clearStoredFulfillmentChannel();
      fulfillmentUserSetRef.current = false;
    }
    const userSet =
      fulfillmentUserSetRef.current || readStoredFulfillmentUserSet();
    // Wait until Direct is selectable when we have a *user* stored direct
    // choice (carrier quote may lag zone match).
    if (
      userSet &&
      stored === "direct_box" &&
      !postalFulfillment.directBoxAvailable &&
      directBoxCheckoutEnabled &&
      directBoxAvailability.offered &&
      !directBoxAvailability.deliverySelectable
    ) {
      return;
    }
    fulfillmentRestoredRef.current = true;
    if (userSet) fulfillmentUserSetRef.current = true;
    if (currentPostal) fulfillmentChannelPostalRef.current = currentPostal;
    const next = resolveFulfillmentChannelAfterReload({
      stored: userSet ? stored : null,
      userSet,
      storedPostal: userSet ? storedPostal : null,
      currentPostal,
      sharedPalletAvailable: postalFulfillment.sharedPalletAvailable,
      directBoxAvailable: postalFulfillment.directBoxAvailable,
      fallback: fulfillmentChannel,
    });
    if (next !== fulfillmentChannel) {
      setServerQuote(null);
      setQuoteStatus("loading");
      setFulfillmentChannel(next);
    } else if (userSet) {
      storeFulfillmentChannel(next, {
        userSet: true,
        postal: currentPostal,
      });
    }
  }, [
    hasPostalCode,
    zoneLoading,
    zoneFetchCompleted,
    postalFulfillment.sharedPalletAvailable,
    postalFulfillment.directBoxAvailable,
    directBoxCheckoutEnabled,
    directBoxAvailability.offered,
    directBoxAvailability.deliverySelectable,
    fulfillmentChannel,
    postalCodeDraft,
    effectiveDelivery?.postal,
  ]);

  // Age/compliance unlock: address + channel only.
  // Do NOT wait on /api/checkout/quote here — that deadlocked guests when
  // DIRECT_BOX_CHECKOUT_ENABLED was on (quote needs auth; ensure-session
  // only ran after deliveryComplete). Quote still gates purchase below.
  const deliveryComplete = useMemo(
    () =>
      computeDeliveryCompleteForAgeUnlock({
        directBoxCheckoutEnabled,
        fulfillmentChannel,
        hasZoneDeliveryReady,
        deliveryZoneReady,
        hasProducerItems,
        selectedPallet,
        isUsConditional,
        hasUsState,
        budbeeAvailable,
        directBoxDeliverySelectable:
          directBoxAvailability.deliverySelectable,
      }),
    [
      directBoxCheckoutEnabled,
      directBoxAvailability.deliverySelectable,
      fulfillmentChannel,
      budbeeAvailable,
      hasZoneDeliveryReady,
      hasUsState,
      isUsConditional,
      selectedPallet,
      deliveryZoneReady,
      hasProducerItems,
    ],
  );

  const purchaseBlockedByQuote = useMemo(
    () =>
      isCheckoutPurchaseBlockedByQuote({
        directBoxCheckoutEnabled,
        fulfillmentChannel,
        quote: serverQuote,
        quoteStatus,
      }),
    [
      directBoxCheckoutEnabled,
      fulfillmentChannel,
      serverQuote,
      quoteStatus,
    ],
  );

  useEffect(() => {
    if (!isUsConditional) {
      setUsConditionalAck(false);
    }
  }, [isUsConditional]);

  useEffect(() => {
    if (!deliveryComplete) return;
    emitOnce(ageVerificationShownKey(ageCountryCode), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "age_confirmation_shown",
        eventCategory: "checkout",
        metadata: {
          country_code: ageCountryCode,
          required_age: requiredAge,
        },
      });
    });
  }, [deliveryComplete, ageCountryCode, requiredAge]);

  useEffect(() => {
    if (!isUsConditional) return;
    const dz = selectedPallet?.delivery_zone_id;
    if (typeof dz === "string" && dz.trim() !== "") {
      const id = dz.trim();
      setZoneInfo((prev) =>
        prev.selectedDeliveryZoneId === id
          ? prev
          : { ...prev, selectedDeliveryZoneId: id },
      );
    }
  }, [isUsConditional, selectedPallet?.delivery_zone_id, selectedPallet?.id]);

  const handleAgeDobChange = useCallback(
    (raw: string) => {
      // Digits-only → ÅÅÅÅ-MM-DD mask (never type=date — browsers show 01/15/1990 in sv).
      const digits = raw.replace(/\D/g, "").slice(0, 8);
      let masked = digits;
      if (digits.length > 4) {
        masked = `${digits.slice(0, 4)}-${digits.slice(4)}`;
      }
      if (digits.length > 6) {
        masked = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
      }
      setDateOfBirth(masked);
      if (!masked.trim()) {
        setAgeConfirmed(false);
        setAgeDobError(null);
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(masked)) {
        setAgeConfirmed(false);
        setAgeDobError(t("checkout.dobInvalidFormat"));
        return;
      }
      const parsed = Date.parse(`${masked}T00:00:00`);
      if (!Number.isFinite(parsed)) {
        setAgeConfirmed(false);
        setAgeDobError(t("checkout.dobInvalidFormat"));
        return;
      }
      const ok = meetsAgeRequirement(masked, requiredAge);
      if (!ok) {
        setAgeConfirmed(false);
        setAgeDobError(
          t("checkout.ageUnderLimit", { age: String(requiredAge) }),
        );
        dateOfBirthFilledRef.current = true;
        void AnalyticsTracker.trackEvent({
          eventType: "age_confirmation_failed",
          eventCategory: "checkout",
          metadata: {
            country_code: ageCountryCode,
            required_age: requiredAge,
            has_date_of_birth: true,
            code: "age_under_minimum",
          },
        });
        emitCheckoutError("age_terms", "date_of_birth", "age_under_minimum");
        return;
      }
      setAgeDobError(null);
      setAgeConfirmed(true);
      dateOfBirthFilledRef.current = true;
      emitOnce(ageVerificationPassedKey(ageCountryCode), () => {
        void AnalyticsTracker.trackEvent({
          eventType: "age_confirmed",
          eventCategory: "checkout",
          metadata: {
            country_code: ageCountryCode,
            required_age: requiredAge,
            has_date_of_birth: true,
          },
        });
      });
    },
    [ageCountryCode, requiredAge, t],
  );

  const handleTermsChecked = useCallback((checked: boolean) => {
    setTermsAccepted(checked);
    termsAcceptedRef.current = checked;
    if (checked) {
      setTermsStale(false);
      emitOnce(termsAcceptedEmitKey(), () => {
        void AnalyticsTracker.trackEvent({
          eventType: "terms_accepted",
          eventCategory: "checkout",
          metadata: { version: LEGAL_VERSIONS.terms },
        });
      });
    }
  }, []);

  const handleLegalGateError = useCallback(
    (error: { status: 403 | 409 | 400; currentVersion?: string }) => {
      if (error.status === 403) {
        setAgeDobError(t("checkout.ageGateBlocked", { age: requiredAge }));
        setAgeConfirmed(false);
        setPaymentCardRevealed(false);
        emitCheckoutError("age_terms", "date_of_birth", "age_under_minimum");
        return;
      }
      if (error.status === 409) {
        setTermsAccepted(false);
        setTermsStale(true);
        setPaymentCardRevealed(false);
        toast.error(t("checkout.termsVersionStale"));
        emitCheckoutError("age_terms", "terms", "terms_not_accepted");
        return;
      }
      toast.error(t("checkout.paymentNotReady"));
      setPaymentCardRevealed(false);
      emitCheckoutError("payment", "payment", "server_error");
    },
    [requiredAge, t],
  );

  const legalGatePayload = useMemo(() => {
    const dob = dateOfBirth.trim();
    if (!dob) return null;
    if (isUsConditional) {
      return { dateOfBirth: dob, acceptedTermsVersion: "" };
    }
    // Dual-offer: terms version rides with SetupIntent once DOB is known;
    // customer-visible acceptance is the bind CTA terms line.
    if (!termsAccepted && !dualOfferCardStepUnlocked) return null;
    return {
      dateOfBirth: dob,
      acceptedTermsVersion: LEGAL_VERSIONS.terms,
    };
  }, [dateOfBirth, isUsConditional, termsAccepted, dualOfferCardStepUnlocked]);

  const zoneOrUsPalletReady = deliveryZoneReady;

  // Keep latest draft/DOB for checkout_abandoned (unmount cannot read stale closures).
  const deliverySnapshotRef = useRef<ZoneDeliveryLines | null>(null);
  const dateOfBirthRef = useRef("");
  const postalCodeDraftRef = useRef("");
  useEffect(() => {
    deliverySnapshotRef.current = effectiveDelivery;
  }, [effectiveDelivery]);
  useEffect(() => {
    dateOfBirthRef.current = dateOfBirth;
    dateOfBirthFilledRef.current = Boolean(dateOfBirth.trim());
  }, [dateOfBirth]);
  useEffect(() => {
    postalCodeDraftRef.current = postalCodeDraft;
  }, [postalCodeDraft]);
  useEffect(() => {
    termsAcceptedRef.current = termsAccepted;
  }, [termsAccepted]);

  useEffect(() => {
    if (!deliveryComplete || !effectiveDelivery) return;
    emitOnce(deliveryCapturedEmitKey(), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_delivery_captured",
        eventCategory: "checkout",
        metadata: {
          ...deliveryLinesForAnalytics(effectiveDelivery),
          phase: "compliance",
          capture: "location",
        },
      });
    });
  }, [deliveryComplete, effectiveDelivery]);

  useEffect(() => {
    if (!deliveryComplete || !hasContactForCheckout || !effectiveDelivery) {
      return;
    }
    emitOnce(contactCapturedEmitKey(), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_delivery_captured",
        eventCategory: "checkout",
        metadata: {
          ...deliveryLinesForAnalytics(effectiveDelivery),
          phase: "compliance",
          capture: "contact",
        },
      });
    });
  }, [deliveryComplete, hasContactForCheckout, effectiveDelivery]);

  const checkoutStep: CheckoutAnalyticsStep = paymentCardRevealed
    ? "payment"
    : complianceStepRevealed
      ? "age_terms"
      : hasPostalCode
        ? "delivery"
        : "postal";

  useEffect(() => {
    const phase: "delivery" | "compliance" | "payment" = paymentCardRevealed
      ? "payment"
      : complianceStepRevealed
        ? "compliance"
        : "delivery";
    checkoutPhaseRef.current = phase;
  }, [complianceStepRevealed, paymentCardRevealed]);

  useEffect(() => {
    if (!cart || cart.totalQuantity <= 0) return;
    const catalogCartValue =
      parseFloat(String(cart.cost?.totalAmount?.amount ?? "0")) || 0;
    // After postal + Direkt: event cart_value uses the same direct markup as PI.
    const eventPricingChannel = resolveCheckoutPricingChannel({
      fulfillmentChannel,
      hasPostalCode,
    });
    const cartValue =
      eventPricingChannel === "direct_box"
        ? sumDirectBoxCartMoney(cart.lines).subtotalSek
        : catalogCartValue;
    const bottleCount = cart.totalQuantity;
    const meta: Record<string, string | number | boolean> = {
      step: checkoutStep,
      market: (checkoutMarketCountry || ageCountryCode || "SE").toUpperCase(),
      currency:
        shopping.currencyCode || cart.cost?.totalAmount?.currencyCode || "SEK",
      cart_value: cartValue,
      bottle_count: bottleCount,
      fulfillment_channel: eventPricingChannel,
    };
    if (checkoutStep === "payment") {
      meta.link_enabled = sharedPalletLinkEnabled();
    }
    checkoutStepRef.current = checkoutStep;
    checkoutMetaRef.current = {
      market: String(meta.market),
      currency: String(meta.currency),
      cart_value: cartValue,
      bottle_count: bottleCount,
    };
    const { list_price, unit_price } = pricesFromCheckoutCart(cart);
    emitOnce(CHECKOUT_STARTED_KEY, () => {
      void AnalyticsTracker.trackCheckoutStarted(cartValue, bottleCount, {
        cart_value: cartValue,
        bottle_count: bottleCount,
        payment_method: "card",
        list_price,
        unit_price,
        price_version: PRICE_VERSION,
        step: meta.step,
        market: meta.market,
        currency: meta.currency,
        fulfillment_channel: eventPricingChannel,
      });
    });
    emitOnce(checkoutStepViewedKey(checkoutStep), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_step_viewed",
        eventCategory: "checkout",
        metadata: meta,
      });
    });
  }, [
    cart,
    checkoutStep,
    checkoutMarketCountry,
    ageCountryCode,
    shopping.currencyCode,
    fulfillmentChannel,
    hasPostalCode,
  ]);

  useEffect(() => {
    if (!hasPostalCode || !cart || cart.totalQuantity <= 0) return;
    emitCheckoutStepCompleted("postal");
  }, [hasPostalCode, cart]);

  useEffect(() => {
    if (!deliveryComplete || !cart || cart.totalQuantity <= 0) return;
    emitCheckoutStepCompleted("delivery");
  }, [deliveryComplete, cart]);

  // Resolve why age/delivery is still locked (for attempt-time analytics only).
  const resolveAgeTermsBlockReason = useCallback((): CheckoutBlockReason => {
    if (!hasZoneDeliveryReady) {
      const contactReason = checkoutContactBlockReason({
        fullName:
          effectiveDelivery?.fullName ??
          deliveryDraft?.fullName ??
          profile?.full_name ??
          null,
        email:
          effectiveDelivery?.email ??
          deliveryDraft?.email ??
          profile?.email ??
          null,
        phone:
          effectiveDelivery?.phone ??
          deliveryDraft?.phone ??
          profile?.phone ??
          null,
      });
      if (contactReason) return contactReason;
      if (
        !(
          effectiveDelivery?.street?.trim() ||
          deliveryDraft?.street?.trim()
        )
      ) {
        return "address_not_persisted";
      }
      return "zone_required";
    }
    if (fulfillmentChannel === "direct_box") {
      if (!directBoxAvailability.deliverySelectable) {
        return "direct_box_carrier_unconfigured";
      }
      return "delivery_not_selected";
    }
    if (hasProducerItems && !selectedPallet) return "pallet_required";
    if (!deliveryZoneReady) return "zone_required";
    return "delivery_not_selected";
  }, [
    hasZoneDeliveryReady,
    hasProducerItems,
    selectedPallet,
    deliveryZoneReady,
    fulfillmentChannel,
    directBoxAvailability.deliverySelectable,
    effectiveDelivery,
    deliveryDraft,
    profile?.full_name,
    profile?.email,
    profile?.phone,
  ]);

  const quoteFailReasonRef = useRef<string | null>(null);

  // Shipping quote failure (no PII). auth_required is tracked inline on 401
  // without setting quoteStatus to error.
  useEffect(() => {
    if (quoteStatus !== "error") return;
    trackShippingQuoteFailed({
      deliveryType:
        fulfillmentChannel === "direct_box" ? "direct_box" : "shared_pallet",
      reason: quoteFailReasonRef.current ?? "quote_error",
    });
  }, [quoteStatus, fulfillmentChannel]);

  useEffect(() => {
    cartQuantityRef.current = cart?.totalQuantity ?? 0;
  }, [cart?.totalQuantity]);

  // checkout_abandoned = real exit only (pagehide / tab hidden). Distinct from
  // checkout_step_viewed (once per step/session on show). Never empty cart /
  // post-reservation; once per session+step. step is CRO funnel only.
  useEffect(() => {
    const emitAbandon = (trigger: "pagehide" | "visibility_hidden") => {
      if (checkoutCompletedRef.current || paymentStepCompletedRef.current) {
        return;
      }
      if (cartQuantityRef.current <= 0) {
        return;
      }
      const delivery = deliveryLinesForAnalytics(deliverySnapshotRef.current);
      const internalStep = checkoutStepRef.current;
      const funnelStep = mapCheckoutStepToFunnelStep(internalStep);
      const postalPrefix = postalPrefixFromRaw(postalCodeDraftRef.current);
      const blocker = lastCheckoutBlockerRef.current;
      const missing = missingCheckoutFields(internalStep, delivery, {
        has_dob: dateOfBirthFilledRef.current,
        has_terms: termsAcceptedRef.current,
      });
      let abandon_reason = blocker?.reason ?? "left_checkout";
      let abandon_field = blocker?.field;
      let abandon_code = blocker?.code;
      if (!blocker && missing.length > 0) {
        abandon_reason = "incomplete_fields";
        abandon_field = missing[0];
        abandon_code = "fields_incomplete";
      }
      const meta = checkoutMetaRef.current;
      emitOnce(checkoutAbandonedEmitKey(funnelStep), () => {
        void AnalyticsTracker.trackEvent({
          eventType: "checkout_abandoned",
          eventCategory: "checkout",
          metadata: {
            step: funnelStep,
            trigger,
            market: meta.market,
            currency: meta.currency,
            cart_value: meta.cart_value,
            bottle_count: meta.bottle_count,
            abandon_reason,
            ...(abandon_field ? { field: abandon_field } : {}),
            ...(abandon_code ? { code: abandon_code } : {}),
            ...(blocker?.required_quantity != null
              ? { required_quantity: blocker.required_quantity }
              : {}),
            ...(missing.length > 0 ? { missing_fields: missing } : {}),
            has_date_of_birth: dateOfBirthFilledRef.current,
            terms_accepted: termsAcceptedRef.current,
            // Field-filled booleans only — never name/address/phone/DOB values.
            ...delivery,
            ...(postalPrefix
              ? {
                  postal_prefix: postalPrefix,
                  digits: postalPrefix.length,
                  postal_complete: delivery.has_postal,
                }
              : {}),
          },
          keepalive: true,
        });
      });
    };
    const onPageHide = () => emitAbandon("pagehide");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        emitAbandon("visibility_hidden");
      }
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Define all fetch functions BEFORE useEffects to avoid hoisting issues
  const fetchCart = useCallback(async () => {
    try {
      console.log("🔄 [Checkout] Fetching cart...");
      const response = await fetchWithTimeout(
        "/api/crowdvine/cart",
        {},
        CHECKOUT_FETCH_TIMEOUT_MS,
      );
      if (response.ok) {
        const cartData = await response.json();
        console.log("✅ [Checkout] Cart updated:", {
          totalQuantity: cartData.totalQuantity,
          items: cartData.lines?.length || 0,
        });
        setCartLoadError(null);
        setCart(cartData);
        // Keep header badge in sync after post-auth merge (avoids sticky (0)).
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cart-refresh", { detail: cartData }),
          );
        }
      } else {
        // Fail soft: treat as empty so we do not spin forever.
        setCartLoadError("http");
        setCart(emptyCheckoutCartPlaceholder() as Cart);
      }
    } catch (error) {
      console.error("Failed to fetch cart:", error);
      setCartLoadError("timeout");
      setCart(emptyCheckoutCartPlaceholder() as Cart);
    } finally {
      const settled = checkoutFlagsAfterCartSettled();
      setCartFetchDone(settled.cartFetchDone);
      setLoading(settled.loading);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const response = await fetchWithTimeout(
        "/api/user/profile",
        {},
        CHECKOUT_FETCH_TIMEOUT_MS,
      );
      if (response.ok) {
        const data = await response.json();
        const profileData = data.profile || data;
        setProfile(profileData);
        const profileDob =
          typeof profileData?.date_of_birth === "string"
            ? profileData.date_of_birth.slice(0, 10)
            : "";
        if (profileDob) {
          setDateOfBirth(profileDob);
          if (meetsAgeRequirement(profileDob, requiredAge)) {
            setAgeConfirmed(true);
            setAgeDobError(null);
          }
        }
        if (profileData?.id || profileData?.email) {
          setAuthReady(true);
        }
      }
    } catch (error) {
      console.error("Failed to fetch profile:", error);
    } finally {
      setAuthChecked(true);
    }
  }, [requiredAge]);

  /**
   * After OTP / ensure-session: profile || (merge → cart) in parallel.
   * Merge must finish before an empty cart is shown (postAuthCartReady gate).
   */
  const ensureProfileAfterAuth = useCallback(async () => {
    setAuthReady(true);
    setGuestSessionError(null);
    const plan = planCheckoutHydrate("post_otp");
    if (plan.awaitMergeBeforeCart) {
      setPostAuthCartReady(false);
    }
    try {
      await Promise.all([
        fetchProfile(),
        (async () => {
          try {
            await fetchWithTimeout(
              "/api/cart/merge",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ strategy: "auto" }),
              },
              CHECKOUT_FETCH_TIMEOUT_MS,
            );
          } catch {
            // Merge timeout/error: still fetch cart; gate clears in finally.
          }
          await fetchCart();
        })(),
      ]);
    } finally {
      setPostAuthCartReady(true);
    }
  }, [fetchProfile, fetchCart]);

  // Juliette/Camille: never keep DOB in local/session storage. Scrub legacy
  // drafts (incl. pre-PR289 checkoutFormData) before paint — without clearing
  // email/name/phone/address. Server profile DOB still prefills when signed in.
  useLayoutEffect(() => {
    scrubCheckoutDobFromBrowserStorage();
  }, []);

  // Open platform: silent session from delivery email — no mid-checkout login wall
  // for brand-new emails. Existing accounts get requiresLogin → OTP (CheckoutEmailAuth).
  useEffect(() => {
    if (!platformOpen) return;
    setGuestSessionError(null);
    setGuestRequiresLogin(false);
    guestEnsureAttemptedRef.current = null;
  }, [platformOpen, deliveryDraft?.email]);

  useEffect(() => {
    if (!platformOpen) return;
    if (!deliveryComplete || authReady || !authChecked) return;
    if (guestRequiresLogin) return;

    const email = (deliveryDraft?.email ?? "").trim().toLowerCase();
    if (!isCheckoutEmailComplete(email)) return;
    if (guestEnsureAttemptedRef.current === email) return;
    guestEnsureAttemptedRef.current = email;

    let cancelled = false;
    let sessionApplied = false;
    const gen = ++guestEnsureGenRef.current;
    const isCurrent = () => guestEnsureGenRef.current === gen;

    setGuestSessionPending(true);
    setGuestSessionError(null);

    const timeoutId = window.setTimeout(() => {
      if (cancelled || !isCurrent() || sessionApplied) return;
      console.warn("[Checkout] ensure-session timed out");
      guestEnsureAttemptedRef.current = null;
      setGuestSessionPending(false);
      setGuestSessionError(
        checkoutTRef.current("checkout.guestSessionFailed"),
      );
    }, GUEST_ENSURE_SESSION_TIMEOUT_MS);

    void (async () => {
      try {
        const res = await fetch("/api/checkout/ensure-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email }),
        });
        const data = (await res.json().catch(() => null)) as Parameters<
          typeof resolveGuestEnsureSessionOutcome
        >[0]["data"];

        const outcome = resolveGuestEnsureSessionOutcome({
          cancelled,
          status: res.status,
          data,
        });

        if (outcome.kind === "ignore") return;

        if (outcome.kind === "requires_login") {
          if (!isCurrent()) return;
          setGuestRequiresLogin(true);
          setGuestSessionError(null);
          return;
        }

        if (outcome.kind === "already_authenticated") {
          sessionApplied = true;
          await ensureProfileAfterAuth();
          return;
        }

        if (outcome.kind === "apply_session") {
          // Always setSession — even after effect cleanup — so first-visit
          // tokens are not dropped (Camille hang → reload remint worked).
          const supabase = getSupabaseBrowserClient();
          const { error } = await supabase.auth.setSession({
            access_token: outcome.access_token,
            refresh_token: outcome.refresh_token,
          });
          if (error) {
            console.error("[Checkout] setSession after ensure-session:", error);
            if (isCurrent()) {
              guestEnsureAttemptedRef.current = null;
              setGuestSessionError(
                checkoutTRef.current("checkout.guestSessionFailed"),
              );
            }
            return;
          }
          sessionApplied = true;
          await ensureProfileAfterAuth();
          return;
        }

        console.warn(
          "[Checkout] ensure-session failed:",
          outcome.message ?? res.status,
        );
        if (!isCurrent()) return;
        guestEnsureAttemptedRef.current = null;
        setGuestSessionError(
          outcome.message ||
            checkoutTRef.current("checkout.guestSessionFailed"),
        );
      } catch (err) {
        console.error("[Checkout] ensure-session error:", err);
        if (!isCurrent()) return;
        guestEnsureAttemptedRef.current = null;
        setGuestSessionError(
          checkoutTRef.current("checkout.guestSessionFailed"),
        );
      } finally {
        window.clearTimeout(timeoutId);
        // Clear spinner if this gen is still current, or if we applied a
        // session after cleanup (authReady path may already have unmounted UI).
        if (isCurrent() || sessionApplied) setGuestSessionPending(false);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      guestEnsureGenRef.current += 1;
      // Camille: never leave attempted stuck after a raced cleanup — remount
      // must be allowed to start a new ensure-session if tokens never applied.
      if (shouldClearGuestEnsureAttemptOnCleanup(sessionApplied)) {
        guestEnsureAttemptedRef.current = null;
      }
    };
  }, [
    platformOpen,
    deliveryComplete,
    authReady,
    authChecked,
    deliveryDraft?.email,
    ensureProfileAfterAuth,
    guestRetryNonce,
    guestRequiresLogin,
  ]);

  // Soft cart refetch after auth is known. Initial /api/cart/merge is owned by
  // CartProvider (shouldCheckoutRunInitialMerge === false) so we do not double
  // merge on first paint; OTP path still merges via ensureProfileAfterAuth.
  const softRefetchAfterAuthRef = useRef(false);
  useEffect(() => {
    if (!authReady || !cartFetchDone || softRefetchAfterAuthRef.current) return;
    softRefetchAfterAuthRef.current = true;
    if (shouldCheckoutRunInitialMerge()) return;
    void fetchCart().catch(() => {
      // Silent — skeleton already cleared by the first cart attempt.
    });
  }, [authReady, cartFetchDone, fetchCart]);

  // Account-bound promo coupons (e.g. PACT points conversion) for one-click apply.
  useEffect(() => {
    if (!authReady) {
      setAccountCoupons([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/user/coupons");
        if (!res.ok) {
          if (!cancelled) setAccountCoupons([]);
          return;
        }
        const data = (await res.json()) as {
          coupons?: Array<{
            id: string;
            code: string;
            type?: "percent" | "sek";
            value?: number;
            value_sek?: number;
            valid_until: string | null;
            description: string | null;
          }>;
        };
        if (!cancelled) {
          const raw = Array.isArray(data.coupons) ? data.coupons : [];
          setAccountCoupons(
            raw.map((c) => {
              const type = c.type === "percent" ? "percent" : "sek";
              const value =
                typeof c.value === "number" && Number.isFinite(c.value)
                  ? c.value
                  : Number(c.value_sek) || 0;
              return {
                id: c.id,
                code: c.code,
                type,
                value,
                ...(type === "sek"
                  ? {
                      value_sek:
                        typeof c.value_sek === "number"
                          ? c.value_sek
                          : value,
                    }
                  : {}),
                valid_until: c.valid_until,
                description: c.description,
              };
            }),
          );
        }
      } catch {
        if (!cancelled) setAccountCoupons([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady]);

  const handleCartMerge = useCallback(
    async (strategy: "keep_session" | "keep_user" | "merge") => {
      setCartMergeLoading(true);
      try {
        await fetchWithTimeout(
          "/api/cart/merge",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ strategy }),
          },
          CHECKOUT_FETCH_TIMEOUT_MS,
        );
        setCartMergeOpen(false);
        await fetchCart();
      } finally {
        setCartMergeLoading(false);
      }
    },
    [fetchCart],
  );

  const fetchZoneShopContext = useCallback(async () => {
    setZoneTemplatesLoaded(false);
    try {
      const ar = await fetch("/api/user/active-zone");
      if (!ar.ok) {
        setActiveShop(null);
        setZoneAddressRow(null);
        return;
      }
      const aj = await ar.json();
      const az = aj.activeZone as ResolvedActiveGeoZone | undefined;
      setActiveShop(az ?? null);
      const gid = az?.geoZoneId?.trim();
      if (!gid) {
        setZoneAddressRow(null);
        return;
      }
      const zr = await fetch(
        `/api/user/zone-addresses?geoZoneId=${encodeURIComponent(gid)}`,
      );
      if (!zr.ok) {
        setZoneAddressRow(null);
        return;
      }
      const zj = await zr.json();
      setZoneAddressRow(
        zj.address && typeof zj.address === "object"
          ? (zj.address as UserZoneAddressTemplate)
          : null,
      );
      if (zj.address && typeof zj.address === "object") {
        addressPersistedRef.current = true;
        addressAutoSaveRef.current = true;
      }
    } catch (e) {
      console.error("Failed to load active zone / zone address:", e);
      setActiveShop(null);
      setZoneAddressRow(null);
    } finally {
      setZoneTemplatesLoaded(true);
    }
  }, []);

  // After auth, reload shopping geo + saved zone address (guest → logged-in).
  const zoneContextAfterAuthRef = useRef(false);
  useEffect(() => {
    if (!authReady || zoneContextAfterAuthRef.current) return;
    zoneContextAfterAuthRef.current = true;
    void fetchZoneShopContext();
  }, [authReady, fetchZoneShopContext]);

  const fetchPactPointsBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/user/membership");
      if (res.status === 401) {
        setPactPointsBalance(0);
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
      // never break checkout
      setPactPointsBalance(0);
    }
  }, []);

  useEffect(() => {
    // Initial hydrate: profile + cart in parallel (not serial profile→merge→cart).
    // Merge does not block first paint — CartProvider merges in the background;
    // checkout only awaits merge after OTP (ensureProfileAfterAuth).
    const plan = planCheckoutHydrate("initial");
    void Promise.all([
      fetchProfile().then(() => void fetchZoneShopContext()),
      fetchCart().finally(() => {
        if (!plan.awaitMergeBeforeCart) {
          setPostAuthCartReady(true);
        }
      }),
    ]);
    fetchPactPointsBalance();

    // Check if returning from Stripe payment method setup
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("payment_method_added") === "true") {
      toast.success(t("checkout.paymentMethodAdded"));
      // Clean URL and let PaymentMethodSelector auto-select the new method
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, "", cleanUrl);
    }
  }, [
    fetchProfile,
    fetchCart,
    fetchZoneShopContext,
    fetchPactPointsBalance,
  ]);

  useEffect(() => {
    if (!hasPostalCode) return;

    const fromDb = userZoneRowToDeliveryLines(zoneAddressRow);
    const contactOk = Boolean(
      isCheckoutContactComplete({
        fullName:
          fromDb?.fullName?.trim() || profile?.full_name?.trim() || null,
        email: fromDb?.email?.trim() || profile?.email?.trim() || null,
        phone: fromDb?.phone?.trim() || profile?.phone?.trim() || null,
      }),
    );

    // Never clear the draft while an address field still has focus — unmount
    // without blur leaves addressFieldFocused stuck true and shows
    // "Laddar vinzon…" forever (summary needs !focused; form needs draft).
    if (
      shouldClearDeliveryDraftOnSeed({
        hasCompleteZoneRow: Boolean(fromDb),
        contactOk,
        editingAddress,
        addressFieldFocused,
      })
    ) {
      setDeliveryDraft(null);
      return;
    }

    setDeliveryDraft((prev) => {
      if (prev) {
        // Keep typing; only backfill postal/city if empty.
        if (!prev.postal.trim() && (postalCodeDraft.trim() || fromDb?.postal)) {
          return {
            ...prev,
            postal: postalCodeDraft.trim() || fromDb?.postal || prev.postal,
          };
        }
        return prev;
      }
      if (fromDb) {
        // Profile contact wins — never keep an older zone-template email (D).
        return {
          ...fromDb,
          fullName:
            profile?.full_name?.trim() || fromDb.fullName || null,
          email: profile?.email?.trim() || fromDb.email || null,
          phone: profile?.phone?.trim() || fromDb.phone || null,
        };
      }
      const seedPostal =
        postalCodeDraft.trim() || profile?.postal_code?.trim() || "";
      // Never seed Stockholm shopping-geo city onto a non-Stockholm postal —
      // that contaminated zone matching after guest reload (98131).
      const seedCityRaw =
        activeShop?.city?.trim() || profile?.city?.trim() || "";
      const seedCity =
        seedCityRaw &&
        !(
          /^stockholm$/i.test(seedCityRaw) &&
          seedPostal &&
          !isLikelyStockholmAreaPostal(seedPostal)
        )
          ? seedCityRaw
          : "";
      return {
        street: "",
        city: seedCity,
        postal: seedPostal,
        countryCode:
          activeShop?.countryCode ||
          checkoutMarketCountry ||
          "SE",
        regionCode: activeShop?.regionCode ?? null,
        fullName: profile?.full_name?.trim() || null,
        phone: profile?.phone?.trim() || null,
        email: profile?.email?.trim() || null,
      };
    });
  }, [
    hasPostalCode,
    zoneAddressRow,
    activeShop,
    profile?.full_name,
    profile?.phone,
    profile?.email,
    profile?.city,
    profile?.postal_code,
    postalCodeDraft,
    editingAddress,
    addressFieldFocused,
    checkoutMarketCountry,
  ]);

  // If the address form unmounts without blur (draft cleared while focused),
  // reset the focus flag so we never pin the loading spinner permanently.
  useEffect(() => {
    if (
      !shouldResetAddressFocusWhenDraftMissing({
        hasDeliveryDraft: deliveryDraft !== null,
        addressFieldFocused,
      })
    ) {
      return;
    }
    if (addressFocusBlurTimerRef.current) {
      window.clearTimeout(addressFocusBlurTimerRef.current);
      addressFocusBlurTimerRef.current = null;
    }
    setAddressFieldFocused(false);
  }, [deliveryDraft, addressFieldFocused]);

  // Auto-save progressive address when all required fields are filled.
  // Never auto-save while a field has focus / user is still typing, while
  // editing via "Byt", after payment is open, or once persisted.
  useEffect(() => {
    if (!hasPostalCode || !deliveryDraft || addressSaving) return;
    if (editingAddress || addressFieldFocused) return;
    if (complianceStepRevealed || deliveryComplete) return;
    if (addressPersistedRef.current || addressAutoSaveRef.current) return;

    const contactOk = isCheckoutContactComplete(deliveryDraft);
    const streetOk = isCheckoutStreetComplete(deliveryDraft.street);
    const cityOk = deliveryDraft.city.trim().length > 0;
    const postalOk = deliveryDraft.postal.trim().length > 0;
    const stateOk =
      !isUsConditional ||
      isValidUsStateCode(deliveryDraft.regionCode?.trim() ?? "");

    if (!contactOk || !streetOk || !cityOk || !postalOk || !stateOk) {
      return;
    }

    const settleTimer = window.setTimeout(() => {
      if (
        addressAutoSaveRef.current ||
        addressPersistedRef.current ||
        editingAddress ||
        addressFieldFocused ||
        complianceStepRevealed
      ) {
        return;
      }
      addressAutoSaveRef.current = true;
      void handleSaveZoneDelivery({ silent: false });
    }, 400);

    return () => window.clearTimeout(settleTimer);
  }, [
    hasPostalCode,
    deliveryDraft,
    addressSaving,
    editingAddress,
    addressFieldFocused,
    isUsConditional,
    complianceStepRevealed,
    deliveryComplete,
  ]);

  // After guest ensure-session: persist draft to DB quietly so payment-intent
  // / SetupIntent can read zone address (must not wait for payment card —
  // that deadlocked PE behind "Add delivery details…").
  useEffect(() => {
    if (!authReady || !deliveryComplete) return;
    if (editingAddress || addressSaving) return;
    if (!activeShop?.geoZoneId || zoneAddressRow) return;
    if (authAddressPersistRef.current) return;

    const lines =
      deliveryDraft ??
      deliverySnapshotRef.current ??
      effectiveDelivery;
    if (!lines) return;

    const contactOk = isCheckoutContactComplete(lines);
    const streetOk = isCheckoutStreetComplete(lines.street);
    const cityOk = lines.city.trim().length > 0;
    const postalOk = lines.postal.trim().length > 0;
    const stateOk =
      !isUsConditional ||
      isValidUsStateCode(lines.regionCode?.trim() ?? "");
    if (!contactOk || !streetOk || !cityOk || !postalOk || !stateOk) {
      return;
    }

    authAddressPersistRef.current = true;
    void handleSaveZoneDelivery({ silent: true, lines });
  }, [
    authReady,
    deliveryComplete,
    editingAddress,
    addressSaving,
    activeShop?.geoZoneId,
    zoneAddressRow,
    deliveryDraft,
    effectiveDelivery,
    isUsConditional,
  ]);

  // Soft handoff: reveal age/terms after delivery is complete.
  useEffect(() => {
    if (!deliveryComplete) {
      setComplianceStepRevealed(false);
      setPaymentCardRevealed(false);
      return;
    }
    const revealTimer = window.setTimeout(() => {
      setComplianceStepRevealed(true);
      complianceSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 420);
    return () => window.clearTimeout(revealTimer);
  }, [deliveryComplete]);

  // Dual-offer card path: terms are recorded on the binding confirm (legal +
  // terms line under Köp), not via a mid-flow checkbox — so PE can mount as
  // soon as continue unlocks + DOB is valid.
  const complianceComplete =
    ageConfirmed &&
    (dualOfferCardStepUnlocked || termsAccepted) &&
    (!isUsConditional || usConditionalAck);

  useEffect(() => {
    if (
      !complianceComplete ||
      !complianceStepRevealed ||
      !cart ||
      cart.totalQuantity <= 0
    ) {
      return;
    }
    emitCheckoutStepCompleted("age_terms");
  }, [complianceComplete, complianceStepRevealed, cart]);

  // Warm Stripe.js + create Setup/PaymentIntent after compliance is complete.
  // Dual-offer review isolation: never prefetch / keep intents while dual surface active.
  useEffect(() => {
    if (!legacySharedPalletPaymentAllowed) {
      setPrefetchedStripeIntent(null);
      stripePrefetchKeyRef.current = null;
      return;
    }
    // Never create SetupIntent / PaymentIntent while the order is blocked
    // (B2C cart below 6 bottles). Matches confirm-route rejection.
    if (!isValidCart) {
      setPrefetchedStripeIntent(null);
      stripePrefetchKeyRef.current = null;
      return;
    }
    if (
      !paymentCardRevealed ||
      !authReady ||
      (requiresSelectedPallet(fulfillmentChannel) && !selectedPallet?.id)
    ) {
      return;
    }
    if (!complianceComplete || !legalGatePayload) {
      setPrefetchedStripeIntent(null);
      stripePrefetchKeyRef.current = null;
      return;
    }
    if (isUsConditional && !usConditionalAck) {
      setPrefetchedStripeIntent(null);
      stripePrefetchKeyRef.current = null;
      return;
    }

    // StripePaymentSection owns /api/checkout/payment-intent create.
    // A parallel prefetch here caused triple PI calls + Elements remounts.
    warmStripeJs();
  }, [
    legacySharedPalletPaymentAllowed,
    isValidCart,
    paymentCardRevealed,
    complianceComplete,
    legalGatePayload,
    authReady,
    selectedPallet?.id,
    fulfillmentChannel,
    isUsConditional,
    usConditionalAck,
  ]);

  // If age/terms become incomplete again, collapse payment.
  // Dual-offer card unlock keeps PE mounted (terms are under bind CTA).
  useEffect(() => {
    if (dualOfferCardStepUnlocked) return;
    if (!complianceStepRevealed || !complianceComplete) {
      setPaymentCardRevealed(false);
    }
  }, [complianceStepRevealed, complianceComplete, dualOfferCardStepUnlocked]);

  useEffect(() => {
    if (!dualOfferReviewActive) {
      setDualOfferCardStepUnlocked(false);
      setPaymentElementComplete(false);
      return;
    }
    // Dual review active but continue not clicked yet: keep Stripe cold.
    if (!dualOfferCardStepUnlocked) {
      setPaymentCardRevealed(false);
      setPrefetchedStripeIntent(null);
      stripePrefetchKeyRef.current = null;
      setPaymentElementComplete(false);
    }
  }, [dualOfferReviewActive, dualOfferCardStepUnlocked]);

  const handleContinueToPayment = useCallback(() => {
    // Attempt-time analytics only (never on passive field status).
    if (!deliveryComplete) {
      trackCheckoutStepBlocked({
        step: "age_terms",
        reason: resolveAgeTermsBlockReason(),
      });
      return;
    }
    if (!complianceComplete) {
      trackCheckoutStepBlocked({
        step: "age_terms",
        reason: "purchase_disabled",
      });
      return;
    }
    // Quote gates the final Pay CTA, not Betalkort reveal. Never emit
    // checkout_step_blocked for payment when Fortsätt still opens the card
    // step (idle/loading quote is expected for guests before authReady).
    if (!legacySharedPalletPaymentAllowed) {
      trackCheckoutStepBlocked({
        step: "payment",
        reason: "purchase_disabled",
      });
      return;
    }
    setPaymentCardRevealed(true);
    window.setTimeout(() => {
      paymentSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
  }, [
    deliveryComplete,
    complianceComplete,
    legacySharedPalletPaymentAllowed,
    resolveAgeTermsBlockReason,
  ]);

  const handleLockedAgeStepAttempt = useCallback(() => {
    if (deliveryComplete) return;
    trackCheckoutStepBlocked({
      step: "age_terms",
      reason: resolveAgeTermsBlockReason(),
    });
  }, [deliveryComplete, resolveAgeTermsBlockReason]);

  const handleSharedPalletCardStepRequest = useCallback(() => {
    // Blocked carts must never unlock Payment Element / SetupIntent create.
    if (!isValidCart) return;
    setDualOfferCardStepUnlocked(true);
    setPaymentCardRevealed(true);
    // Record terms version now so SetupIntent / PE can create without a
    // checkbox; the bind CTA still shows the terms line as acceptance UI.
    handleTermsChecked(true);
    if (!complianceStepRevealed) {
      setComplianceStepRevealed(true);
    }
    window.setTimeout(() => {
      (complianceSectionRef.current ?? paymentSectionRef.current)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
  }, [complianceStepRevealed, handleTermsChecked, isValidCart]);

  // If the cart drops below the 6-bottle minimum after continue, collapse the
  // card step so no SetupIntent is created or confirmed for a blocked order.
  useEffect(() => {
    if (isValidCart || !dualOfferCardStepUnlocked) return;
    setDualOfferCardStepUnlocked(false);
    setPaymentCardRevealed(false);
    setPrefetchedStripeIntent(null);
    stripePrefetchKeyRef.current = null;
    setPaymentElementComplete(false);
  }, [isValidCart, dualOfferCardStepUnlocked]);

  // Initial zone matching when cart and zone context are loaded
  useEffect(() => {
    if (cart && cart.totalQuantity > 0 && !loading && zoneTemplatesLoaded) {
      console.log("🚀 Initial zone matching triggered");
      void updateZoneInfo(undefined, {
        // Avoid spinner flash when reloading zone context after OTP/auth.
        silent: zoneFetchCompleted,
      });
    }
  }, [cart, loading, zoneTemplatesLoaded]);

  // Validate cart on load and when cart changes
  useEffect(() => {
    if (!cart || cart.totalQuantity === 0) {
      console.log("🔍 [Checkout] Cart empty, skipping validation");
      setValidations([]);
      setIsValidCart(true);
      return;
    }

    const controller = new AbortController();

    const validateCart = async () => {
      try {
        console.log(
          "🔍 [Checkout] Validating cart with",
          cart.totalQuantity,
          "bottles",
        );
        const response = await fetch("/api/cart/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cart }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`cart validate HTTP ${response.status}`);
        }
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error("cart validate returned non-JSON");
        }
        const result = await response.json();
        if (controller.signal.aborted) return;
        console.log("✅ [Checkout] Validation complete:", {
          isValid: result.isValid,
          validations: result.producerValidations?.length || 0,
        });
        setValidations(
          (result.producerValidations || []) as ProducerValidation[],
        );
        setIsValidCart(result.isValid);
        console.log("🎯 [Checkout] Updated isValidCart to:", result.isValid);
      } catch (error) {
        if (controller.signal.aborted) return;
        const isAbort =
          (error instanceof DOMException && error.name === "AbortError") ||
          (error instanceof Error && error.name === "AbortError");
        if (isAbort) return;
        // HMR / offline / transient network — fail open without red overlay noise.
        const msg = error instanceof Error ? error.message : String(error);
        if (/failed to fetch|networkerror|load failed/i.test(msg)) {
          console.warn("[Checkout] Cart validation skipped (network):", msg);
          setValidations([]);
          setIsValidCart(true);
          return;
        }
        console.error("Validation error:", error);
        setValidations([]);
        setIsValidCart(true); // Fail open
      }
    };

    void validateCart();
    return () => controller.abort();
  }, [cart]);

  useEffect(() => {
    // Only rematch zones when location fields change — not name/email/phone.
    if (!cart || cart.totalQuantity === 0) return;
    const postal = zoneLocationKey.split("|")[0];
    if (!postal) return;
    if (zoneLocationKey === lastZoneLocationKeyRef.current) return;

    const timeoutId = setTimeout(() => {
      console.log("🔄 Location change triggered zone matching");
      void updateZoneInfo();
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [zoneLocationKey, cart, activeShop?.geoZoneId]);

  const updateZoneInfo = async (
    overrideEff?: ZoneDeliveryLines | null,
    opts?: { silent?: boolean },
  ) => {
    if (overrideEff) {
      pendingZoneOverrideRef.current = overrideEff;
    }

    if (!cart || cart.totalQuantity === 0) {
      setZoneLoading(false);
      setZoneFetchCompleted(true);
      return;
    }

    if (zoneInfoFetchInProgressRef.current) {
      console.log("⏳ Zone update already in progress, queuing refetch...");
      zoneInfoNeedsRefetchRef.current = true;
      return;
    }
    zoneInfoFetchInProgressRef.current = true;

    const queuedOverride = pendingZoneOverrideRef.current;
    pendingZoneOverrideRef.current = null;

    // Prefer refs over render closures — a queued refetch after profile/zone
    // save must see Kiruna, not a stale Stockholm row from the in-flight render.
    const eff =
      overrideEff ??
      queuedOverride ??
      deliverySnapshotRef.current ??
      userZoneRowToDeliveryLines(zoneAddressRow) ??
      deliveryDraft;

    const nextLocationKey = [
      eff?.postal?.trim() || "",
      eff?.city?.trim() || "",
      eff?.countryCode?.trim() || "",
      eff?.regionCode?.trim() || "",
    ].join("|");

    const silent =
      opts?.silent === true ||
      (Boolean(nextLocationKey.split("|")[0]) &&
        nextLocationKey === lastZoneLocationKeyRef.current &&
        zoneFetchCompleted);

    if (!silent) {
      setZoneLoading(true);
      setZoneTimedOut(false);
    }

    const zoneController = new AbortController();
    const zoneTimeoutId = window.setTimeout(() => {
      zoneController.abort();
    }, 15_000);

    try {
      const isUsingFallback = Boolean(
        activeShop?.geoZoneId &&
          (!eff || !isZoneDeliveryCompleteForActiveGeo(activeShop, eff)),
      );

      let deliveryAddress: {
        postcode: string;
        city: string;
        countryCode: string;
      } | null = null;

      if (
        activeShop?.geoZoneId &&
        eff &&
        isZoneDeliveryCompleteForActiveGeo(activeShop, eff)
      ) {
        // Never inject shopping-geo Stockholm onto a Göteborg/Malmö postal —
        // that poisoned Mapbox (and the zones cache key) after guest reload.
        const city = sanitizeDeliveryCityForZoneMatch(
          eff.postal,
          eff.city?.trim() || activeShop.city?.trim() || eff.city,
        );
        deliveryAddress = {
          postcode: eff.postal,
          city: city || eff.postal.replace(/\s+/g, "") || eff.city,
          countryCode: eff.countryCode,
        };
      } else if (
        !activeShop?.geoZoneId &&
        eff?.postal?.trim() &&
        eff?.city?.trim() &&
        eff?.countryCode?.trim()
      ) {
        // Guest / no shopping geo: still match zones from draft or saved lines.
        const city = sanitizeDeliveryCityForZoneMatch(
          eff.postal.trim(),
          eff.city.trim(),
        );
        deliveryAddress = {
          postcode: eff.postal.trim(),
          city: city || eff.postal.trim().replace(/\s+/g, ""),
          countryCode: eff.countryCode.trim().toUpperCase(),
        };
      } else if (
        !activeShop?.geoZoneId &&
        profile?.address &&
        profile?.city &&
        profile?.postal_code
      ) {
        const countryCode = getCountryCodeFromProfileCountry(
          profile.country ?? "",
        );
        if (!countryCode) {
          setZoneInfo({
            pickupZone: null,
            pickupZoneId: null,
            deliveryZone: null,
            selectedDeliveryZoneId: null,
            availableDeliveryZones: [],
            pallets: [],
            usingFallbackAddress: !profile?.address,
            zoneError: "UNSUPPORTED_COUNTRY",
            zoneErrorMessage:
              browseOnlyCountryMessage,
          });
          setSelectedPallet(null);
          setZoneLoading(false);
          return;
        }
        deliveryAddress = {
          postcode: profile.postal_code || "",
          city: profile.city || "",
          countryCode,
        };
      } else {
        // Postal-first: match delivery options before street is known.
        const postalOnly = (
          eff?.postal?.trim() ||
          postalCodeDraft.trim() ||
          profile?.postal_code?.trim() ||
          ""
        ).replace(/\s+/g, "");
        // Drop Stockholm shopping-geo city when postal is clearly outside that area.
        const cityGuess = sanitizeDeliveryCityForZoneMatch(
          postalOnly,
          eff?.city?.trim() ||
            activeShop?.city?.trim() ||
            profile?.city?.trim() ||
            "",
        );
        const ccGuess = (
          eff?.countryCode?.trim() ||
          activeShop?.countryCode ||
          getCountryCodeFromProfileCountry(profile?.country ?? "") ||
          "SE"
        ).toUpperCase();
        const postalOk = isUsConditional
          ? postalOnly.length >= 3
          : /^\d{5}$/.test(postalOnly);

        if (postalOk && cityGuess && ccGuess.length === 2) {
          deliveryAddress = {
            postcode: postalOnly,
            city: cityGuess,
            countryCode: ccGuess,
          };
        } else if (postalOk && ccGuess.length === 2) {
          // City missing (e.g. guest / geo not loaded) — geocode via postcode only.
          // Never invent Stockholm: that falsely matched the SE delivery zone.
          deliveryAddress = {
            postcode: postalOnly,
            city: postalOnly,
            countryCode: ccGuess,
          };
        } else {
          console.log(
            "⚠️ No complete zone delivery — keeping previous zone info",
          );
          setZoneInfo((prev) => ({
            ...prev,
            usingFallbackAddress: isUsingFallback,
          }));
          setZoneFetchCompleted(true);
          setZoneLoading(false);
          return;
        }
      }

      console.log("🚀 Sending zone request:", {
        cartItems: cart.lines,
        deliveryAddress,
      });

      const zoneResponse = await fetch("/api/checkout/zones", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          cartItems: cart.lines,
          deliveryAddress,
        }),
        signal: zoneController.signal,
      });

      if (zoneResponse.ok) {
        const rawJson: unknown = await zoneResponse.json();
        const hasCompleteAddress =
          deliveryAddress.postcode &&
          deliveryAddress.city &&
          deliveryAddress.countryCode;

        const zd =
          rawJson && typeof rawJson === "object"
            ? (rawJson as Record<string, unknown>)
            : null;

        if (zd?.error === "UNSUPPORTED_COUNTRY") {
          setZoneFetchCompleted(true);
          setZoneInfo({
            pickupZone:
              typeof zd.pickupZoneName === "string" ? zd.pickupZoneName : null,
            pickupZoneId:
              typeof zd.pickupZoneId === "string"
                ? zd.pickupZoneId
                : zd.pickupZoneId === null
                  ? null
                  : undefined,
            deliveryZone: null,
            selectedDeliveryZoneId: null,
            availableDeliveryZones: [],
            pallets: [],
            usingFallbackAddress: isUsingFallback,
            zoneError: "UNSUPPORTED_COUNTRY",
            zoneErrorMessage:
              browseOnlyCountryMessage,
          });
          setSelectedPallet(null);
          return;
        }

        if (zd?.error === "NO_DELIVERY_ZONE") {
          const msg =
            typeof zd.message === "string" && zd.message.trim()
              ? zd.message
              : t("checkout.noDeliveryArea");
          console.log("✅ Zone response: no delivery zone", { msg, zd });
          setZoneFetchCompleted(true);
          setZoneInfo({
            pickupZone:
              typeof zd.pickupZoneName === "string" ? zd.pickupZoneName : null,
            pickupZoneId:
              typeof zd.pickupZoneId === "string"
                ? zd.pickupZoneId
                : zd.pickupZoneId === null
                  ? null
                  : undefined,
            deliveryZone: null,
            selectedDeliveryZoneId: null,
            availableDeliveryZones: [],
            pallets: [],
            usingFallbackAddress: isUsingFallback,
            zoneError: "NO_DELIVERY_ZONE",
            zoneErrorMessage: msg,
          });
          setSelectedPallet(null);
          return;
        }

        if (!zd) {
          return;
        }

        type ZonesApiOk = {
          pickupZoneId?: string | null;
          deliveryZoneId?: string | null;
          pickupZoneName?: string | null;
          deliveryZoneName?: string | null;
          availableDeliveryZones?: Array<{
            id: string;
            name: string;
            centerLat: number;
            centerLon: number;
            radiusKm: number;
          }>;
          pallets?: PalletInfo[];
        };

        const zoneData = zd as ZonesApiOk;

        console.log("✅ Zone response received:", {
          zoneData,
          hasCompleteAddress,
          deliveryAddress,
          isUsingFallback,
          pickupZone: zoneData.pickupZoneName,
          deliveryZone: zoneData.deliveryZoneName,
          pallets: zoneData.pallets,
        });

        // Prefer server deliveryZoneId (already prefers accepting open pallet).
        // Do not re-sort by radius alone — that could pick "Gothenburg" 150 km
        // without a pall over "Göteborg" 50 km with an open pall (# Camille 22/11).
        let selectedDeliveryZoneId = zoneData.deliveryZoneId ?? null;
        let selectedDeliveryZoneName = zoneData.deliveryZoneName ?? null;

        const nextPalletsPreview = zoneData.pallets || [];
        if (
          zoneData.availableDeliveryZones &&
          zoneData.availableDeliveryZones.length > 0
        ) {
          const palletZoneIds = new Set(
            nextPalletsPreview
              .map((p) =>
                typeof p.delivery_zone_id === "string"
                  ? p.delivery_zone_id.trim()
                  : "",
              )
              .filter(Boolean),
          );
          const byRadius = [...zoneData.availableDeliveryZones].sort(
            (a, b) => a.radiusKm - b.radiusKm,
          );
          const ordered = preferDeliveryZoneWithAcceptingPallet(
            byRadius,
            palletZoneIds,
          );
          const serverPreferred =
            selectedDeliveryZoneId &&
            ordered.find((z) => z.id === selectedDeliveryZoneId);
          const pick = serverPreferred ?? ordered[0];
          if (pick) {
            selectedDeliveryZoneId = pick.id;
            selectedDeliveryZoneName = pick.name;
            console.log(
              `🎯 Auto-selected delivery zone: ${selectedDeliveryZoneName} (${pick.radiusKm}km radius)`,
            );
          }
        }

        // Auto-select the pallet with the most reserved bottles
        let autoSelectedPallet = null;
        if (nextPalletsPreview.length > 0) {
          // Sort by current bottles (most reserved first)
          const sortedPallets = [...nextPalletsPreview].sort(
            (a, b) => b.currentBottles - a.currentBottles,
          );
          autoSelectedPallet = sortedPallets[0];
          console.log(
            `🎯 Auto-selected pallet: ${autoSelectedPallet.name} (${autoSelectedPallet.currentBottles} bottles reserved)`,
          );
        }

        console.log("📦 Setting zone info:", {
          pickupZone: zoneData.pickupZoneName,
          pickupZoneId: zoneData.pickupZoneId,
          deliveryZone: selectedDeliveryZoneName,
          selectedDeliveryZoneId,
          pallets: zoneData.pallets?.length || 0,
        });

        const nextPickup =
          typeof zoneData.pickupZoneName === "string" &&
          zoneData.pickupZoneName.trim()
            ? zoneData.pickupZoneName.trim()
            : null;
        const nextPallets = zoneData.pallets || [];
        const hasRouting = Boolean(
          nextPickup ||
            nextPallets.length > 0 ||
            selectedDeliveryZoneId ||
            selectedDeliveryZoneName,
        );

        setZoneFetchCompleted(true);
        const previousLocationKey = lastZoneLocationKeyRef.current;
        lastZoneLocationKeyRef.current = nextLocationKey;

        if (!hasRouting) {
          // Empty geo match: keep a previous success only for cart races on the
          // same location. If postal/city changed (e.g. Stockholm → Kiruna),
          // clearing avoids stale Delad-pall / 99 kr from the prior match.
          const locationChanged =
            previousLocationKey !== "" &&
            previousLocationKey !== nextLocationKey;
          if (locationChanged) {
            setZoneInfo({
              pickupZone: null,
              pickupZoneId: null,
              deliveryZone: null,
              selectedDeliveryZoneId: null,
              availableDeliveryZones: [],
              pallets: [],
              usingFallbackAddress: isUsingFallback,
              zoneError: null,
              zoneErrorMessage: undefined,
            });
            setSelectedPallet(null);
          } else {
            setZoneInfo((prev) => {
              if (
                prev.pickupZone ||
                (prev.pallets?.length ?? 0) > 0 ||
                prev.selectedDeliveryZoneId
              ) {
                return prev;
              }
              return {
                pickupZone: null,
                pickupZoneId: null,
                deliveryZone: null,
                selectedDeliveryZoneId: null,
                availableDeliveryZones: [],
                pallets: [],
                usingFallbackAddress: isUsingFallback,
                zoneError: null,
                zoneErrorMessage: undefined,
              };
            });
          }
        } else {
          setZoneInfo({
            pickupZone: nextPickup,
            pickupZoneId: zoneData.pickupZoneId ?? null,
            deliveryZone: selectedDeliveryZoneName,
            selectedDeliveryZoneId: selectedDeliveryZoneId,
            availableDeliveryZones: zoneData.availableDeliveryZones || [],
            pallets: nextPallets,
            usingFallbackAddress: isUsingFallback,
            zoneError: null,
            zoneErrorMessage: undefined,
          });

          if (autoSelectedPallet) {
            setSelectedPallet(autoSelectedPallet);
          } else {
            setSelectedPallet(null);
          }
        }
      } else {
        console.error(
          "❌ Zone response failed:",
          zoneResponse.status,
          await zoneResponse.text(),
        );
        setZoneFetchCompleted(true);
      }
    } catch (error) {
      const isAbort =
        (error instanceof DOMException && error.name === "AbortError") ||
        (error instanceof Error && error.name === "AbortError");
      if (isAbort) {
        console.warn("[Checkout] zone match timed out / aborted");
        setZoneTimedOut(true);
      } else {
        console.error("Failed to update zone info:", error);
      }
      setZoneFetchCompleted(true);
    } finally {
      window.clearTimeout(zoneTimeoutId);
      zoneInfoFetchInProgressRef.current = false;
      setZoneLoading(false);
      if (zoneInfoNeedsRefetchRef.current) {
        zoneInfoNeedsRefetchRef.current = false;
        const again = pendingZoneOverrideRef.current;
        pendingZoneOverrideRef.current = null;
        const againLines = again ?? deliverySnapshotRef.current;
        const againKey = againLines
          ? [
              againLines.postal?.trim() || "",
              againLines.city?.trim() || "",
              againLines.countryCode?.trim() || "",
              againLines.regionCode?.trim() || "",
            ].join("|")
          : "";
        // Skip no-op refetch that would re-enter loading for the same postal.
        if (againKey && againKey === lastZoneLocationKeyRef.current) {
          return;
        }
        void updateZoneInfo(again ?? undefined);
      }
    }
  };

  const handleSaveZoneDelivery = async (opts?: {
    silent?: boolean;
    lines?: ZoneDeliveryLines | null;
  }) => {
    const silent = opts?.silent === true;
    const eff = opts?.lines ?? deliveryDraft;
    if (
      !eff ||
      !isCheckoutStreetComplete(eff.street) ||
      !eff.city?.trim() ||
      !eff.postal?.trim()
    ) {
      return;
    }
    if (
      activeShop?.geoZoneId &&
      !isZoneDeliveryCompleteForActiveGeo(activeShop, eff)
    ) {
      if (!silent) toast.error(t("checkout.completeZoneFields"));
      return;
    }

    setAddressSaving(true);
    try {
      if (activeShop?.geoZoneId) {
        const res = await fetch(
          `/api/user/zone-addresses/${encodeURIComponent(activeShop.geoZoneId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              full_name: eff.fullName || undefined,
              phone: eff.phone || undefined,
              email: eff.email || undefined,
              address_line1: eff.street,
              city: eff.city,
              postal_code: eff.postal,
              country_code: eff.countryCode,
              region_code: eff.regionCode || null,
            }),
          },
        );
        if (res.status === 401) {
          // Guest: keep draft as source of truth (+ sessionStorage for F5)
          addressPersistedRef.current = true;
          addressAutoSaveRef.current = true;
          setEditingAddress(false);
          storePostalDraft({
            postal: eff.postal,
            city: eff.city,
            street: eff.street,
            countryCode: eff.countryCode,
            regionCode: eff.regionCode,
            fullName: eff.fullName ?? undefined,
            email: eff.email ?? undefined,
            phone: eff.phone ?? undefined,
          });
          if (!silent) toast.success(t("checkout.deliverySaved"));
          await updateZoneInfo(eff, { silent: true });
          if (eff.postal && eff.countryCode) {
            void checkBudbeeAvailability(eff.postal, eff.countryCode);
          }
          return;
        }
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
          };
          const locale =
            shopping.locale === "en" ? ("en" as const) : ("sv" as const);
          throw new Error(
            customerZoneSaveErrorMessage(
              j.code === "geo_zone_misconfigured"
                ? "Wine zone is misconfigured"
                : j.error,
              locale,
            ) || t("checkout.saveFailed"),
          );
        }
        const j = (await res.json()) as { address?: UserZoneAddressTemplate };
        // Prefer the lines we just saved — a stale PATCH response must not
        // wipe street/city/postal (guest Ändra second-save wipe).
        if (j.address) {
          setZoneAddressRow({
            ...j.address,
            full_name: eff.fullName || j.address.full_name,
            email: eff.email || j.address.email,
            phone: eff.phone || j.address.phone,
            address_line1: eff.street || j.address.address_line1,
            city: eff.city || j.address.city,
            postal_code: eff.postal || j.address.postal_code,
            country_code: eff.countryCode || j.address.country_code,
            region_code: eff.regionCode || j.address.region_code,
          });
        }
        setDeliveryDraft(null);
        setEditingAddress(false);
        addressPersistedRef.current = true;
        addressAutoSaveRef.current = true;
        if (!silent) toast.success(t("checkout.deliverySaved"));
        const savedLines = eff;
        await updateZoneInfo(savedLines, { silent: true });
        if (eff.postal && eff.countryCode) {
          void checkBudbeeAvailability(eff.postal, eff.countryCode);
        }
        return;
      }

      // No shopping geo — persist via profile (or guest draft).
      await handleProfileSaved({
        full_name: eff.fullName || "",
        email: eff.email || "",
        phone: eff.phone || "",
        address: eff.street,
        city: eff.city,
        postal_code: eff.postal,
        country: eff.countryCode,
        region: eff.regionCode || "",
      });
      setEditingAddress(false);
      addressPersistedRef.current = true;
      addressAutoSaveRef.current = true;
    } catch (e) {
      addressAutoSaveRef.current = false;
      if (!silent) {
        toast.error(e instanceof Error ? e.message : t("checkout.saveFailed"));
      }
    } finally {
      setAddressSaving(false);
    }
  };

  const handleProfileSaved = async (updatedProfile: UserProfile) => {
    const countryCode =
      getCountryCodeFromProfileCountry(updatedProfile.country ?? null) ??
      activeShop?.countryCode ??
      "SE";

    const savedLines = profileAddressToDeliveryLines({
      address: updatedProfile.address,
      city: updatedProfile.city,
      postal_code: updatedProfile.postal_code,
      countryCode,
      region: updatedProfile.region ?? activeShop?.regionCode ?? null,
      full_name: updatedProfile.full_name,
      phone: updatedProfile.phone,
      email: updatedProfile.email,
    });

    const normalizedProfile: UserProfile = savedLines
      ? {
          ...updatedProfile,
          address: savedLines.street,
          city: savedLines.city,
          postal_code: savedLines.postal,
          country: countryCode,
          region: savedLines.regionCode ?? updatedProfile.region,
        }
      : updatedProfile;

    setProfile(normalizedProfile);

    if (savedLines) {
      // ProfileInfoModal writes profiles; checkout displays zoneAddressRow first.
      // Align (and persist) the zone template so Sparat. actually updates steg 1–2.
      const resolved = resolveDeliveryAfterProfileSave({
        zoneAddressRow,
        savedLines,
      });
      // Postal change via Ändra must drop sticky Direkt (same as draft commit).
      const prevPostal =
        fulfillmentChannelPostalRef.current ||
        readStoredFulfillmentPostal() ||
        postalCodeDraft.trim() ||
        "";
      if (
        shouldResetFulfillmentOnPostalChange({
          previousPostal: prevPostal,
          nextPostal: savedLines.postal,
          minDigits: isUsConditional ? 3 : 5,
        })
      ) {
        clearStoredFulfillmentChannel();
        fulfillmentUserSetRef.current = false;
        fulfillmentRestoredRef.current = false;
        setServerQuote(null);
        setQuoteStatus("loading");
        setFulfillmentChannel(
          palletCloseSwitchDirect && directBoxCheckoutEnabled
            ? "direct_box"
            : defaultFulfillmentChannel(),
        );
      }
      fulfillmentChannelPostalRef.current = savedLines.postal;
      setZoneAddressRow(resolved.nextZoneAddressRow);
      setDeliveryDraft(resolved.nextDeliveryDraft);
      setPostalCodeDraft(savedLines.postal);
      // Ändra must update session postal draft — otherwise F5 restores the
      // previous postal and PR316 clears sticky Direkt (Camille 11151).
      storePostalDraft({
        postal: savedLines.postal,
        city: savedLines.city,
        street: savedLines.street,
        countryCode: savedLines.countryCode,
        regionCode: savedLines.regionCode,
        fullName: savedLines.fullName ?? undefined,
        email: savedLines.email ?? undefined,
        phone: savedLines.phone ?? undefined,
      });
      addressPersistedRef.current = true;
      addressAutoSaveRef.current = true;
      setEditingAddress(false);

      toast.success(t("checkout.saved"));

      if (resolved.needsZoneAddressPersist && activeShop?.geoZoneId) {
        // Persist to user_zone_addresses so reload keeps Kiruna (not Stockholm).
        await handleSaveZoneDelivery({ silent: true, lines: savedLines });
      } else {
        void updateZoneInfo(savedLines);
      }
      void checkBudbeeAvailability(savedLines.postal, countryCode);
      return;
    }

    setDeliveryDraft((d) => {
      const base = d ?? {
        street: "",
        city: "",
        postal: "",
        countryCode,
        regionCode: activeShop?.regionCode ?? null,
        fullName: "",
        phone: "",
        email: "",
      };
      return {
        ...base,
        fullName: updatedProfile.full_name?.trim() || base.fullName,
        phone: updatedProfile.phone?.trim() || base.phone,
        email: updatedProfile.email?.trim() || base.email,
        street: updatedProfile.address?.trim() || base.street,
        city: updatedProfile.city?.trim() || base.city,
        postal: updatedProfile.postal_code?.trim() || base.postal,
        countryCode: countryCode || base.countryCode,
        regionCode:
          updatedProfile.region?.trim() ||
          base.regionCode ||
          activeShop?.regionCode ||
          null,
      };
    });

    if (updatedProfile.postal_code) {
      setPostalCodeDraft(
        updatedProfile.postal_code.trim().replace(/\s+/g, ""),
      );
    }

    toast.success(t("checkout.profileSavedAddAddress"));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!profile?.email) {
      toast.error(t("checkout.addProfileFirst"));
      return;
    }

    // Payment method validation removed - no payment required until pallet fills

    // Check 6-bottle validation (already validated in useEffect, this is just a safeguard)
    if (!isValidCart) {
      console.error(
        "❌ [Checkout] Cart validation failed - button should be disabled",
      );
      toast.error(t("checkout.sixBottleRequirement"));
      return;
    }

    setIsFinalizingReservation(true); // legacy path: show finalizing modal

    if (zoneInfo.zoneError === "UNSUPPORTED_COUNTRY") {
      setIsFinalizingReservation(false);
      toast.error(
        zoneInfo.zoneErrorMessage?.trim() ||
          browseOnlyCountryMessage,
      );
      return;
    }

    if (zoneInfo.zoneError === "NO_DELIVERY_ZONE") {
      // Hard-block only when no channel can fulfill (direct may cover out-of-zone).
      if (
        fulfillmentChannel !== "direct_box" ||
        !postalFulfillment.directBoxAvailable
      ) {
        setIsFinalizingReservation(false);
        toast.error(
          zoneInfo.zoneErrorMessage?.trim() ||
            t("checkout.noDeliveryArea"),
        );
        return;
      }
    }

    const deliveryZoneReadyForSubmit =
      Boolean(zoneInfo.selectedDeliveryZoneId) ||
      (typeof selectedPallet?.delivery_zone_id === "string" &&
        selectedPallet.delivery_zone_id.trim() !== "");

    // Shared pallet still needs a matched delivery zone; direct_box does not.
    if (
      fulfillmentChannel === "shared_pallet" &&
      hasZoneDeliveryReady &&
      !deliveryZoneReadyForSubmit
    ) {
      setIsFinalizingReservation(false);
      toast.error(t("checkout.noDeliveryZoneMatch"));
      return;
    }

    // Check if pallet is available (should be auto-selected) — shared only.
    if (
      fulfillmentChannel === "shared_pallet" &&
      zoneInfo.pallets &&
      zoneInfo.pallets.length > 0 &&
      !selectedPallet
    ) {
      setIsFinalizingReservation(false);
      toast.error(t("checkout.noPalletLocation"));
      return;
    }

    // Prepare form data
    const formData = new FormData();
    
    const effSubmit =
      userZoneRowToDeliveryLines(zoneAddressRow) ?? deliveryDraft;

    // Customer details
    formData.append(
      "fullName",
      effSubmit?.fullName || profile?.full_name || "",
    );
    formData.append("email", effSubmit?.email || profile?.email || "");
    formData.append("phone", effSubmit?.phone || profile?.phone || "");

    // Payment method (only for warehouse orders)
    if (hasWarehouseItems) {
      formData.append("paymentMethodType", paymentMethod);
    }

    if (effSubmit) {
      formData.append("street", effSubmit.street);
      formData.append("postcode", effSubmit.postal);
      formData.append("city", effSubmit.city);
      formData.append("countryCode", effSubmit.countryCode);
      if (effSubmit.regionCode) {
        formData.append("regionCode", effSubmit.regionCode);
      }
    }

    // Zone information
    const zoneIdForSubmit =
      zoneInfo.selectedDeliveryZoneId ||
      (isUsConditional ? selectedPallet?.delivery_zone_id?.trim() ?? "" : "");
    if (zoneIdForSubmit) {
      formData.append("selectedDeliveryZoneId", zoneIdForSubmit);
    }
    
    // Pallet information
    if (selectedPallet) {
      formData.append("selectedPalletId", selectedPallet.id);
    }
    if (directBoxCheckoutEnabled) {
      formData.append("fulfillment_channel", fulfillmentChannel);
    }

    // Payment method removed - using new payment flow

    // Optional: share allocations
    if (shareAllocation && shareFriendIds && shareFriendIds.length > 0) {
      formData.append(
        "shareBottles",
        JSON.stringify({
          friendIds: shareFriendIds,
          allocations: shareAllocation,
        }),
      );
    }

    if (Number.isFinite(redeemPoints) && redeemPoints > 0) {
      formData.append("pact_points_redeem", String(Math.floor(redeemPoints)));
    }

    {
      const { visitorId, firstTouch } = ensureVisitorIdentity();
      if (visitorId) formData.append("visitor_id", visitorId);
      const analyticsSessionId = getAnalyticsSessionId();
      if (analyticsSessionId) {
        formData.append("session_id", analyticsSessionId);
      }
      if (firstTouch) {
        formData.append("first_touch", JSON.stringify(firstTouch));
      }
      if (isInternalDevice()) {
        formData.append("internal", "true");
      }
      formData.append("idempotency_key", idempotencyKey);
    }

    try {
      const response = await fetch("/api/checkout/confirm", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        // Successful API call returns JSON with redirectUrl (do not rely on fetch redirects)
        const contentType = response.headers.get("content-type") || "";
        let redirectUrl: string | null = null;
        if (contentType.includes("application/json")) {
          const data: unknown = await response.json().catch(() => null);
          if (data && typeof data === "object") {
            const d = data as Record<string, unknown>;
            redirectUrl =
              typeof d.redirectUrl === "string" ? d.redirectUrl : null;
          }
        }

        toast.success(t("checkout.reservationSuccess"));

        emitCheckoutStepCompleted("payment");
        checkoutCompletedRef.current = true;
        clearCheckoutSessionDrafts();
        clearCheckoutAnalyticsSession();
        window.location.href =
          redirectUrl ||
          (shopping.locale === "en"
            ? "/en/checkout/success"
            : "/checkout/success");
      } else {
        setIsFinalizingReservation(false); // Hide modal on error
        void AnalyticsTracker.trackEvent({
          eventType: "checkout_confirm_failed",
          eventCategory: "checkout",
          metadata: { phase: "confirm", status: response.status },
        });
        emitCheckoutError("payment", "confirm", "server_error");
        const contentType = response.headers.get("content-type") || "";
        let errorMessage = t("checkout.reservationFailed");

        if (contentType.includes("application/json")) {
          try {
            const errorData = await response.json();
            errorMessage = errorData?.error || errorMessage;
            if (errorData?.debug) {
              console.error("❌ [Checkout] /api/checkout/confirm debug:", errorData.debug);
            }
          } catch {
            // fall through to generic message
          }
        } else {
          // In dev, Next.js can return an HTML error page for 500s (or an access page).
          const text = await response.text();
          console.error(
            `❌ [Checkout] /api/checkout/confirm returned non-JSON error: status=${response.status} content-type=${contentType} bodyStart=${JSON.stringify(
              text.slice(0, 200),
            )}`,
          );
        }

        toast.error(errorMessage);
      }
    } catch (error) {
      setIsFinalizingReservation(false); // Hide modal on error
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_confirm_failed",
        eventCategory: "checkout",
        metadata: { phase: "confirm", status: 0, network: true },
      });
      emitCheckoutError("payment", "confirm", "server_error");
      console.error("Error placing reservation:", error);
      toast.error(t("checkout.reservationFailed"));
    }
    // Don't set false on success - keep showing during redirect
  };

  const friendlyStripeErrorMessage = useCallback(
    (result: Extract<StripeConfirmResult, { success: false }>): string => {
      const code = result.stripeError?.code;
      const type = result.stripeError?.type;
      const decline = result.stripeError?.decline_code;
      const status = result.intentStatus;

      if (code === "setup_intent_authentication_failure") {
        return t("checkout.cardAuthFailed");
      }

      if (code === "card_declined" || decline === "do_not_honor") {
        return t("checkout.cardDeclined");
      }

      if (status === "requires_payment_method") {
        return t("checkout.paymentFailedTryCard");
      }

      const base =
        typeof result.error === "string" && result.error.trim()
          ? result.error.trim()
          : t("checkout.paymentFailed");
      const meta = [type ? `type=${type}` : null, code ? `code=${code}` : null, decline ? `decline=${decline}` : null]
        .filter(Boolean)
        .join(" ");
      return meta ? `${base} (${meta})` : base;
    },
    [t],
  );

  const handlePlaceReservation = useCallback(async () => {
    // Dual-offer review isolation: never place reservation via legacy CTA.
    if (!legacySharedPalletPaymentAllowed) {
      setStripeError(t("checkout.dualOfferLegacyPayBlocked"));
      return;
    }
    // Layer 1: sync ref blocks double-click before React re-renders disabled state.
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setStripeError(null);

    const releaseSubmit = () => {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setIsFinalizingReservation(false);
      setIsStripeConfirming(false);
    };

    if (!ageConfirmed) {
      void AnalyticsTracker.trackEvent({
        eventType: "age_confirmation_failed",
        eventCategory: "checkout",
        metadata: {
          country_code: ageCountryCode,
          required_age: requiredAge,
          ...(dateOfBirth.trim()
            ? { date_of_birth: dateOfBirth.trim() }
            : {}),
        },
      });
      emitCheckoutError("age_terms", "date_of_birth", "age_under_minimum");
      toast.error(
        dateOfBirth.trim() && ageDobError
          ? ageDobError
          : t("checkout.ageUnderLimit", { age: String(requiredAge) }),
      );
      releaseSubmit();
      return;
    }
    if (!termsAccepted) {
      emitCheckoutError("age_terms", "terms", "terms_not_accepted");
      toast.error(t("checkout.termsAccept"));
      releaseSubmit();
      return;
    }

    // Validate required fields
    if (!profile?.email && !platformOpen) {
      toast.error(t("checkout.addProfileFirst"));
      releaseSubmit();
      return;
    }

    // Check 6-bottle validation (already validated in useEffect, this is just a safeguard)
    if (!isValidCart) {
      console.error(
        "❌ [Checkout] Cart validation failed - button should be disabled",
      );
      toast.error(t("checkout.sixBottleRequirement"));
      releaseSubmit();
      return;
    }

    if (!deliveryComplete) {
      releaseSubmit();
      return;
    }
    if (
      requiresSelectedPallet(fulfillmentChannel) &&
      !selectedPallet?.id
    ) {
      toast.error(t("checkout.selectPalletContinue"));
      releaseSubmit();
      return;
    }

    const submitConfirm = async (opts: {
      stripeIntentId?: string;
      paymentMode?: "setup_intent" | "payment_intent";
    }) => {
      setIsFinalizingReservation(true);
      const formData = new FormData();

      const effConfirm =
        userZoneRowToDeliveryLines(zoneAddressRow) ?? deliveryDraft;

      formData.append(
        "fullName",
        effConfirm?.fullName || profile?.full_name || "",
      );
      formData.append("email", effConfirm?.email || profile?.email || "");
      formData.append("phone", effConfirm?.phone || profile?.phone || "");

      if (effConfirm) {
        formData.append("street", effConfirm.street);
        formData.append("postcode", effConfirm.postal);
        formData.append("city", effConfirm.city);
        formData.append("countryCode", effConfirm.countryCode);
        if (effConfirm.regionCode) {
          formData.append("regionCode", effConfirm.regionCode);
        }
      }

      if (zoneInfo.selectedDeliveryZoneId) {
        formData.append(
          "selectedDeliveryZoneId",
          zoneInfo.selectedDeliveryZoneId,
        );
      }
      if (selectedPallet?.id) {
        formData.append("selectedPalletId", selectedPallet.id);
      }
      if (directBoxCheckoutEnabled) {
        formData.append("fulfillment_channel", fulfillmentChannel);
      }
      if (shareFriendIds && shareAllocation) {
        formData.append(
          "shareBottles",
          JSON.stringify({
            friendIds: shareFriendIds,
            allocations: shareAllocation,
          }),
        );
      }
      if (appliedDiscount) {
        formData.append("promo_code", appliedDiscount.code);
        formData.append("discount_code_id", appliedDiscount.discount_code_id);
      } else if (discountCodeInput.trim()) {
        formData.append("voucher_code", discountCodeInput.trim());
      }
      if (redeemPoints > 0) {
        formData.append("pact_points_redeem", String(redeemPoints));
      }

      if (opts.stripeIntentId && opts.paymentMode) {
        formData.append("stripe_intent_id", opts.stripeIntentId);
        formData.append("stripe_intent_type", opts.paymentMode);
      }

      formData.append("idempotency_key", idempotencyKey);

      {
        const { visitorId, firstTouch } = ensureVisitorIdentity();
        if (visitorId) formData.append("visitor_id", visitorId);
        const analyticsSessionId = getAnalyticsSessionId();
        if (analyticsSessionId) {
          formData.append("session_id", analyticsSessionId);
        }
        if (firstTouch) {
          formData.append("first_touch", JSON.stringify(firstTouch));
        }
        if (isInternalDevice()) {
          formData.append("internal", "true");
        }
      }

      const response = await fetch("/api/checkout/confirm", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = t("checkout.reservationFailed");
        try {
          const errorData = await response.json();
          if (typeof errorData?.error === "string") {
            errorMessage = errorData.error;
          }
        } catch {
          // fall through
        }
        void AnalyticsTracker.trackEvent({
          eventType: "checkout_confirm_failed",
          eventCategory: "checkout",
          metadata: { status: response.status },
        });
        emitCheckoutError("payment", "confirm", "server_error");
        throw new Error(errorMessage);
      }

      const d = await response.json().catch(() => null);
      const redirectUrl =
        d && typeof d === "object" && typeof d.redirectUrl === "string"
          ? d.redirectUrl
          : null;
      emitCheckoutStepCompleted("payment");
      checkoutCompletedRef.current = true;
      clearCheckoutSessionDrafts();
      clearCheckoutAnalyticsSession();
      // Do not releaseSubmit — navigate away; keep button disabled.
      const fallbackSuccess =
        shopping.locale === "en"
          ? "/en/checkout/success"
          : "/checkout/success";
      window.location.href = redirectUrl || fallbackSuccess;
    };

    if (!stripeConfirmFn || !paymentMode || !stripeIntentId) {
      emitCheckoutError("payment", "payment", "server_error");
      setStripeError(t("checkout.paymentNotReady"));
      toast.error(t("checkout.paymentNotReady"));
      releaseSubmit();
      return;
    }

    // Phase 1: Stripe confirmation/authentication
    setIsStripeConfirming(true);

    let confirmed: StripeConfirmResult;
    try {
      confirmed = await stripeConfirmFn();
    } catch (e) {
      console.error("[Checkout] stripeConfirmFn threw:", e);
      emitCheckoutError(
        "payment",
        "card",
        paymentMode === "setup_intent" ? "setup_intent_failed" : "server_error",
      );
      setStripeError(t("checkout.paymentFailedTryCard"));
      releaseSubmit();
      return;
    }

    if (!confirmed.success) {
      console.warn("[Checkout] Stripe confirmation failed:", {
        intentStatus: confirmed.intentStatus,
        stripeError: confirmed.stripeError,
      });
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_stripe_confirm_failed",
        eventCategory: "checkout",
        metadata: {
          phase: "stripe_confirm",
          intentStatus: confirmed.intentStatus,
          paymentMode,
          code: confirmed.stripeError?.code ?? null,
          type: confirmed.stripeError?.type ?? null,
          decline_code: confirmed.stripeError?.decline_code ?? null,
          // Helpful high-level signal for Nära köp (card_declined, do_not_honor, etc).
          success: false,
          link_enabled: sharedPalletLinkEnabled(),
        },
      });
      const stripeCode = confirmed.stripeError?.code ?? "";
      const decline = confirmed.stripeError?.decline_code ?? "";
      const errorCode =
        stripeCode === "authentication_required" ||
        stripeCode.includes("authentication")
          ? "three_d_secure_failed"
          : stripeCode === "card_declined" || decline
            ? "card_declined"
            : paymentMode === "setup_intent" ||
                stripeCode.includes("setup_intent")
              ? "setup_intent_failed"
              : "server_error";
      lastCheckoutBlockerRef.current = {
        reason: "payment_error",
        field: "card",
        code: errorCode,
      };
      emitCheckoutError("payment", "card", errorCode);
      setStripeError(friendlyStripeErrorMessage(confirmed));
      toast.error(friendlyStripeErrorMessage(confirmed));
      releaseSubmit();
      return;
    }

    const intentId = confirmed.intentId?.trim() || stripeIntentId;
    const intentType = confirmed.intentType || paymentMode;
    if (!intentId || !intentType) {
      setStripeError(t("checkout.paymentNotReady"));
      toast.error(t("checkout.paymentNotReady"));
      releaseSubmit();
      return;
    }

    // Phase 2: Backend finalization (only after Stripe success)
    setIsStripeConfirming(false);
    try {
      await submitConfirm({
        stripeIntentId: intentId,
        paymentMode: intentType,
      });
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : t("checkout.reservationFailed");
      setStripeError(msg);
      toast.error(msg);
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_confirm_failed",
        eventCategory: "checkout",
        metadata: {},
      });
      releaseSubmit();
    }
  }, [
    ageConfirmed,
    ageCountryCode,
    requiredAge,
    dateOfBirth,
    ageDobError,
    termsAccepted,
    profile,
    platformOpen,
    isValidCart,
    deliveryComplete,
    selectedPallet,
    stripeConfirmFn,
    paymentMode,
    stripeIntentId,
    idempotencyKey,
    zoneAddressRow,
    deliveryDraft,
    zoneInfo.selectedDeliveryZoneId,
    shareFriendIds,
    shareAllocation,
    discountCodeInput,
    appliedDiscount,
    redeemPoints,
    t,
    friendlyStripeErrorMessage,
    legacySharedPalletPaymentAllowed,
  ]);

  // Merchandise total from cart (matches per-line line.cost.totalAmount, incl. member + pallet early-bird)
  const bottleCost = cart
    ? parseFloat(cart.cost.totalAmount.amount)
    : 0;

  // Client preview of direct_box bottle subtotal — same helper as PI / confirm.
  const directBoxCartMoney = useMemo(
    () => sumDirectBoxCartMoney(cart?.lines ?? []),
    [cart?.lines],
  );
  const directBoxClientSubtotalSek = directBoxCartMoney.subtotalSek;

  // PACT points: use channel merchandise amounts (direct markup when Direkt).
  const pricingChannelForPoints = resolveCheckoutPricingChannel({
    fulfillmentChannel,
    hasPostalCode,
  });
  const { boostedLineTotal, nonBoostedLineTotal } = useMemo(() => {
    if (!cart?.lines?.length) {
      return { boostedLineTotal: 0, nonBoostedLineTotal: 0 };
    }
    if (pricingChannelForPoints === "direct_box") {
      return {
        boostedLineTotal: directBoxCartMoney.boostedLineTotalSek,
        nonBoostedLineTotal: directBoxCartMoney.nonBoostedLineTotalSek,
      };
    }
    let boosted = 0;
    let nonBoosted = 0;
    for (const line of cart.lines) {
      const amt = parseFloat(line.cost.totalAmount.amount) || 0;
      if (line.merchandise.product.producerBoostActive === true) {
        boosted += amt;
      } else {
        nonBoosted += amt;
      }
    }
    return { boostedLineTotal: boosted, nonBoostedLineTotal: nonBoosted };
  }, [cart?.lines, pricingChannelForPoints, directBoxCartMoney]);

  const maxRedemption = useMemo(
    () =>
      calculateBoostAwareMaxRedemption(
        boostedLineTotal,
        nonBoostedLineTotal,
        pactPointsBalance,
      ).maxPoints,
    [boostedLineTotal, nonBoostedLineTotal, pactPointsBalance],
  );

  const pactPointsSekOff = useMemo(
    () =>
      allocatePactRedemptionPoints(
        redeemPoints,
        boostedLineTotal,
        nonBoostedLineTotal,
      ).sekDiscount,
    [redeemPoints, boostedLineTotal, nonBoostedLineTotal],
  );

  const selectedPalletId = selectedPallet?.id ?? "";
  const promoDiscountSek = appliedDiscount?.discount_amount_sek ?? 0;

  // Authoritative breakdown for display (same mode-scoped math as payment-intent).
  // Wait for authReady/ensure-session — guests get 401 before that and must not
  // mark the UI as quote_error (that flooded shipping_quote_failed + blocked CTAs).
  useEffect(() => {
    if (!cart?.lines?.length) {
      setServerQuote(null);
      setQuoteStatus("idle");
      return;
    }
    if (!authReady) {
      setServerQuote(null);
      setQuoteStatus("idle");
      return;
    }
    // Channel switch / dep change → invalidate immediately (no stale pact totals).
    setServerQuote(null);
    setQuoteStatus("loading");
    quoteFailReasonRef.current = null;
    const controller = new AbortController();
    let alive = true;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);
    const timer = window.setTimeout(() => {
      void (async () => {
        const deliveryType =
          fulfillmentChannel === "direct_box" ? "direct_box" : "shared_pallet";
        try {
          const res = await fetch("/api/checkout/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              buildCheckoutQuoteRequestBody({
                fulfillmentChannel,
                selectedPalletId,
                countryCode: ageCountryCode,
                pactPointsRedeem: redeemPoints,
                promoDiscountSek,
              }),
            ),
            signal: controller.signal,
          });
          if (!alive) return;
          if (res.status === 401) {
            // Session still missing — never treat as quote_error UI failure.
            trackShippingQuoteFailed({
              deliveryType,
              reason: "auth_required",
            });
            setServerQuote(null);
            setQuoteStatus("idle");
            return;
          }
          if (!res.ok) {
            quoteFailReasonRef.current = "quote_error";
            setServerQuote(null);
            setQuoteStatus("error");
            return;
          }
          const data: unknown = await res.json().catch(() => null);
          if (!alive) return;
          if (
            data &&
            typeof data === "object" &&
            "quote" in data &&
            (data as { quote?: unknown }).quote &&
            typeof (data as { quote: unknown }).quote === "object"
          ) {
            const next = (data as { quote: CheckoutQuote }).quote;
            const gate = shouldBlockCheckoutOnQuote({
              fulfillmentChannel,
              quote: next,
              quoteStatus: "ready",
            });
            if (gate.block && gate.reason === "quote_channel_mismatch") {
              setServerQuote(null);
              setQuoteStatus("stale");
              return;
            }
            if (
              fulfillmentChannel === "direct_box" &&
              (gate.reason === "direct_box_pact_rate_forbidden" ||
                gate.reason === "direct_box_shipping_pending" ||
                gate.reason === "direct_box_shipping_unquoted")
            ) {
              quoteFailReasonRef.current = gate.reason;
              setServerQuote(null);
              setQuoteStatus("error");
              return;
            }
            setServerQuote(next);
            setQuoteStatus("ready");
          } else {
            quoteFailReasonRef.current = "quote_error";
            setServerQuote(null);
            setQuoteStatus("error");
          }
        } catch (e) {
          if (!alive) return;
          const isAbort =
            (e instanceof DOMException && e.name === "AbortError") ||
            (e instanceof Error && e.name === "AbortError");
          if (isAbort) {
            if (timedOut) {
              quoteFailReasonRef.current = "quote_timeout";
              setServerQuote(null);
              setQuoteStatus("error");
            }
            return;
          }
          quoteFailReasonRef.current = "quote_error";
          setServerQuote(null);
          setQuoteStatus("error");
        } finally {
          window.clearTimeout(timeoutId);
        }
      })();
    }, 150);
    return () => {
      alive = false;
      controller.abort();
      window.clearTimeout(timer);
      window.clearTimeout(timeoutId);
    };
  }, [
    cart?.id,
    cart?.cost?.totalAmount?.amount,
    cart?.lines?.length,
    selectedPalletId,
    redeemPoints,
    promoDiscountSek,
    ageCountryCode,
    fulfillmentChannel,
    // Guests: fetch only after ensure-session; refetch when authReady flips true.
    authReady,
  ]);

  // Bottle prices: pallpris until postal is known; direct +5% only when
  // Direktleverans is actually selected (Camille 22/11 21:18: 183→174).
  const pricingChannel = resolveCheckoutPricingChannel({
    fulfillmentChannel,
    hasPostalCode,
  });
  const showDirectLinePrices = shouldShowDirectBoxLinePrices({
    fulfillmentChannel,
    hasPostalCode,
  });

  // Never paint another channel's quote (Camille: Delsumma 2976 vs lines 6×521).
  const channelBoundQuote = selectChannelBoundQuote(
    serverQuote,
    pricingChannel,
  );
  const quoteReadyForChannel =
    quoteStatus === "ready" && channelBoundQuote != null;

  const channelClientSubtotalSek =
    pricingChannel === "direct_box"
      ? directBoxClientSubtotalSek
      : bottleCost;
  const displaySubtotal = resolveChannelDisplaySubtotalSek({
    channel: pricingChannel,
    boundQuote: channelBoundQuote,
    sharedClientSubtotalSek: bottleCost,
    directClientSubtotalSek: directBoxClientSubtotalSek,
  });
  const displayShippingSek = channelBoundQuote?.shipping_sek;
  const displayPactOff =
    channelBoundQuote?.pact_points_sek ?? pactPointsSekOff;
  /** True while we must not show a wrong/stale money figure for this channel. */
  const channelTotalsPending =
    quoteStatus === "loading" ||
    (quoteStatus === "ready" &&
      serverQuote != null &&
      !isQuoteBoundToChannel(serverQuote, pricingChannel));

  // Public rate preview as soon as postal/country + cart bottles are known.
  // Do NOT wait on /api/checkout/quote or full address (guests: ensure-session
  // only after deliveryComplete). Quote may overwrite amounts when ready.
  useEffect(() => {
    if (!hasPostalCode || !cart?.totalQuantity) {
      setShippingPreviewStatus("idle");
      return;
    }
    const country = String(ageCountryCode || "SE")
      .trim()
      .toUpperCase();
    if (country.length !== 2) {
      setShippingPreviewStatus("missing");
      return;
    }
    const bottles = Math.max(0, Math.floor(cart.totalQuantity));
    const subtotalSek = parseFloat(cart.cost?.totalAmount?.amount ?? "0") || 0;
    let cancelled = false;
    setShippingPreviewStatus("loading");
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12_000);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/checkout/shipping-preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              country_code: country,
              bottle_count: bottles,
              product_subtotal_sek: subtotalSek,
            }),
            signal: controller.signal,
          });
          if (cancelled) return;
          if (!res.ok) {
            setShippingPreviewStatus("missing");
            if (res.status === 400) {
              trackShippingPreviewFailed({
                deliveryType: "all",
                reason: "invalid_request",
              });
            } else {
              trackShippingPreviewFailed({
                deliveryType: "all",
                reason: "preview_error",
              });
            }
            return;
          }
          const data: unknown = await res.json().catch(() => null);
          const preview =
            data &&
            typeof data === "object" &&
            "preview" in data &&
            (data as { preview?: unknown }).preview &&
            typeof (data as { preview: unknown }).preview === "object"
              ? (
                  data as {
                    preview: {
                      shared_pallet?: { shipping_sek?: number; complete?: boolean } | null;
                      direct_box?: { shipping_sek?: number; complete?: boolean } | null;
                    };
                  }
                ).preview
              : null;
          if (!preview) {
            setShippingPreviewStatus("missing");
            trackShippingPreviewFailed({
              deliveryType: "all",
              reason: "preview_error",
            });
            return;
          }
          setShippingByChannel((prev) => {
            const next = { ...prev };
            const shared = preview.shared_pallet;
            const direct = preview.direct_box;
            if (
              shared?.complete !== false &&
              typeof shared?.shipping_sek === "number" &&
              Number.isFinite(shared.shipping_sek)
            ) {
              next.shared_pallet = shared.shipping_sek;
            }
            if (
              direct &&
              direct.complete !== false &&
              typeof direct.shipping_sek === "number" &&
              Number.isFinite(direct.shipping_sek)
            ) {
              next.direct_box = direct.shipping_sek;
            }
            return next;
          });
          const hasAny =
            (preview.shared_pallet &&
              typeof preview.shared_pallet.shipping_sek === "number") ||
            (preview.direct_box &&
              preview.direct_box.complete !== false &&
              typeof preview.direct_box.shipping_sek === "number");
          if (!hasAny) {
            setShippingPreviewStatus("missing");
            trackShippingPreviewFailed({
              deliveryType: "all",
              reason: "rate_missing",
            });
            return;
          }
          setShippingPreviewStatus("ready");
        } catch (err) {
          if (cancelled) return;
          setShippingPreviewStatus("missing");
          // Cleanup AbortError must not emit. Timeout AbortError → preview_timeout.
          if (
            err &&
            typeof err === "object" &&
            "name" in err &&
            (err as { name?: string }).name === "AbortError"
          ) {
            if (timedOut) {
              trackShippingPreviewFailed({
                deliveryType: "all",
                reason: "preview_timeout",
              });
            }
            return;
          }
          trackShippingPreviewFailed({
            deliveryType: "all",
            reason: "preview_error",
          });
        }
      })();
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    hasPostalCode,
    cart?.totalQuantity,
    cart?.cost?.totalAmount?.amount,
    ageCountryCode,
    shippingPreviewRetryNonce,
  ]);

  useEffect(() => {
    if (
      quoteReadyForChannel &&
      channelBoundQuote &&
      typeof channelBoundQuote.shipping_sek === "number" &&
      Number.isFinite(channelBoundQuote.shipping_sek) &&
      !channelBoundQuote.shipping_pending
    ) {
      setShippingByChannel((prev) => ({
        ...prev,
        [fulfillmentChannel]: channelBoundQuote.shipping_sek,
      }));
    }
  }, [
    quoteReadyForChannel,
    channelBoundQuote,
    fulfillmentChannel,
  ]);
  useEffect(() => {
    const dual = dualOfferSession?.dual;
    if (!dual) return;
    setShippingByChannel((prev) => {
      const next = { ...prev };
      const shared = dual.shared_pallet?.shipping_sek;
      const direct = dual.direct_box?.shipping_sek;
      if (typeof shared === "number" && Number.isFinite(shared)) {
        next.shared_pallet = shared;
      }
      if (typeof direct === "number" && Number.isFinite(direct)) {
        next.direct_box = direct;
      }
      return next;
    });
  }, [dualOfferSession]);

  const sharedShippingSek = shippingByChannel.shared_pallet;
  const directShippingSek = shippingByChannel.direct_box;
  // Radio subtitle: per-box rate (149), never cart total (298 for 12 bottles).
  const directPerBoxShippingSek = useMemo(() => {
    const bottles = cart?.totalQuantity ?? 0;
    const boxes = directBoxCountFromBottles(bottles);
    if (
      boxes > 0 &&
      typeof directShippingSek === "number" &&
      Number.isFinite(directShippingSek)
    ) {
      return Math.round(directShippingSek / boxes);
    }
    return DIRECT_BOX_DEFAULT_SHIPPING_PER_BOX_ORE / 100;
  }, [cart?.totalQuantity, directShippingSek]);
  const lowestShippingSek = useMemo(() => {
    const vals = [sharedShippingSek, directShippingSek].filter(
      (n): n is number => typeof n === "number" && Number.isFinite(n),
    );
    if (!vals.length) return null;
    return Math.min(...vals);
  }, [sharedShippingSek, directShippingSek]);
  // Dual radios already show each channel's price — hide the Hemleverans
  // trailing amount so 149 cannot be read as the fee for Delad pall too.
  const showHemleveransTrailingAmount =
    !(directBoxCheckoutEnabled && directBoxAvailability.offered);

  const channelDisplayShippingSek = useMemo(
    () =>
      resolveDisplayShippingSek({
        fulfillmentChannel,
        quoteShippingSek: channelBoundQuote?.shipping_sek,
        quoteReady:
          quoteReadyForChannel &&
          channelBoundQuote?.shipping_pending !== true,
        previewSharedSek: sharedShippingSek,
        previewDirectSek: directShippingSek,
      }),
    [
      fulfillmentChannel,
      channelBoundQuote,
      quoteReadyForChannel,
      sharedShippingSek,
      directShippingSek,
    ],
  );
  // Postal-first: never OR in quoteStatus/channelTotalsPending — guests only
  // get /api/checkout/quote after ensure-session (full address).
  const shippingDisplayPending = resolveShippingDisplayPending({
    hasPostalCode,
    shippingSek: channelDisplayShippingSek,
    shippingPreviewStatus,
  });
  const sharedShippingRadioPending = resolveShippingDisplayPending({
    hasPostalCode,
    shippingSek: sharedShippingSek ?? null,
    shippingPreviewStatus,
  });
  const directShippingRadioPending = resolveShippingDisplayPending({
    hasPostalCode,
    shippingSek: directShippingSek ?? null,
    shippingPreviewStatus,
  });
  const shippingPreviewRetryVisible = resolveShippingPreviewRetryVisible({
    hasPostalCode,
    shippingSek: lowestShippingSek ?? channelDisplayShippingSek,
    shippingPreviewStatus,
  });

  const conversionCouponHalfCapReduced = useMemo(() => {
    if (!appliedDiscount) return false;
    const items =
      cart?.lines?.map((line) => {
        const qty = Number(line.quantity) || 0;
        const lineTotal =
          parseFloat(String(line.cost.totalAmount.amount)) || 0;
        return {
          wine_id: String(line.merchandise.id),
          quantity: qty,
          unit_price: qty > 0 ? lineTotal / qty : 0,
        };
      }) ?? [];
    // Wine-only base (no shipping) — same as validate / calculatePromoDiscountAmountSek.
    const cart_value_sek =
      pricingChannel === "direct_box"
        ? directBoxClientSubtotalSek
        : parseFloat(cart?.cost?.totalAmount?.amount ?? "0") || 0;
    return isPromoDiscountReducedByConversionHalfCap({
      type: appliedDiscount.type,
      value: appliedDiscount.value,
      applies_to: "order",
      cart_value_sek,
      items,
      description: appliedDiscount.description,
    });
  }, [
    appliedDiscount,
    cart?.lines,
    cart?.cost?.totalAmount?.amount,
    pricingChannel,
    directBoxClientSubtotalSek,
  ]);
  // Shipping is a SEK rate. formatSek converts it into the active currency.
  // Prefer authoritative quote; else public preview once postal is known.
  // After load settles, always show amount/free or unavailable copy (never an
  // endless skeleton) — Kiruna out-of-zone left shippingSek null and hid the row.
  const chargedShippingLabel = formatCheckoutShippingLabel(
    resolveCheckoutShippingLabelState({
      hasShippingContext:
        hasPostalCode ||
        checkoutHasShippingQuoteContext({
          fulfillmentChannel,
          selectedPalletId,
        }),
      shippingPending: false,
      shippingSek: channelDisplayShippingSek,
    }),
    {
      pendingLabel: t("checkout.shippingConfirmedBeforeCharge"),
      freeLabel: t("checkout.shippingFree"),
      formatSek,
    },
  );
  const shippingSummaryDisplay = resolveCheckoutShippingSummaryDisplay({
    hasPostalCode,
    loading: shippingDisplayPending,
    shippingSek: channelDisplayShippingSek,
    channelUnavailable:
      fulfillmentChannel === "shared_pallet" &&
      !postalFulfillment.sharedPalletAvailable,
    sharedUnavailableReason: postalFulfillment.sharedUnavailableReason,
    noFulfillmentAvailable: postalFulfillment.noFulfillmentAvailable,
  });
  const shippingSummaryUnavailableLabel =
    shippingSummaryDisplay.kind === "unavailable"
      ? t(
          `checkout.${shippingSummaryUnavailableMessageKey(
            shippingSummaryDisplay.reason,
          )}`,
        )
      : null;
  const fillPostalCtaHintKey = checkoutCtaMissingPostalHintKey({
    hasPostalCode,
    cartMinimumBlocks: !isValidCart,
  });
  const fillPostalCtaHint = fillPostalCtaHintKey
    ? t(`checkout.${fillPostalCtaHintKey}`)
    : null;
  // Prefer channel-bound quote total; else same-channel client subtotal + shipping.
  // When Frakt is unavailable (e.g. Kiruna with no channel), never keep a stale
  // shared-pallet fee in Totalt — show subtotal with "exkl. frakt".
  const summaryTotal = useMemo(
    () =>
      resolveCheckoutSummaryTotalSek({
        shippingSummary: shippingSummaryDisplay,
        boundQuoteTotalSek:
          channelBoundQuote &&
          typeof channelBoundQuote.total_sek === "number" &&
          shippingSummaryDisplay.kind !== "unavailable"
            ? channelBoundQuote.total_sek
            : null,
        subtotalSek: displaySubtotal,
        shippingSek:
          shippingSummaryDisplay.kind === "unavailable"
            ? null
            : channelDisplayShippingSek,
        pactPointsSekOff,
        promoDiscountSek,
      }),
    [
      shippingSummaryDisplay,
      channelBoundQuote,
      displaySubtotal,
      channelDisplayShippingSek,
      pactPointsSekOff,
      promoDiscountSek,
    ],
  );
  /** Purchase CTA / summary: never invent a total without channel shipping. */
  const displayTotal = summaryTotal.amountSek;
  const collapsedOrderTotalSek = summaryTotal.amountSek;
  const totalExclShipping = summaryTotal.exclShipping;
  const showSubtotalSkeleton =
    channelTotalsPending && channelClientSubtotalSek <= 0;
  const showTotalSkeleton =
    summaryTotal.amountSek == null &&
    (shippingDisplayPending || channelTotalsPending);
  const commitAppliedDiscount = (data: {
    code: string;
    discount_code_id: string;
    discount_amount_sek: number;
    final_total_sek: number;
    type: "percent" | "sek";
    value: number;
    purpose: "normal" | "testkop";
    description: string | null;
  }) => {
    setAppliedDiscount(data);
    if (data.purpose === "testkop") {
      setInternalDevice(true);
    }
    setDiscountError(null);
    setPendingTestkopDiscount(null);
  };

  const lastAttemptedPromoCodeRef = useRef<string | null>(null);

  const applyDiscountCode = async (codeOverride?: string) => {
    const code = (codeOverride ?? discountCodeInput).trim();
    if (!code) return;
    lastAttemptedPromoCodeRef.current = code.toUpperCase();
    if (codeOverride) setDiscountCodeInput(code);
    setDiscountError(null);
    setDiscountApplying(true);
    try {
      const items =
        cart?.lines?.map((line) => {
          const qty = Number(line.quantity) || 0;
          if (pricingChannel === "direct_box") {
            const direct = directBoxCartMoney.lines.find(
              (l) =>
                l.merchandiseId === String(line.merchandise.id) &&
                l.quantity === Math.max(0, Math.floor(qty)),
            );
            return {
              wine_id: String(line.merchandise.id),
              quantity: qty,
              unit_price: direct?.unitSek ?? 0,
            };
          }
          const lineTotal =
            parseFloat(String(line.cost.totalAmount.amount)) || 0;
          return {
            wine_id: String(line.merchandise.id),
            quantity: qty,
            unit_price: qty > 0 ? lineTotal / qty : 0,
          };
        }) ?? [];
      // Percent / fixed promo base is wine only — never include shipping.
      const cart_value_sek =
        pricingChannel === "direct_box"
          ? directBoxClientSubtotalSek
          : parseFloat(cart?.cost?.totalAmount?.amount ?? "0") || 0;

      const checkoutEmail =
        (
          effectiveDelivery?.email ||
          deliveryDraft?.email ||
          profile?.email ||
          ""
        ).trim() || null;

      const res = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          cart_value_sek,
          items,
          checkout_email: checkoutEmail,
          locale: shopping.locale === "en" ? "en" : "sv",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppliedDiscount(null);
        setPendingTestkopDiscount(null);
        const errorCode =
          typeof data?.error_code === "string" ? data.error_code : null;
        const stepTitle = t("checkout.stepAddress");
        if (errorCode === "promo_email_mismatch") {
          setDiscountError(
            t("checkout.promoEmailMismatch", { step: stepTitle }),
          );
        } else if (errorCode === "promo_email_required") {
          setDiscountError(
            t("checkout.promoEmailRequired", { step: stepTitle }),
          );
        } else {
          setDiscountError(
            typeof data?.error === "string"
              ? data.error
              : "Kunde inte tillämpa koden.",
          );
        }
        return;
      }

      const next = {
        code: String(data.code ?? code).toUpperCase(),
        discount_code_id: String(data.discount_code_id),
        discount_amount_sek: Number(data.discount_amount_sek) || 0,
        final_total_sek: Number(data.final_total_sek) || 0,
        type: (data.type === "sek" ? "sek" : "percent") as "percent" | "sek",
        value: Number(data.value) || 0,
        purpose: (data.purpose === "testkop" ? "testkop" : "normal") as
          | "normal"
          | "testkop",
        description:
          typeof data.description === "string" ? data.description : null,
      };

      if (next.purpose === "testkop") {
        // Do not apply until the user confirms the permanent analytics exclusion.
        setPendingTestkopDiscount({ ...next, purpose: "testkop" });
        return;
      }

      commitAppliedDiscount(next);
    } catch {
      setDiscountError("Kunde inte tillämpa koden.");
      setAppliedDiscount(null);
      setPendingTestkopDiscount(null);
    } finally {
      setDiscountApplying(false);
    }
  };

  const clearAppliedDiscount = () => {
    setAppliedDiscount(null);
    setDiscountError(null);
    setDiscountCodeInput("");
    setPendingTestkopDiscount(null);
    lastAttemptedPromoCodeRef.current = null;
  };

  // Re-check email-locked promos when the buyer email is filled or corrected
  // (Inès: error row should clear and discount apply without pressing Tillämpa).
  // Note: failed applies clear appliedDiscount, so we keep lastAttemptedPromoCodeRef.
  const promoBuyerEmail =
    (
      effectiveDelivery?.email ||
      deliveryDraft?.email ||
      profile?.email ||
      ""
    ).trim() || null;
  const promoBuyerEmailPrevRef = useRef(promoBuyerEmail);
  useEffect(() => {
    const prev = promoBuyerEmailPrevRef.current;
    promoBuyerEmailPrevRef.current = promoBuyerEmail;
    if (prev === promoBuyerEmail) return;
    const code = (
      appliedDiscount?.code ||
      lastAttemptedPromoCodeRef.current ||
      ""
    ).trim();
    if (!code) return;
    const timer = window.setTimeout(() => {
      void applyDiscountCode(code);
    }, 450);
    return () => window.clearTimeout(timer);
    // Intentionally omit applyDiscountCode — closes over cart totals.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoBuyerEmail]);

  const handleStripeIntentCreated = useCallback(
    (data: {
      paymentMode: "setup_intent" | "payment_intent";
      intentId: string;
      bottlesFilled: number;
    }) => {
      setPaymentMode(data.paymentMode);
      setStripeIntentId(data.intentId);
    },
    [],
  );

  const handleStripeConfirmReady = useCallback(
    (fn: (() => Promise<StripeConfirmResult>) | null) => {
      setStripeConfirmFn(() => fn);
    },
    [],
  );

  // After login / auth flip, drop any stale Stripe confirm closure from a prior mount.
  useEffect(() => {
    if (!authReady) {
      setStripeConfirmFn(null);
      setPaymentMode(null);
      setStripeIntentId(null);
    }
  }, [authReady]);

  // Fulfillment switch (Delad pall ↔ Direktleverans): drop the previous
  // intent/mode immediately so footer/CTA cannot keep the wrong charge timing
  // while Stripe reloads the matching SetupIntent / PaymentIntent.
  useEffect(() => {
    setStripeConfirmFn(null);
    setPaymentMode(null);
    setStripeIntentId(null);
    setPaymentElementComplete(false);
    setStripeError(null);
  }, [fulfillmentChannel]);

  useEffect(() => {
    if (!Number.isFinite(maxRedemption)) return;
    if (redeemPoints > maxRedemption) {
      setRedeemPoints(maxRedemption);
    }
  }, [maxRedemption, redeemPoints]);

  const currencyCode =
    shopping.currencyCode || cart?.cost?.totalAmount?.currencyCode || "SEK";

  const expectedPaymentMode = useMemo(
    () =>
      expectedCheckoutPaymentMode({
        fulfillmentChannel,
      }),
    [fulfillmentChannel],
  );

  const paymentModeReadyForChannel = checkoutPaymentModeMatchesChannel({
    paymentMode,
    fulfillmentChannel,
  });

  /** Single gate for loading copy + disabled CTA while Stripe reloads. */
  const paymentUiReady =
    paymentModeReadyForChannel &&
    Boolean(stripeConfirmFn) &&
    Boolean(stripeIntentId);

  // Copy follows the selected channel immediately; the live Stripe mode only
  // gates whether the place CTA is enabled.
  const chargeTimingCopyKey = useMemo(
    () =>
      checkoutChargeTimingMessageKey({
        paymentMode: expectedPaymentMode,
        isUsConditional,
      }),
    [expectedPaymentMode, isUsConditional],
  );

  const placeOrderCta = useMemo(
    () =>
      checkoutPlaceOrderCtaMessageKey({
        paymentMode: expectedPaymentMode,
        isUsConditional,
        isSubmitting,
      }),
    [expectedPaymentMode, isUsConditional, isSubmitting],
  );

  const orderLines: CartItem[] = cart?.lines ?? [];

  const renderCartLineRow = (line: CartItem) => {
    const totalForLine = parseFloat(line.cost.totalAmount.amount);
    const product = line.merchandise.product;
    const imgUrl = resolveWineImageSrc(product.featuredImage?.url);
    const lineTitle = product.title || line.merchandise.title;
    const producerLabel = producerDisplayName({
      name: product.producerName,
      display_name: product.producerDisplayName,
    });
    const showLineDiscount =
      product.hasDiscount === true &&
      typeof product.originalUnitPriceSek === "number";
    const originalLineTotalSek = showLineDiscount
      ? product.originalUnitPriceSek! * line.quantity
      : null;
    // Shared pallet: prefer stamped whole-kronor unit (Camille — avoid ÷qty drift).
    // Direkt: same marked-up money as PI / confirm via sumDirectBoxCartMoney.
    const stampedUnit = parseFloat(
      product.priceRange?.minVariantPrice?.amount ?? "",
    );
    const sharedCatalogUnit =
      Number.isFinite(stampedUnit) && stampedUnit > 0
        ? stampedUnit
        : catalogUnitSekFromCartLine(line).catalogUnitSek;
    const directLine = showDirectLinePrices
      ? directBoxCartMoney.lines.find(
          (l) =>
            l.merchandiseId === String(line.merchandise.id) &&
            l.quantity === Math.max(0, Math.floor(Number(line.quantity) || 0)),
        )
      : null;
    const unitAmount = directLine ? directLine.unitSek : sharedCatalogUnit;
    const lineAmount = directLine ? directLine.lineTotalSek : totalForLine;
    const unitPriceLabel = formatChargedAmount(
      unitAmount,
      line.cost.totalAmount.currencyCode,
    );
    const lineTotalLabel = formatChargedAmount(
      lineAmount,
      line.cost.totalAmount.currencyCode,
    );
    return (
      <div
        key={line.id}
        className="flex items-start gap-3 py-3"
      >
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
          {/* Prefer static default-wine.png over /api/images proxy (400 when path missing). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgUrl}
            alt={product.featuredImage?.altText || lineTitle}
            className="h-full w-full object-cover"
            onError={(e) => {
              const el = e.currentTarget;
              if (el.dataset.fallback === "1") return;
              el.dataset.fallback = "1";
              el.src = DEFAULT_WINE_IMAGE_PATH;
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{lineTitle}</p>
          {producerLabel ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{producerLabel}</p>
          ) : null}
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("checkout.qtyTimesUnit", {
              count: String(line.quantity),
              unitPrice: unitPriceLabel,
            })}
          </p>
          {line.discountLabel ? (
            <span className="mt-1 inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
              {localizeCartDiscountLabel(
                line.discountLabel,
                shopping.locale,
              ) ?? line.discountLabel}
            </span>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          {showLineDiscount && originalLineTotalSek !== null ? (
            <p className="text-xs text-muted-foreground line-through tabular-nums">
              {formatSek(originalLineTotalSek)}
            </p>
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            {t("checkout.lineTotalLabel")}
          </p>
          <p className="text-sm font-medium tabular-nums text-foreground">
            {lineTotalLabel}
          </p>
        </div>
      </div>
    );
  };

  const handleDualOfferPurchaseChange = useCallback(
    (model: DualOfferPurchaseActionsModel | null) => {
      setDualOfferPurchase((prev) => {
        if (prev === model) return prev;
        if (!prev && !model) return prev;
        if (
          prev &&
          model &&
          prev.finalCtaLabel === model.finalCtaLabel &&
          prev.legalLine === model.legalLine &&
          prev.disabled === model.disabled &&
          prev.confirmNote === model.confirmNote &&
          prev.locale === model.locale
        ) {
          // Keep latest onConfirm closure without forcing a re-render.
          prev.onConfirm = model.onConfirm;
          return prev;
        }
        return model;
      });
    },
    [],
  );

  const dualOfferSelectedQuote = dualOfferSession?.dual.selected_offer
    ? dualOfferSession.dual.selected_offer === "direct_box"
      ? dualOfferSession.dual.direct_box
      : dualOfferSession.dual.shared_pallet
    : dualOfferSession?.dual.shared_pallet ?? null;

  const checkBudbeeAvailability = useCallback(
    async (postalCode: string, countryCode: string = "SE") => {
      if (!/^\d{5}$/.test(postalCode)) return;
      try {
        const res = await fetch(
          `/api/checkout/validate-delivery` +
            `?postalCode=${encodeURIComponent(postalCode)}` +
            `&countryCode=${encodeURIComponent(countryCode)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as { available?: unknown };
        setBudbeeAvailable(data.available === true);
      } catch {
        // Vid nätverksfel: visa inget — blockera inte checkout
        setBudbeeAvailable(null);
      }
    },
    [],
  );

  const emitCheckoutPostalStarted = (raw: string) => {
    const draft = postalDraftAnalytics(raw);
    if (!draft) return;
    emitOnce(postalStartedEmitKey(), () => {
      void AnalyticsTracker.trackEvent({
        eventType: "checkout_postal_started",
        eventCategory: "checkout",
        metadata: draft,
      });
    });
  };

  const resetFulfillmentForPostalChange = (nextPostal: string) => {
    const previousPostal =
      fulfillmentChannelPostalRef.current ||
      readStoredFulfillmentPostal() ||
      "";
    if (
      !shouldResetFulfillmentOnPostalChange({
        previousPostal,
        nextPostal,
        minDigits: isUsConditional ? 3 : 5,
      })
    ) {
      fulfillmentChannelPostalRef.current = nextPostal;
      return false;
    }
    // Different valid postal → drop sticky Direkt + user_set; prices follow
    // product default (Delad pall when open pall exists) until user picks again.
    clearStoredFulfillmentChannel();
    fulfillmentUserSetRef.current = false;
    fulfillmentRestoredRef.current = false;
    fulfillmentChannelPostalRef.current = nextPostal;
    setServerQuote(null);
    setQuoteStatus("loading");
    setFulfillmentChannel(
      palletCloseSwitchDirect && directBoxCheckoutEnabled
        ? "direct_box"
        : defaultFulfillmentChannel(),
    );
    return true;
  };

  const handlePostalDraftCommit = (raw?: string) => {
    const v = (raw ?? postalCodeDraft).trim().replace(/\s+/g, "");
    const ok = isUsConditional ? v.length >= 3 : /^\d{5}$/.test(v);
    if (!ok) {
      if (v.length > 0) {
        emitCheckoutError("postal", "postal", "postal_invalid");
      }
      return;
    }
    resetFulfillmentForPostalChange(v);
    setPostalCodeDraft(v);
    setZoneLoading(true);
    setZoneTimedOut(false);
    setZoneFetchCompleted(false);

    const countryCode =
      deliveryDraft?.countryCode ||
      activeShop?.countryCode ||
      checkoutMarketCountry ||
      "SE";
    // Do not invent Stockholm from active shopping geo — that contaminated
    // Kiruna 98131 drafts and the "Handlar i" row after reload.
    const city = deliveryDraft?.city?.trim() || "";

    const lines: ZoneDeliveryLines = {
      street: deliveryDraft?.street ?? "",
      city,
      postal: v,
      countryCode,
      regionCode:
        deliveryDraft?.regionCode ?? activeShop?.regionCode ?? null,
      fullName:
        deliveryDraft?.fullName || profile?.full_name?.trim() || null,
      phone: deliveryDraft?.phone || profile?.phone?.trim() || null,
      email: deliveryDraft?.email || profile?.email?.trim() || null,
    };
    setDeliveryDraft(lines);
    storePostalDraft({
      postal: v,
      city,
      street: lines.street,
      countryCode,
      regionCode: lines.regionCode,
      fullName: lines.fullName ?? undefined,
      email: lines.email ?? undefined,
      phone: lines.phone ?? undefined,
    });
    void checkBudbeeAvailability(v, countryCode);
    // Match zones immediately so shipping + pallet show before address step.
    void updateZoneInfo(lines);
  };

  const showPalletPicker = useMemo(
    () => (zoneInfo.pallets?.length ?? 0) > 1,
    [zoneInfo.pallets],
  );

  // Producer-box line only when every wine is wines.source_type = producer.
  const producerDirectBoxOnly = useMemo(() => {
    const lines = cart?.lines ?? [];
    return (
      lines.length > 0 &&
      lines.every((line) =>
        isProducerSourcedWine(line.merchandise.product.sourceType),
      )
    );
  }, [cart?.lines]);

  // Hemleverans hint: signature/age only. Channel ETA lives on the channel
  // radios / Leverans summary — never pin direct-box days on Hemleverans.
  const homeDeliveryHintEstimate = useMemo(() => {
    const st = String(selectedPallet?.status ?? "").toLowerCase();
    if (st === "shipping_ordered") {
      return t("checkout.deliveryEstimateShippingOrdered");
    }
    return "";
  }, [selectedPallet?.status, t]);

  // Locale-aware ETA only — never prefer a hardcoded SV window string in EN.
  const directBoxEtaLabel = t("checkout.dualOfferDirectDeliveryFact");

  const directBoxMarkupPercent = getDirectBoxPriceMarkupPercent();

  const handleSelectPallet = useCallback(
    (palletId: string) => {
      const p = zoneInfo.pallets?.find((x) => x.id === palletId);
      if (p) {
        setSelectedPallet(p);
      }
    },
    [zoneInfo.pallets],
  );

  // TODO: When more delivery zones are supported, switch carrier
  // text based on zone (Bring for Stockholm, others for other zones).

  // IMPORTANT: keep these conditional returns AFTER all hooks above to preserve hook order
  // Skeleton only while cart is unknown; timeouts always settle flags (no forever hang).
  if (
    shouldShowCheckoutCartSkeleton({
      loading,
      cartFetchDone,
      postAuthCartReady,
      cart,
    })
  ) {
    // Mirror loaded checkout shell: max-w-[1280px] + two columns at ≥1280.
    // Heights approximate sections 1–4 + sticky order sidebar.
    return (
      <main
        className="min-h-screen bg-background"
        data-testid="checkout-cart-loading"
        aria-busy="true"
        aria-label={t("checkout.loadingCart")}
      >
        <div className="mx-auto max-w-[1280px] space-y-8 p-6 pt-top-spacing animate-pulse">
          <div className="space-y-2">
            <div className="h-8 w-40 rounded bg-muted/60" />
            <div className="h-4 w-64 max-w-full rounded bg-muted/40" />
          </div>
          <div className="flex flex-col gap-8 min-[1280px]:grid min-[1280px]:grid-cols-[1fr_400px] min-[1280px]:items-start">
            <aside className="order-1 w-full min-w-0 space-y-3 min-[1280px]:sticky min-[1280px]:top-8 min-[1280px]:order-2 min-[1280px]:self-start">
              <div className="h-5 w-36 rounded bg-muted/60" />
              <div className="space-y-3 rounded-xl border border-border bg-background p-4">
                <div className="h-14 w-full rounded bg-muted/40" />
                <div className="h-14 w-full rounded bg-muted/40" />
                <div className="h-4 w-2/3 rounded bg-muted/40" />
                <div className="h-4 w-1/2 rounded bg-muted/40" />
                <div className="mt-2 h-16 w-full rounded bg-muted/40" />
                <div className="h-10 w-full rounded bg-muted/50" />
              </div>
            </aside>
            <div className="order-2 min-w-0 space-y-0 lg:order-1">
              {/* 1. Postnummer + delivery block */}
              <section className="space-y-3 border-b border-border py-6 first:pt-0">
                <div className="h-5 w-40 rounded bg-muted/60" />
                <div className="h-3 w-52 max-w-full rounded bg-muted/40" />
                <div className="h-10 w-full max-w-xs rounded bg-muted/40" />
                <div className="h-20 w-full rounded-lg bg-muted/40" />
              </section>
              {/* 2. Leveransadress */}
              <section className="space-y-3 border-b border-border py-6">
                <div className="h-5 w-44 rounded bg-muted/60" />
                <div className="h-10 w-full rounded bg-muted/40" />
                <div className="h-10 w-full rounded bg-muted/40" />
                <div className="h-10 w-2/3 max-w-sm rounded bg-muted/40" />
              </section>
              {/* 3. Ålder */}
              <section className="space-y-3 border-b border-border py-6">
                <div className="h-5 w-28 rounded bg-muted/60" />
                <div className="h-24 w-full rounded-md bg-muted/40" />
              </section>
              {/* 4. Betalkort */}
              <section className="space-y-3 border-b border-border py-6">
                <div className="h-5 w-32 rounded bg-muted/60" />
                <div className="h-36 w-full rounded-md bg-muted/40" />
              </section>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (cart.totalQuantity === 0) {
    return (
      <main className="min-h-screen bg-background">
        {/* Fixed header is h-[var(--top-spacing)]+border; add p-6 (1.5rem) below it. */}
        <div className="mx-auto max-w-[1280px] space-y-8 px-6 pb-6 pt-[calc(var(--top-spacing)+1.5rem)]">
          <div>
            <h1 className="mb-4 text-2xl font-semibold">{t("checkout.title")}</h1>
            {cartLoadError ? (
              <div
                className="space-y-3"
                data-testid="checkout-cart-load-error"
              >
                <p className="text-gray-600">{t("checkout.cartLoadFailed")}</p>
                <Button
                  type="button"
                  data-testid="checkout-cart-load-retry"
                  className="border-transparent bg-black text-white shadow-none ring-0 hover:border-transparent hover:bg-black/90 hover:shadow-none"
                  onClick={() => {
                    setLoading(true);
                    setCartFetchDone(false);
                    setCartLoadError(null);
                    void fetchCart().finally(() => setPostAuthCartReady(true));
                  }}
                >
                  {t("checkout.tryAgain")}
                </Button>
              </div>
            ) : (
              <>
                <p className="text-gray-600">{t("checkout.emptyCart")}</p>
                <Button
                  asChild
                  className="mt-4 border-transparent bg-black text-white shadow-none ring-0 hover:border-transparent hover:bg-black/90 hover:shadow-none focus-visible:border-transparent focus-visible:bg-black/90 focus-visible:ring-white/40"
                >
                  <a href="/">{t("checkout.continueShopping")}</a>
                </Button>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <CartMergeModal
        open={cartMergeOpen}
        loading={cartMergeLoading}
        onChoose={(s) => {
          void handleCartMerge(s);
        }}
      />
      <Dialog
        open={pendingTestkopDiscount != null}
        onOpenChange={(open) => {
          if (!open) setPendingTestkopDiscount(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Detta är en testköpskod</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  Kontot{" "}
                  <span className="font-medium text-foreground">
                    {profile?.email?.trim() || "okänt"}
                  </span>{" "}
                  kommer att exkluderas permanent från all analysdata. Alla
                  framtida besök och köp från det här kontot räknas inte i
                  statistiken.
                </p>
                <p>Använd endast dedikerade testkonton.</p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingTestkopDiscount(null)}
            >
              Avbryt
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (pendingTestkopDiscount) {
                  commitAppliedDiscount(pendingTestkopDiscount);
                }
              }}
            >
              Jag förstår, använd koden
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ReservationLoadingModal
        open={isStripeConfirming || isFinalizingReservation}
        title={
          isStripeConfirming
            ? t("checkout.authenticatingCard")
            : isFinalizingReservation
              ? t("checkout.confirmingReservation")
              : undefined
        }
        description={
          isStripeConfirming
            ? t("checkout.bankPrompt")
            : isFinalizingReservation
              ? t("checkout.processingOrder")
              : undefined
        }
      />
      <ShareBottlesDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        userId={profile?.id || null}
        currencyCode={currencyCode}
        discountRate={0}
        cartLines={(cart?.lines || []).map((l) => ({
          id: l.id,
          title: l.merchandise.title,
          quantity: l.quantity,
          unitPrice: parseFloat(
            l.merchandise.product.priceRange.minVariantPrice.amount,
          ),
        }))}
        onConfirm={({ selectedFriends, allocations }) => {
          setShareFriendIds(selectedFriends.map((f) => f.id));
          setShareAllocation(allocations);
        }}
      />

    <main className="min-h-screen bg-background">
      {/*
        Dual-offer checkout only: opaque underlay beneath the intentionally
        transparent fixed site header so scrolled panel text cannot show through
        MENY/PACT. Does not alter global header styles or OFF-checkout.
      */}
      <div className="mx-auto max-w-[1280px] space-y-8 px-6 pb-6 pt-[calc(var(--top-spacing)+1.5rem)]">
        <div>
          <h1 className="mb-2 text-2xl font-medium text-foreground">
            {t("checkout.title")}
          </h1>
          <p className="text-muted-foreground">{t("checkout.subtitle")}</p>
        </div>

        <div className="flex flex-col gap-8 min-[1280px]:grid min-[1280px]:grid-cols-[1fr_400px] min-[1280px]:items-start">
          <aside className="order-1 w-full min-w-0 min-[1280px]:sticky min-[1280px]:top-[calc(var(--top-spacing)+1rem)] min-[1280px]:order-2 min-[1280px]:self-start">
            <div className="space-y-3">
              {/* <1280: one expandable row; ≥1280: always expanded */}
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-foreground min-[1280px]:hidden"
                aria-expanded={orderSummaryExpanded}
                data-testid="checkout-order-summary-toggle"
                onClick={() => setOrderSummaryExpanded((v) => !v)}
              >
                <span>
                  {collapsedOrderTotalSek != null ? (
                    t(
                      cart.totalQuantity === 1
                        ? "checkout.orderSummaryCollapsedOne"
                        : "checkout.orderSummaryCollapsed",
                      {
                        count: String(cart.totalQuantity),
                        total: formatChargedAmount(collapsedOrderTotalSek),
                      },
                    )
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      {t("checkout.yourOrder")} ({cart.totalQuantity}{" "}
                      {cart.totalQuantity === 1
                        ? t("checkout.bottle")
                        : t("checkout.bottles")}
                      )
                      <span
                        className="inline-block h-4 w-14 animate-pulse rounded bg-muted"
                        aria-hidden
                      />
                      ▾
                    </span>
                  )}
                </span>
              </button>
              <p className="mb-3 hidden text-sm font-medium text-foreground min-[1280px]:block">
                {t("checkout.yourOrder")} ({cart.totalQuantity}{" "}
                {cart.totalQuantity === 1
                  ? t("checkout.bottle")
                  : t("checkout.bottles")})
              </p>
              <div
                className={cn(
                  !orderSummaryExpanded && "hidden min-[1280px]:block",
                )}
                data-testid="checkout-order-summary-body"
              >
              <div className="divide-y divide-border">
                {orderLines.map(renderCartLineRow)}
              </div>
              {showDirectLinePrices && orderLines.length > 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("checkout.directBoxLineMarkupNote", {
                    percent: String(directBoxMarkupPercent),
                  })}
                </p>
              ) : null}
              <div className="space-y-2 border-t border-border pt-4 mt-4 text-sm">
                {dualOfferReviewActive &&
                dualOfferSelectedQuote &&
                !dualOfferSelectedQuote.unavailable_reason ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {t("checkout.dualOfferBottleAvg")}
                    </span>
                    <span className="tabular-nums text-foreground">
                      {formatOfferSek(
                        dualOfferSelectedQuote.bottle_unit_price_sek,
                        shopping.locale === "en" ? "en" : "sv",
                      )}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {t("checkout.subtotal")}
                  </span>
                  <span className="tabular-nums text-foreground">
                    {showSubtotalSkeleton ? (
                      <span
                        className="inline-block h-4 w-14 animate-pulse rounded bg-muted"
                        aria-hidden
                      />
                    ) : (
                      formatChargedAmount(displaySubtotal)
                    )}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between gap-3"
                  data-testid="checkout-shipping-summary-row"
                >
                  <span className="text-muted-foreground">
                    {t("checkout.shipping")}
                  </span>
                  <span className="max-w-[65%] text-right tabular-nums text-foreground">
                    {shippingSummaryDisplay.kind === "amount" ||
                    shippingSummaryDisplay.kind === "free" ? (
                      chargedShippingLabel ??
                      (shippingSummaryDisplay.kind === "free"
                        ? t("checkout.shippingFree")
                        : formatChargedAmount(
                            shippingSummaryDisplay.shippingSek,
                          ))
                    ) : shippingSummaryDisplay.kind === "loading" ? (
                      <span
                        className="inline-block h-4 w-12 animate-pulse rounded bg-muted"
                        aria-hidden
                        data-testid="checkout-shipping-summary-skeleton"
                      />
                    ) : shippingSummaryDisplay.kind === "unavailable" ? (
                        <span
                        className="text-sm font-normal leading-snug text-muted-foreground"
                        data-testid="checkout-shipping-summary-unavailable"
                      >
                        {shippingSummaryUnavailableLabel}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        {t("checkout.shippingAfterAddress")}
                      </span>
                    )}
                  </span>
                </div>
                {appliedDiscount ? (
                  <div className="space-y-1">
                    <div
                      className="flex items-center justify-between"
                      data-testid="checkout-discount-summary-row"
                    >
                      <span className="inline-flex min-w-0 items-center text-muted-foreground">
                        <span className="truncate">
                          {t("checkout.discountSummaryLabel", {
                            code: appliedDiscount.code,
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={clearAppliedDiscount}
                          className="relative ml-1.5 inline-flex shrink-0 items-center justify-center leading-none text-muted-foreground hover:text-foreground before:absolute before:left-1/2 before:top-1/2 before:h-6 before:w-6 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"
                          aria-label={t("checkout.removeDiscount")}
                        >
                          ×
                        </button>
                      </span>
                      <span className="tabular-nums text-foreground">
                        −{formatChargedAmount(appliedDiscount.discount_amount_sek)}
                      </span>
                    </div>
                    {conversionCouponHalfCapReduced ? (
                      <p
                        className="text-[11px] text-muted-foreground"
                        data-testid="checkout-coupon-half-cap-notice"
                      >
                        {t("checkout.couponHalfOrderCapNotice")}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {pactPointsBalance > 0 ? (
                  <div className="space-y-2 border-b border-border/60 pb-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">
                        {t("checkout.usePactPoints")}
                      </span>
                      <span className="text-muted-foreground">
                        {t("checkout.pointsAvailable", {
                          balance: String(pactPointsBalance),
                        })}
                      </span>
                    </div>
                    <Slider
                      value={[redeemPoints]}
                      onValueChange={([v]) =>
                        setRedeemPoints(typeof v === "number" ? v : 0)
                      }
                      max={maxRedemption}
                      step={10}
                      className="my-1"
                    />
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => setRedeemPoints(0)}
                        className="underline decoration-border underline-offset-2 transition-colors hover:text-foreground"
                      >
                        {t("checkout.useNone")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRedeemPoints(maxRedemption)}
                        className="underline decoration-border underline-offset-2 transition-colors hover:text-foreground"
                      >
                        {t("checkout.useAll")}
                      </button>
                    </div>
                  </div>
                ) : null}
                {redeemPoints > 0 ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {t("checkout.pactPointsDiscount")}
                    </span>
                    <span className="font-medium tabular-nums text-foreground">
                      −{formatChargedAmount(displayPactOff)}
                    </span>
                  </div>
                ) : null}
                {!appliedDiscount ? (
                  <div className="space-y-2 pt-1">
                    {accountCoupons.length > 0 ? (
                      <div
                        className="space-y-2"
                        data-testid="checkout-account-coupons"
                      >
                        {accountCoupons.map((c) => {
                          const amountLabel =
                            c.type === "percent"
                              ? `${Math.round(c.value)} %`
                              : shopping.locale === "en"
                                ? `${Math.round(c.value_sek ?? c.value)} SEK`
                                : `${Math.round(c.value_sek ?? c.value)} kr`;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              disabled={discountApplying}
                              onClick={() => void applyDiscountCode(c.code)}
                              className="w-full text-left text-sm text-[#0A0A0A] transition hover:opacity-80 disabled:opacity-60"
                              data-testid="checkout-account-coupon"
                            >
                              <span className="font-medium">
                                {t("checkout.yourCouponOffer", {
                                  amount: amountLabel,
                                })}
                              </span>
                              <span className="text-muted-foreground">
                                {" · "}
                              </span>
                              <span className="underline underline-offset-2">
                                {t("checkout.applyYourCoupon")}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    {discountCodeOpen ? (
                      <div className="flex gap-2">
                        <Input
                          placeholder={t("checkout.discountCode")}
                          value={discountCodeInput}
                          onChange={(e) => {
                            setDiscountCodeInput(e.target.value);
                            setDiscountError(null);
                          }}
                          className="h-9 rounded-md border border-zinc-200 bg-white pl-3 text-sm text-zinc-900 shadow-sm placeholder:text-zinc-500 focus-visible:ring-zinc-300"
                          autoFocus
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={cn(
                            "shrink-0",
                            discountCodeInput.trim() &&
                              !discountApplying &&
                              "border-foreground/40 text-foreground",
                          )}
                          disabled={
                            discountApplying || !discountCodeInput.trim()
                          }
                          onClick={() => void applyDiscountCode()}
                        >
                          {t("checkout.applyDiscount")}
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDiscountCodeOpen(true)}
                        className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        data-testid="checkout-have-discount-code"
                      >
                        {t("checkout.haveDiscountCode")}
                      </button>
                    )}
                    {discountError ? (
                      <p className="text-xs text-red-600">{discountError}</p>
                    ) : null}
                  </div>
                ) : null}

                <div
                  className="flex items-center justify-between pt-2 text-base font-medium text-foreground"
                  data-testid="checkout-summary-total"
                  data-excl-shipping={totalExclShipping ? "true" : "false"}
                >
                  <span>
                    {t("checkout.total")}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      {totalExclShipping
                        ? t("checkout.totalExclShipping")
                        : t("checkout.dualOfferInclVat")}
                    </span>
                  </span>
                  <span className="tabular-nums text-foreground">
                    {showTotalSkeleton || displayTotal == null ? (
                      <span
                        className="inline-block h-5 w-16 animate-pulse rounded bg-muted"
                        aria-hidden
                      />
                    ) : (
                      formatChargedAmount(displayTotal)
                    )}
                  </span>
                </div>
              </div>
              </div>

              {/* Desktop: non-binding continue only (before card step). */}
              {dualOfferReviewActive &&
              !dualOfferCardStepUnlocked &&
              dualOfferPurchase ? (
                <div
                  className="mt-6 hidden min-[1280px]:block"
                  data-testid="dual-offer-continue-sticky"
                >
                  <DualOfferPurchaseActions
                    model={{
                      ...dualOfferPurchase,
                      confirmNote:
                        dualOfferPurchase.confirmNote ?? fillPostalCtaHint,
                    }}
                  />
                </div>
              ) : fillPostalCtaHint ? (
                <div
                  className="mt-6 hidden min-[1280px]:block"
                  data-testid="checkout-fill-postal-cta"
                >
                  {/* Hint only — no gray Betala nu before step 4 (Inès). */}
                  <p
                    className="text-sm text-muted-foreground"
                    data-testid="checkout-fill-postal-hint"
                  >
                    {fillPostalCtaHint}
                  </p>
                </div>
              ) : null}
            </div>
          </aside>

          <div className="order-2 min-w-0 divide-y divide-border min-[1280px]:order-1">
            {/* 1. Postnummer → leveransalternativ */}
            <section className="py-6 first:pt-0">
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-foreground">
                    {t("checkout.deliveryDetails")}
                  </h2>
                  {(() => {
                    const shoppingLabel = resolveCheckoutShoppingLocationLabel({
                      deliveryCity: effectiveDelivery?.city,
                      deliveryCountryCode: effectiveDelivery?.countryCode,
                      postal:
                        effectiveDelivery?.postal?.trim() ||
                        postalCodeDraft.trim() ||
                        null,
                      activeDisplayName: activeShop?.displayName,
                      activeCountryCode: activeShop?.countryCode,
                      locale: shopping.locale === "en" ? "en" : "sv",
                    });
                    if (shoppingLabel) {
                      return (
                        <p className="text-xs text-muted-foreground">
                          {t("checkout.shoppingIn")}{" "}
                          <span className="font-medium text-foreground/80">
                            {shoppingLabel}
                          </span>
                          {activeShop?.currencyCode ? (
                            <>
                              <span> · </span>
                              <span>{activeShop.currencyCode}</span>
                            </>
                          ) : null}
                        </p>
                      );
                    }
                    if (!zoneTemplatesLoaded) {
                      return (
                        <p className="text-xs text-muted-foreground">
                          {t("checkout.loadingZone")}
                        </p>
                      );
                    }
                    return null;
                  })()}
                </div>

                {!hasPostalCode ? (
                  <div className="space-y-2">
                    <Label htmlFor="checkout-postal" className="text-sm">
                      {t("checkout.deliveryPostalCode")}
                    </Label>
                    <Input
                      id="checkout-postal"
                      value={postalCodeDraft}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\s+/g, "");
                        setPostalCodeDraft(v);
                        emitCheckoutPostalStarted(v);
                        if (
                          isUsConditional
                            ? v.length >= 3
                            : /^\d{5}$/.test(v)
                        ) {
                          handlePostalDraftCommit(v);
                        }
                      }}
                      placeholder={t("checkout.enterPostalCode")}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      enterKeyHint="done"
                      maxLength={isUsConditional ? 10 : 5}
                      className="min-h-12 text-base"
                      aria-invalid={
                        postalCodeDraft.length > 0 &&
                        !isUsConditional &&
                        !/^\d{5}$/.test(postalCodeDraft)
                          ? true
                          : undefined
                      }
                      onBlur={() => handlePostalDraftCommit()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handlePostalDraftCommit();
                        }
                      }}
                    />
                    {postalCodeDraft.length > 0 &&
                    !isUsConditional &&
                    !/^\d{5}$/.test(postalCodeDraft) ? (
                      <p className="text-sm text-destructive" role="alert">
                        {t("checkout.postalCodeInvalid")}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {t("checkout.postalCodeHint")}
                      </p>
                    )}
                    {fillPostalCtaHint ? (
                      <div
                        className="pt-2 min-[1280px]:hidden"
                        data-testid="checkout-fill-postal-cta-step1"
                      >
                        {/* Hint only — no gray Betala nu under postnummer (Inès). */}
                        <p
                          className="text-sm text-muted-foreground"
                          data-testid="checkout-fill-postal-hint"
                        >
                          {fillPostalCtaHint}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between py-1">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("checkout.postalCodeLabel")}
                        </p>
                        <p className="text-sm font-medium text-foreground">
                          {effectiveDelivery?.postal?.trim() ||
                            postalCodeDraft.trim() ||
                            "—"}
                        </p>
                      </div>
                      {hasFullAddress ? (
                        <ProfileInfoModal
                          onProfileSaved={handleProfileSaved}
                          guestMode={platformOpen}
                          checkoutDelivery={effectiveDelivery}
                          initialPostalCode={
                            effectiveDelivery?.postal?.trim() ||
                            postalCodeDraft.trim() ||
                            undefined
                          }
                          trigger={
                            <button
                              type="button"
                              className="text-xs underline underline-offset-2 text-foreground"
                              data-testid="checkout-postal-edit"
                            >
                              {t("checkout.edit")}
                            </button>
                          }
                        />
                      ) : (
                        <button
                          type="button"
                          className="text-xs underline underline-offset-2 text-foreground"
                          onClick={() => {
                            setPostalCodeDraft("");
                            setZoneFetchCompleted(false);
                            setDeliveryDraft((d) =>
                              d ? { ...d, postal: "" } : d,
                            );
                            setBudbeeAvailable(null);
                            // Byt must re-arm channel restore so a prior
                            // out_of_zone auto-Direct does not stick on the
                            // next postal (Camille 11151 after GBG).
                            clearStoredPostalDraft();
                            clearStoredFulfillmentChannel();
                            fulfillmentUserSetRef.current = false;
                            fulfillmentRestoredRef.current = false;
                            fulfillmentChannelPostalRef.current = "";
                            setFulfillmentChannel(
                              palletCloseSwitchDirect &&
                                directBoxCheckoutEnabled
                                ? "direct_box"
                                : defaultFulfillmentChannel(),
                            );
                          }}
                        >
                          {t("checkout.edit")}
                        </button>
                      )}
                    </div>

                    {zoneLoading &&
                    !(
                      typeof sharedShippingSek === "number" ||
                      typeof directShippingSek === "number" ||
                      postalFulfillment.noFulfillmentAvailable ||
                      !postalFulfillment.sharedPalletAvailable
                    ) ? (
                      <div
                        className="flex items-center gap-3"
                        data-testid="checkout-zone-loading"
                      >
                        <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-foreground" />
                        <span className="text-sm text-muted-foreground">
                          {t("checkout.updatingDelivery")}
                        </span>
                      </div>
                    ) : null}

                    {zoneTimedOut && !zoneLoading && hasPostalCode ? (
                      <div
                        className="space-y-2"
                        data-testid="checkout-zone-timeout"
                      >
                        <p className="text-sm text-destructive" role="alert">
                          {t("checkout.deliveryUpdateFailed")}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => {
                            setZoneTimedOut(false);
                            setZoneFetchCompleted(false);
                            clearZoneCache();
                            void updateZoneInfo();
                          }}
                        >
                          {t("checkout.tryAgain")}
                        </Button>
                      </div>
                    ) : null}

                    {shippingPreviewRetryVisible ? (
                      <div
                        className="space-y-2"
                        data-testid="checkout-shipping-preview-retry"
                      >
                        <p className="text-sm text-destructive" role="alert">
                          {t("checkout.shippingPreviewFailed")}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => {
                            setShippingPreviewRetryNonce((n) => n + 1);
                          }}
                        >
                          {t("checkout.tryAgain")}
                        </Button>
                      </div>
                    ) : null}

                    {!dualOfferReviewActive &&
                    !isUsConditional &&
                    hasPostalCode &&
                    (selectedPallet != null ||
                      Boolean(zoneInfo.deliveryZone) ||
                      zoneInfo.selectedDeliveryZoneId != null ||
                      postalFulfillment.directBoxAvailable ||
                      postalFulfillment.noFulfillmentAvailable ||
                      !postalFulfillment.sharedPalletAvailable) ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-medium text-foreground">
                            {t("checkout.deliveryOptions")}
                          </p>
                          {postalFulfillment.sharedPalletAvailable ? (
                            <Link
                              href={homeDeliveryGuidePath(shopping.locale)}
                              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                            >
                              {t("checkout.homeDeliveryGuideLink")}
                            </Link>
                          ) : null}
                        </div>
                        <div
                          className="flex items-start justify-between py-3"
                          role="group"
                          aria-label={t("checkout.deliveryOptionAria")}
                        >
                          <div className="flex items-center gap-3">
                            {!(
                              directBoxCheckoutEnabled &&
                              directBoxAvailability.offered
                            ) ? (
                              <div
                                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-foreground"
                                aria-hidden
                              >
                                <div className="h-1.5 w-1.5 rounded-full bg-foreground" />
                              </div>
                            ) : null}
                            <div>
                              {!(
                                directBoxCheckoutEnabled &&
                                directBoxAvailability.offered
                              ) ? (
                                <>
                                  <p className="text-sm font-medium text-foreground">
                                    {t("checkout.homeDeliveryBring")}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {homeDeliveryHintEstimate
                                      ? t("checkout.deliveryBringHint", {
                                          estimate: homeDeliveryHintEstimate,
                                        })
                                      : t("checkout.deliveryBringHint", {
                                          estimate: "",
                                        }).replace(/^\s*·\s*/, "")}
                                  </p>
                                  {budbeeAvailable === false ? (
                                    <p className="mt-1 text-xs text-amber-500">
                                      {t("checkout.budbeeUnavailable")}
                                    </p>
                                  ) : null}
                                </>
                              ) : (
                                <div className="space-y-2">
                                  <label
                                    className={cn(
                                      "flex items-start gap-2 text-xs text-foreground",
                                      !postalFulfillment.sharedPalletAvailable &&
                                        "opacity-60",
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name="fulfillment_channel"
                                      className="mt-0.5"
                                      checked={
                                        fulfillmentChannel === "shared_pallet"
                                      }
                                      disabled={
                                        !postalFulfillment.sharedPalletAvailable
                                      }
                                      onChange={() => {
                                        if (
                                          !postalFulfillment.sharedPalletAvailable
                                        ) {
                                          return;
                                        }
                                        setServerQuote(null);
                                        setQuoteStatus("loading");
                                        fulfillmentUserSetRef.current = true;
                                        const postalForStore =
                                          postalCodeDraft.trim() ||
                                          effectiveDelivery?.postal?.trim() ||
                                          "";
                                        fulfillmentChannelPostalRef.current =
                                          postalForStore;
                                        setFulfillmentChannel("shared_pallet");
                                        storeFulfillmentChannel("shared_pallet", {
                                          userSet: true,
                                          postal: postalForStore,
                                        });
                                      }}
                                    />
                                    <span className="min-w-0">
                                      <span className="block font-medium">
                                        {t("checkout.dualOfferSharedTitle")}
                                      </span>
                                      {/* min-h keeps 390 layout from jumping when the other option wraps */}
                                      <span className="mt-0.5 block min-h-[2.75rem] text-muted-foreground tabular-nums leading-snug">
                                        {postalFulfillment.sharedPalletAvailable ? (
                                          typeof sharedShippingSek ===
                                          "number" ? (
                                            t(
                                              "checkout.fulfillmentSharedSubtitle",
                                              {
                                                shipping: formatChargedAmount(
                                                  sharedShippingSek,
                                                ),
                                              },
                                            )
                                          ) : sharedShippingRadioPending ? (
                                            <span
                                              className="mt-1 inline-block h-3 w-40 animate-pulse rounded bg-muted"
                                              aria-hidden
                                            />
                                          ) : (
                                            t("checkout.deliveryBringHint", {
                                              estimate:
                                                homeDeliveryHintEstimate ||
                                                t(
                                                  "checkout.dualOfferSharedDeliveryFact",
                                                ),
                                            })
                                          )
                                        ) : (
                                          t(
                                            postalFulfillment.sharedUnavailableReason ===
                                              "budbee_unavailable"
                                              ? "checkout.sharedPalletPostalBudbeeUnavailable"
                                              : postalFulfillment.sharedUnavailableReason ===
                                                  "no_open_pallet"
                                                ? "checkout.sharedPalletNoOpenPallet"
                                                : "checkout.sharedPalletPostalUnavailable",
                                          )
                                        )}
                                      </span>
                                    </span>
                                  </label>
                                  <label
                                    className={cn(
                                      "flex items-start gap-2 text-xs text-foreground",
                                      !directBoxAvailability.deliverySelectable &&
                                        "opacity-60",
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name="fulfillment_channel"
                                      className="mt-0.5"
                                      checked={
                                        fulfillmentChannel === "direct_box"
                                      }
                                      disabled={
                                        !directBoxAvailability.deliverySelectable
                                      }
                                      onChange={() => {
                                        if (
                                          !directBoxAvailability.deliverySelectable
                                        ) {
                                          return;
                                        }
                                        setServerQuote(null);
                                        setQuoteStatus("loading");
                                        fulfillmentUserSetRef.current = true;
                                        const postalForStore =
                                          postalCodeDraft.trim() ||
                                          effectiveDelivery?.postal?.trim() ||
                                          "";
                                        fulfillmentChannelPostalRef.current =
                                          postalForStore;
                                        setFulfillmentChannel("direct_box");
                                        storeFulfillmentChannel("direct_box", {
                                          userSet: true,
                                          postal: postalForStore,
                                        });
                                      }}
                                    />
                                    <span className="min-w-0">
                                      <span className="block font-medium">
                                        {t("checkout.dualOfferDirectTitle")}
                                      </span>
                                      <span className="mt-0.5 block min-h-[2.75rem] text-muted-foreground tabular-nums leading-snug">
                                        {postalFulfillment.noFulfillmentAvailable ||
                                        (!directBoxAvailability.deliverySelectable &&
                                          !postalFulfillment.sharedPalletAvailable) ? (
                                          t(
                                            "checkout.directBoxPostalUnavailable",
                                          )
                                        ) : typeof directShippingSek ===
                                          "number" ? (
                                          t(
                                            "checkout.fulfillmentDirectSubtitle",
                                            {
                                              shipping: formatChargedAmount(
                                                directPerBoxShippingSek,
                                              ),
                                              estimate: directBoxEtaLabel,
                                              percent: String(
                                                directBoxMarkupPercent,
                                              ),
                                            },
                                          )
                                        ) : directShippingRadioPending ? (
                                          <span
                                            className="mt-1 inline-block h-3 w-36 animate-pulse rounded bg-muted"
                                            aria-hidden
                                          />
                                        ) : (
                                          t("checkout.fulfillmentDirectHint", {
                                            estimate: directBoxEtaLabel,
                                          })
                                        )}
                                      </span>
                                      {/* Temporary quote failure only — not when no delivery exists at all. */}
                                      {!directBoxAvailability.deliverySelectable &&
                                      !postalFulfillment.noFulfillmentAvailable &&
                                      postalFulfillment.sharedPalletAvailable ? (
                                        <span className="mt-0.5 block text-amber-500">
                                          {t(
                                            "checkout.directBoxChannelUnavailable",
                                          )}
                                        </span>
                                      ) : directBoxAvailability.deliverySelectable ? (
                                        <span className="mt-0.5 block text-muted-foreground">
                                          {t(
                                            "checkout.directBoxHandoverHint",
                                          )}
                                        </span>
                                      ) : null}
                                    </span>
                                  </label>
                                </div>
                              )}
                            </div>
                          </div>
                          {showHemleveransTrailingAmount ? (
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="max-w-[10rem] text-right text-sm tabular-nums text-foreground">
                                {shippingSummaryDisplay.kind === "amount" ||
                                shippingSummaryDisplay.kind === "free" ? (
                                  chargedShippingLabel ??
                                  (channelDisplayShippingSek != null
                                    ? formatChargedAmount(
                                        channelDisplayShippingSek,
                                      )
                                    : null)
                                ) : shippingSummaryDisplay.kind ===
                                  "loading" ? (
                                  <span
                                    className="inline-block h-4 w-12 animate-pulse rounded bg-muted"
                                    aria-hidden
                                    data-testid="checkout-shipping-skeleton"
                                  />
                                ) : shippingSummaryDisplay.kind ===
                                  "unavailable" ? (
                                  <span className="text-xs font-normal leading-snug text-muted-foreground">
                                    {shippingSummaryUnavailableLabel}
                                  </span>
                                ) : lowestShippingSek != null ? (
                                  t("checkout.shippingFromAmount", {
                                    amount:
                                      formatChargedAmount(lowestShippingSek),
                                  })
                                ) : null}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {(() => {
                      const shipsFromName =
                        selectedPallet?.current_pickup_producer?.name?.trim() ||
                        orderLines
                          .map((line) =>
                            producerDisplayName({
                              name: line.merchandise.product.producerName,
                              display_name:
                                line.merchandise.product.producerDisplayName,
                            }),
                          )
                          .find((n) => Boolean(n?.trim())) ||
                        null;
                      const showDirectPromise =
                        fulfillmentChannel === "direct_box" &&
                        directBoxCheckoutEnabled &&
                        directBoxAvailability.deliverySelectable;
                      const showSharedPromise =
                        fulfillmentChannel === "shared_pallet" &&
                        selectedPallet != null;
                      if (
                        dualOfferReviewActive ||
                        (!showDirectPromise && !showSharedPromise)
                      ) {
                        return null;
                      }
                      if (!showDirectPromise && !shipsFromName && !producerDirectBoxOnly) {
                        return null;
                      }
                      return (
                        <div
                          className="space-y-1.5"
                          data-testid="checkout-delivery-promise"
                        >
                          <p className="text-xs text-muted-foreground">
                            {t("checkout.deliveryPromiseLabel")}
                          </p>
                          {showDirectPromise ? (
                            <DirectBoxDeliveryPromise
                              locale={
                                shopping.locale === "en" ? "en" : "sv"
                              }
                              sourceType="producer"
                              enabled={directBoxCheckoutEnabled}
                            />
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              {t("commerce.sharedPalletDelivery")}
                            </p>
                          )}
                          {shipsFromName ? (
                            <p className="text-xs text-muted-foreground">
                              {t("checkout.collectedFrom", {
                                name: shipsFromName,
                              })}
                            </p>
                          ) : null}
                        </div>
                      );
                    })()}

                    {!zoneLoading &&
                    zoneFetchCompleted &&
                    hasPostalCode &&
                    shouldShowNoPickupForCart({
                      fulfillmentChannel,
                      hasProducerItems,
                      hasSelectedPallet: Boolean(selectedPallet),
                      palletCount: zoneInfo.pallets?.length ?? 0,
                      hasZoneWithoutPallet:
                        Boolean(zoneInfo.deliveryZone) ||
                        zoneInfo.selectedDeliveryZoneId != null ||
                        Boolean(zoneInfo.pickupZone),
                      zoneError: zoneInfo.zoneError ?? null,
                    }) ? (
                      <p className="text-sm text-destructive">
                        {t("checkout.noPickupForCart")}
                      </p>
                    ) : null}

                    {!zoneLoading &&
                    zoneFetchCompleted &&
                    hasPostalCode &&
                    fulfillmentChannel === "shared_pallet" &&
                    !zoneInfo.pickupZone &&
                    !zoneInfo.deliveryZone &&
                    !zoneInfo.selectedDeliveryZoneId &&
                    (zoneInfo.pallets?.length ?? 0) === 0 &&
                    !selectedPallet &&
                    zoneInfo.zoneError == null ? (
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                          {t("checkout.noPickupZone")}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => {
                            clearZoneCache();
                            setZoneFetchCompleted(false);
                            void updateZoneInfo();
                          }}
                          disabled={zoneLoading}
                        >
                          {t("checkout.tryAgain")}
                        </Button>
                      </div>
                    ) : null}

                    {!zoneLoading &&
                    zoneInfo.zoneError === "NO_DELIVERY_ZONE" &&
                    postalFulfillment.noFulfillmentAvailable ? (
                      <p className="text-sm text-destructive">
                        {isUsConditional
                          ? zoneInfo.zoneErrorMessage?.trim() ||
                            t("checkout.noPalletAvailable")
                          : t("checkout.noDeliveryZoneYet")}
                      </p>
                    ) : null}

                    {!zoneLoading &&
                    zoneInfo.zoneError === "UNSUPPORTED_COUNTRY" ? (
                      <p className="text-sm text-amber-800 dark:text-amber-200 whitespace-pre-line">
                        {browseOnlyCountryMessage}
                      </p>
                    ) : null}

                    {hasProducerItems &&
                    hasZoneSelected &&
                    !zoneLoading &&
                    showPalletPicker ? (
                      <div className="space-y-1.5">
                        <Label
                          className="text-xs text-muted-foreground"
                          htmlFor="checkout-pallet"
                        >
                          {t("checkout.pallet")}
                        </Label>
                        <Select
                          value={selectedPallet?.id ?? ""}
                          onValueChange={handleSelectPallet}
                        >
                          <SelectTrigger
                            id="checkout-pallet"
                            className="h-9 w-full"
                          >
                            <SelectValue
                              placeholder={t("checkout.selectPallet")}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {zoneInfo.pallets?.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : null}

                    {isUsConditional &&
                    !zoneLoading &&
                    deliveryPreviewReady ? (
                      <p className="text-sm text-muted-foreground">
                        {t("checkout.usConditionalCopy")}
                      </p>
                    ) : null}

                    {dualOfferReviewActive && selectedPallet?.id ? (
                      <DualOfferCheckoutPanel
                        locale={shopping.locale === "en" ? "en" : "sv"}
                        fetchArgs={{
                          palletId: selectedPallet.id,
                          countryCode: ageCountryCode,
                          allowSyntheticDirect: false,
                        }}
                        showDirectOffer={directBoxCheckoutEnabled}
                        forceFreshSession={Boolean(palletCloseSwitchDirect)}
                        preferOffer={
                          palletCloseSwitchDirect
                            ? "direct_box"
                            : null
                        }
                        openIntentIds={
                          prefetchedStripeIntent?.intentId
                            ? [prefetchedStripeIntent.intentId]
                            : undefined
                        }
                        inlinePurchase={false}
                        purchaseEnabled={
                          deliveryComplete &&
                          isValidCart &&
                          !purchaseBlockedByQuote
                        }
                        cartMinimumMet={isValidCart}
                        cartBlockedNote={
                          isValidCart
                            ? null
                            : `${t("checkout.orderBlocked")} – ${t("checkout.addBottlesRequirement")}`
                        }
                        postalRequiredNote={fillPostalCtaHint}
                        onPurchaseActionsChange={handleDualOfferPurchaseChange}
                        onStateChange={setDualOfferSession}
                        sharedPalletCardStepUnlocked={dualOfferCardStepUnlocked}
                        onSharedPalletCardStepRequest={
                          handleSharedPalletCardStepRequest
                        }
                        showPalletFillStatus={showCheckoutPalletFillStatus}
                        palletFill={
                          selectedPallet
                            ? {
                                palletId: selectedPallet.id,
                                // Reserved on pallet (excludes this cart); cart
                                // producer bottles are added in resolveCheckoutPalletFillDisplay.
                                reservedBottles: selectedPallet.currentBottles,
                                capacity: selectedPallet.maxBottles,
                                cartBottles: producerItems.reduce(
                                  (sum, line) => sum + (line.quantity || 0),
                                  0,
                                ),
                                // Zone matching only attaches pallets with a
                                // successful fill query — treat as available.
                                fillAvailable: true,
                              }
                            : null
                        }
                        className="pt-4"
                      />
                    ) : null}
                  </div>
                )}
              </div>
            </section>

            {/* 2. Leveransadress — ett fält i taget */}
            <section
              className={cn(
                "py-6",
                (!deliveryPreviewReady ||
                  postalFulfillment.noFulfillmentAvailable) &&
                  "opacity-50",
              )}
            >
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-foreground">
                  {t("checkout.stepAddress")}
                </h2>

                {!hasPostalCode ? (
                  <p className="text-sm text-muted-foreground">
                    {t("checkout.stepAddressLocked")}
                  </p>
                ) : postalFulfillment.noFulfillmentAvailable ? (
                  <p className="text-sm text-muted-foreground">
                    {t("checkout.stepAddressChangePostal")}
                  </p>
                ) : !deliveryPreviewReady ? (
                  <p className="text-sm text-muted-foreground">
                    {t("checkout.stepAddressWaitingDelivery")}
                  </p>
                ) : addressStepComplete &&
                  !editingAddress &&
                  !addressFieldFocused ? (
                  <div className="space-y-3 animate-in fade-in-0 slide-in-from-bottom-1 duration-500 fill-mode-both">
                    <div className="flex items-start justify-between gap-3 py-1">
                      <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                        <p className="text-sm font-medium text-foreground">
                          {effectiveDelivery?.fullName ||
                            profile?.full_name ||
                            "—"}
                        </p>
                        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                          {effectiveDelivery?.email || profile?.email || ""}
                        </p>
                        {(
                          effectiveDelivery?.phone?.trim() ||
                          profile?.phone?.trim() ||
                          ""
                        ) ? (
                          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                            {effectiveDelivery?.phone?.trim() ||
                              profile?.phone?.trim()}
                          </p>
                        ) : null}
                        <p className="text-sm font-medium text-foreground mt-2 [overflow-wrap:anywhere]">
                          {effectiveDelivery?.street ?? "—"}
                        </p>
                        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                          {effectiveDelivery?.postal ?? ""}{" "}
                          {effectiveDelivery?.city ?? ""}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {effectiveDelivery?.countryCode
                            ? getCountryDisplayName(
                                effectiveDelivery.countryCode,
                                countryDisplayLocale,
                              )
                            : "—"}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="text-xs underline underline-offset-2 text-foreground"
                        data-testid="checkout-address-edit"
                        onClick={() => {
                          addressAutoSaveRef.current = false;
                          addressPersistedRef.current = false;
                          setEditingAddress(true);
                          setDeliveryDraft(
                            buildCheckoutEditDeliveryDraft({
                              zoneLines:
                                userZoneRowToDeliveryLines(zoneAddressRow),
                              deliveryDraft,
                              effectiveDelivery,
                              profile,
                            }),
                          );
                        }}
                      >
                        {t("checkout.change")}
                      </button>
                    </div>
                    {isUsConditional && !hasUsState ? (
                      <p className="text-sm text-destructive">
                        {t("checkout.selectUsState")}
                      </p>
                    ) : null}
                    <p
                      className={cn(
                        "text-sm text-muted-foreground transition-opacity duration-300",
                        deliveryComplete ? "opacity-100" : "opacity-70",
                      )}
                    >
                      {t("checkout.deliveryConfirmed")}
                    </p>
                  </div>
                ) : deliveryDraft ? (
                  <div className="space-y-3">
                    {(() => {
                      const nameOk =
                        (deliveryDraft.fullName ?? "").trim().length > 1;
                      const emailOk = isCheckoutEmailComplete(
                        deliveryDraft.email,
                      );
                      const phoneOk = isCheckoutPhoneComplete(
                        deliveryDraft.phone,
                      );
                      const streetOk = isCheckoutStreetComplete(
                        deliveryDraft.street,
                      );
                      const cityOk = deliveryDraft.city.trim().length > 0;
                      const stateOk =
                        !isUsConditional ||
                        isValidUsStateCode(
                          deliveryDraft.regionCode?.trim() ?? "",
                        );
                      const editMode = editingAddress;
                      const canSaveEdit =
                        nameOk &&
                        emailOk &&
                        phoneOk &&
                        streetOk &&
                        cityOk &&
                        stateOk;

                      type FieldId =
                        | "fullName"
                        | "email"
                        | "phone"
                        | "street"
                        | "city"
                        | "regionCode";

                      const fields: Array<{
                        id: FieldId;
                        label: string;
                        done: boolean;
                      }> = [
                        {
                          id: "fullName",
                          label: t("checkout.fullName"),
                          done: nameOk,
                        },
                        {
                          id: "email",
                          label: t("checkout.email"),
                          done: emailOk,
                        },
                        {
                          id: "phone",
                          label: t("checkout.phone"),
                          done: phoneOk,
                        },
                        {
                          id: "street",
                          label: t("checkout.streetAddress"),
                          done: streetOk,
                        },
                        {
                          id: "city",
                          label: t("checkout.city"),
                          done: cityOk,
                        },
                      ];
                      if (isUsConditional) {
                        fields.push({
                          id: "regionCode",
                          label: t("checkout.stateTerritory"),
                          done: stateOk,
                        });
                      }

                      const patch = (partial: Partial<ZoneDeliveryLines>) =>
                        setDeliveryDraft((d) => {
                          if (!d) return d;
                          const next = { ...d, ...partial };
                          const postal = next.postal?.trim().replace(/\s+/g, "");
                          if (postal) {
                            storePostalDraft({
                              postal,
                              city: next.city,
                              street: next.street,
                              countryCode: next.countryCode,
                              regionCode: next.regionCode,
                              fullName: next.fullName ?? undefined,
                              email: next.email ?? undefined,
                              phone: next.phone ?? undefined,
                            });
                          }
                          return next;
                        });

                      // All address fields visible at once for browser autofill.
                      return (
                        <>
                          <p className="text-sm text-muted-foreground">
                            {t("checkout.addDeliveryHint")}
                          </p>
                          {fields.map((field) => {
                            const streetValue = deliveryDraft.street.trim();
                            const streetIncomplete =
                              field.id === "street" &&
                              streetFieldTouched &&
                              !streetInputFocused &&
                              streetValue.length > 0 &&
                              !isCheckoutStreetComplete(deliveryDraft.street);
                            const showInlineError =
                              streetIncomplete ||
                              (field.id === "fullName" &&
                                (deliveryDraft.fullName ?? "").trim().length ===
                                  1) ||
                              (field.id === "email" &&
                                (deliveryDraft.email ?? "").trim().length > 0 &&
                                !isCheckoutEmailComplete(
                                  deliveryDraft.email,
                                )) ||
                              (field.id === "phone" &&
                                (deliveryDraft.phone ?? "").trim().length > 0 &&
                                !isCheckoutPhoneComplete(
                                  deliveryDraft.phone,
                                ));

                            return (
                              <div key={field.id} className="space-y-1.5">
                                <Label
                                  htmlFor={`checkout-${field.id}`}
                                  className="text-sm"
                                >
                                  {field.label}
                                </Label>

                                {field.id === "regionCode" ? (
                                  <Select
                                    value={deliveryDraft.regionCode ?? ""}
                                    onValueChange={(v) =>
                                      patch({
                                        regionCode: v || null,
                                      })
                                    }
                                  >
                                    <SelectTrigger className="h-9 min-h-9 text-sm">
                                      <SelectValue
                                        placeholder={t("checkout.selectState")}
                                      />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {listUsStateCodesSorted().map((c) => (
                                        <SelectItem key={c} value={c}>
                                          {c}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Input
                                    id={`checkout-${field.id}`}
                                    name={
                                      field.id === "fullName"
                                        ? "name"
                                        : field.id === "email"
                                          ? "email"
                                          : field.id === "phone"
                                            ? "tel"
                                            : field.id === "street"
                                              ? "street-address"
                                              : "address-level2"
                                    }
                                    type={
                                      field.id === "email"
                                        ? "email"
                                        : field.id === "phone"
                                          ? "tel"
                                          : "text"
                                    }
                                    inputMode={
                                      field.id === "phone"
                                        ? "tel"
                                        : field.id === "email"
                                          ? "email"
                                          : "text"
                                    }
                                    value={
                                      field.id === "fullName"
                                        ? (deliveryDraft.fullName ?? "")
                                        : field.id === "email"
                                          ? (deliveryDraft.email ?? "")
                                          : field.id === "phone"
                                            ? (deliveryDraft.phone ?? "")
                                            : field.id === "street"
                                              ? deliveryDraft.street
                                              : deliveryDraft.city
                                    }
                                    autoComplete={
                                      field.id === "fullName"
                                        ? "name"
                                        : field.id === "email"
                                          ? "email"
                                          : field.id === "phone"
                                            ? "tel"
                                            : field.id === "street"
                                              ? "street-address"
                                              : "address-level2"
                                    }
                                    autoCapitalize={
                                      field.id === "email" ? "none" : undefined
                                    }
                                    autoCorrect={
                                      field.id === "email" ? "off" : undefined
                                    }
                                    aria-invalid={
                                      showInlineError ? true : undefined
                                    }
                                    className="h-9 min-h-9 text-sm"
                                    onFocus={() => {
                                      if (addressFocusBlurTimerRef.current) {
                                        window.clearTimeout(
                                          addressFocusBlurTimerRef.current,
                                        );
                                        addressFocusBlurTimerRef.current = null;
                                      }
                                      setAddressFieldFocused(true);
                                      if (field.id === "street") {
                                        setStreetInputFocused(true);
                                      }
                                    }}
                                    onBlur={() => {
                                      // Delay so tabbing between address fields
                                      // does not flash auto-save mid-form.
                                      if (addressFocusBlurTimerRef.current) {
                                        window.clearTimeout(
                                          addressFocusBlurTimerRef.current,
                                        );
                                      }
                                      if (field.id === "street") {
                                        setStreetInputFocused(false);
                                        setStreetFieldTouched(true);
                                      }
                                      addressFocusBlurTimerRef.current =
                                        window.setTimeout(() => {
                                          setAddressFieldFocused(false);
                                          addressFocusBlurTimerRef.current =
                                            null;
                                        }, 180);
                                    }}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      if (field.id === "fullName")
                                        patch({ fullName: v });
                                      else if (field.id === "email")
                                        patch({ email: v });
                                      else if (field.id === "phone")
                                        patch({ phone: v });
                                      else if (field.id === "street")
                                        patch({ street: v });
                                      else if (field.id === "city")
                                        patch({ city: v });
                                    }}
                                  />
                                )}
                                {field.id === "phone" ? (
                                  <p className="text-xs text-muted-foreground">
                                    {t("checkout.phoneDeliveryHint")}
                                  </p>
                                ) : null}
                                {showInlineError ? (
                                  <p
                                    className="text-sm text-destructive"
                                    role="alert"
                                    data-testid={
                                      streetIncomplete
                                        ? "checkout-street-incomplete"
                                        : undefined
                                    }
                                  >
                                    {streetIncomplete
                                      ? t("checkout.streetIncomplete")
                                      : t("checkout.fieldRequired")}
                                  </p>
                                ) : null}
                              </div>
                            );
                          })}

                          {editMode ? (
                            <div className="flex items-center gap-3 pt-1">
                              <Button
                                type="button"
                                size="sm"
                                disabled={addressSaving || !canSaveEdit}
                                onClick={() => void handleSaveZoneDelivery()}
                              >
                                {addressSaving
                                  ? t("checkout.updatingDelivery")
                                  : t("checkout.saveDeliveryDetails")}
                              </Button>
                              <button
                                type="button"
                                className="text-xs underline underline-offset-2 text-muted-foreground"
                                disabled={addressSaving}
                                onClick={() => {
                                  setEditingAddress(false);
                                  setDeliveryDraft(null);
                                  addressAutoSaveRef.current = true;
                                  addressPersistedRef.current = true;
                                }}
                              >
                                {t("checkout.cancel")}
                              </button>
                            </div>
                          ) : addressSaving ? (
                            <p className="text-xs text-muted-foreground">
                              {t("checkout.updatingDelivery")}
                            </p>
                          ) : null}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {t("checkout.loadingZone")}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Mobile: non-binding continue after address (before card step). */}
            {dualOfferReviewActive &&
            !dualOfferCardStepUnlocked &&
            dualOfferPurchase ? (
              <section
                className="py-6 min-[1280px]:hidden"
                data-testid="dual-offer-continue-mobile"
              >
                <DualOfferPurchaseActions
                  model={{
                    ...dualOfferPurchase,
                    confirmNote:
                      dualOfferPurchase.confirmNote ?? fillPostalCtaHint,
                  }}
                />
              </section>
            ) : null}

            <section
              ref={complianceSectionRef}
              className={cn(
                "scroll-mt-top-spacing py-6 transition-[opacity,transform] duration-500 ease-out",
                // Dual buy unlocks age/terms so SetupIntent can be created.
                dualOfferReviewActive &&
                  !dualOfferCardStepUnlocked &&
                  "hidden",
                deliveryComplete && complianceStepRevealed
                  ? "opacity-100 translate-y-0"
                  : "opacity-50 translate-y-1",
              )}
            >
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">
                  {t("checkout.stepCompliance")}
                </h2>

                {!deliveryComplete ? (
                  <button
                    type="button"
                    className="text-left text-sm text-muted-foreground"
                    onClick={handleLockedAgeStepAttempt}
                  >
                    {t("checkout.stepComplianceLocked")}
                  </button>
                ) : !complianceStepRevealed ? (
                  <p className="text-sm text-muted-foreground animate-in fade-in-0 duration-300">
                    {t("checkout.openingCompliance")}
                  </p>
                ) : (
                  <div className="space-y-3 animate-in fade-in-0 slide-in-from-bottom-1 duration-500 fill-mode-both">
                    {(hasProducerItems && selectedPallet) ||
                    (hasProducerItems &&
                      mayOpenComplianceWithoutPallet(fulfillmentChannel)) ||
                    (!hasProducerItems && hasWarehouseItems) ? (
                      <>
                        {isUsConditional ? (
                          <div className="space-y-3 rounded-md border border-border bg-background p-4">
                            <div className="flex items-start gap-3">
                              <Checkbox
                                id="us-conditional-ack"
                                checked={usConditionalAck}
                                onCheckedChange={(v) =>
                                  setUsConditionalAck(v === true)
                                }
                              />
                              <label
                                htmlFor="us-conditional-ack"
                                className="text-sm leading-snug text-foreground"
                              >
                                {t("checkout.usConditionalAck")}
                              </label>
                            </div>
                          </div>
                        ) : null}
                        <div className="space-y-3 rounded-md border border-border bg-background p-4">
                          <div className="space-y-2">
                            <Label htmlFor="age-dob" className="text-sm">
                              {t("checkout.ageDateOfBirth")}
                            </Label>
                            <Input
                              id="age-dob"
                              name="pact-age-confirm"
                              type="text"
                              inputMode="numeric"
                              // Require an active age answer each visit; block
                              // browser autofill / password-manager DOB seeds.
                              // Server profile.date_of_birth still prefills when set.
                              autoComplete="off"
                              autoCorrect="off"
                              spellCheck={false}
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-form-type="other"
                              placeholder={t("checkout.dobPlaceholder")}
                              value={dateOfBirth}
                              onChange={(e) =>
                                handleAgeDobChange(e.target.value)
                              }
                              className="max-w-xs h-9 min-h-9 text-sm"
                              aria-describedby="age-dob-format"
                              maxLength={10}
                            />
                            <p
                              id="age-dob-format"
                              className="text-xs text-muted-foreground"
                            >
                              {t("checkout.dobPlaceholder")}
                              {" · "}
                              {t("checkout.ageDeliveryIdHint", {
                                age: requiredAge,
                              })}
                            </p>
                            {ageDobError ? (
                              <p className="text-xs text-destructive">
                                {ageDobError}
                              </p>
                            ) : null}
                          </div>
                          {/* Dual-offer card path: terms live under the bind CTA. */}
                          {!dualOfferCardStepUnlocked ? (
                            <div className="flex items-start gap-3 min-h-[44px]">
                              <Checkbox
                                id="terms-accept"
                                checked={termsAccepted}
                                onCheckedChange={(v) =>
                                  handleTermsChecked(v === true)
                                }
                                className="mt-1 min-h-[44px] min-w-[44px]"
                              />
                              <label
                                htmlFor="terms-accept"
                                className="text-sm leading-snug text-foreground pt-2"
                              >
                                {t("checkout.termsAcceptPrefix")}{" "}
                                <Link
                                  href="/villkor"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline underline-offset-2"
                                >
                                  {t("checkout.termsLinkPurchase")}
                                </Link>{" "}
                                {t("checkout.termsAcceptAnd")}{" "}
                                <Link
                                  href="/integritetspolicy"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline underline-offset-2"
                                >
                                  {t("checkout.termsLinkPrivacy")}
                                </Link>
                              </label>
                            </div>
                          ) : null}
                          {termsStale ? (
                            <p className="text-xs text-destructive">
                              {t("checkout.termsVersionStale")}{" "}
                              <Link
                                href="/villkor"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline underline-offset-2"
                              >
                                {t("checkout.termsLinkPurchase")}
                              </Link>
                            </p>
                          ) : null}
                        </div>
                        {!paymentCardRevealed &&
                        legacySharedPalletPaymentAllowed &&
                        !dualOfferCardStepUnlocked ? (
                          <Button
                            type="button"
                            className={cn(
                              "w-full border-transparent bg-black text-white shadow-none ring-0 hover:border-transparent hover:bg-black/90 hover:shadow-none focus-visible:border-transparent focus-visible:bg-black/90 focus-visible:ring-white/40",
                              !complianceComplete && "opacity-50",
                            )}
                            aria-disabled={!complianceComplete}
                            onClick={handleContinueToPayment}
                          >
                            {t("checkout.continueToPayment")}
                          </Button>
                        ) : null}
                        {dualOfferReviewActive && !dualOfferCardStepUnlocked ? (
                          <p
                            className="text-sm font-medium text-foreground"
                            data-testid="dual-offer-legacy-pay-blocked-notice"
                          >
                            {t("checkout.dualOfferLegacyPayBlocked")}
                          </p>
                        ) : null}
                      </>
                    ) : hasProducerItems &&
                      !selectedPallet &&
                      !mayOpenComplianceWithoutPallet(fulfillmentChannel) ? (
                      <p className="text-sm text-destructive">
                        {t("checkout.noPickupForCart")}
                      </p>
                    ) : null}

                    {!isValidCart ? (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 border-b border-red-200 pb-2">
                          <AlertCircle className="h-5 w-5 text-red-600" />
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-red-600">
                              {t("checkout.orderBlocked")}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t("checkout.addBottlesRequirement")}
                            </p>
                          </div>
                        </div>
                        <div className="space-y-2">
                          {validations
                            .filter((v) => !v.isValid)
                            .map((v, i) => {
                              const href = v.groupId
                                ? paths.shopGroup(v.groupId)
                                : paths.shopCollection(v.producerHandle ?? "");
                              return (
                                <Link key={i} href={href}>
                                  <div className="group w-full rounded-md border border-border bg-background p-4 transition-all hover:border-foreground/20">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0 flex-1">
                                        <p className="mb-1.5 text-sm font-medium text-foreground">
                                          {v.groupName ||
                                            producerDisplayName({
                                              name: v.producerName,
                                              display_name: v.producerDisplayName,
                                            })}
                                        </p>
                                        <p className="mb-2 text-xs text-muted-foreground">
                                          {v.quantity === 1
                                            ? t("checkout.validationCurrent", {
                                                count: String(v.quantity),
                                              })
                                            : t(
                                                "checkout.validationCurrentPlural",
                                                { count: String(v.quantity) },
                                              )}{" "}
                                          •
                                          <span className="font-medium text-red-600">
                                            {" "}
                                            {t("checkout.validationNeedMore", {
                                              needed: String(v.needed),
                                            })}
                                          </span>{" "}
                                          {t("checkout.validationForTotal", {
                                            total: String(
                                              v.quantity + v.needed,
                                            ),
                                          })}
                                        </p>
                                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground group-hover:underline">
                                          {t("checkout.browseWinesFrom", {
                                            type: v.groupId
                                              ? t("checkout.group")
                                              : t("checkout.producer"),
                                          })}
                                          <ArrowRight className="h-3 w-3" />
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </Link>
                              );
                            })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </section>

            <section
              ref={paymentSectionRef}
              className={cn(
                "scroll-mt-top-spacing py-6 transition-[opacity,transform] duration-500 ease-out",
                // Locked until dual buy; then same SetupIntent card step as legacy.
                dualOfferReviewActive &&
                  !dualOfferCardStepUnlocked &&
                  "hidden",
                (dualOfferCardStepUnlocked || complianceComplete) &&
                paymentCardRevealed
                  ? "opacity-100 translate-y-0"
                  : "opacity-50 translate-y-1",
              )}
              data-testid={
                dualOfferCardStepUnlocked
                  ? "dual-offer-card-step"
                  : undefined
              }
            >
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">
                  {t("checkout.payment")}
                </h2>

                {dualOfferReviewActive && !dualOfferCardStepUnlocked ? (
                  <div
                    className="space-y-2 rounded-lg border border-dashed border-border bg-muted/20 p-4"
                    data-testid="dual-offer-payment-isolated"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {t("checkout.dualOfferPaymentIsolatedTitle")}
                    </p>
                    <p className="text-sm text-foreground">
                      {t("checkout.dualOfferLegacyPayBlocked")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("checkout.dualOfferNoPrefetch")}
                    </p>
                  </div>
                ) : !paymentCardRevealed ? (
                  <p className="text-sm text-muted-foreground">
                    {t("checkout.stepPaymentLocked")}
                  </p>
                ) : (
                  <div className="space-y-3 animate-in fade-in-0 slide-in-from-bottom-1 duration-500 fill-mode-both">
                    {hasWarehouseItems ? (
                      <div className="mb-2">
                        <PaymentMethodSelectorB2B
                          onPaymentMethodSelected={setPaymentMethod}
                          selectedMethod={paymentMethod}
                          hasWarehouseItems={hasWarehouseItems}
                          hasProducerItems={hasProducerItems}
                        />
                      </div>
                    ) : null}

                    {hasProducerItems &&
                    (selectedPallet ||
                      mayOpenComplianceWithoutPallet(fulfillmentChannel)) ? (
                      <>
                        {authChecked && !authReady && !platformOpen ? (
                          <CheckoutEmailAuth
                            wallReason="login_required"
                            emailHint={t("checkout.otpEmailHint")}
                            checkInbox={t("checkout.otpCheckInbox")}
                            emailLabel={t("checkout.otpEmailLabel")}
                            sendLinkLabel={t("checkout.otpSendLink")}
                            onAuthenticated={() => {
                              void ensureProfileAfterAuth();
                            }}
                            onWallShown={() => {
                              lastCheckoutBlockerRef.current = {
                                reason: "login_wall",
                                field: "auth",
                                code: "login_required",
                              };
                            }}
                          />
                        ) : null}
                        {authChecked && !authReady && platformOpen ? (
                          guestRequiresLogin ? (
                            <CheckoutEmailAuth
                              wallReason="existing_account"
                              initialEmail={
                                (deliveryDraft?.email ?? "").trim().toLowerCase()
                              }
                              emailHint={t("checkout.otpEmailHint")}
                              checkInbox={t("checkout.otpCheckInbox")}
                              emailLabel={t("checkout.otpEmailLabel")}
                              sendLinkLabel={t("checkout.otpSendLink")}
                              onAuthenticated={() => {
                                void ensureProfileAfterAuth();
                              }}
                              onWallShown={() => {
                                lastCheckoutBlockerRef.current = {
                                  reason: "login_wall",
                                  field: "auth",
                                  code: "login_required",
                                };
                              }}
                            />
                          ) : (
                            <div className="space-y-2">
                              <p className="text-sm text-muted-foreground">
                                {guestSessionPending
                                  ? t("checkout.preparingCheckout")
                                  : guestSessionError
                                    ? guestSessionError
                                    : t("checkout.preparingCheckout")}
                              </p>
                              {guestSessionError ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    guestEnsureAttemptedRef.current = null;
                                    setGuestSessionError(null);
                                    setGuestRetryNonce((n) => n + 1);
                                  }}
                                >
                                  {t("checkout.tryAgain")}
                                </Button>
                              ) : null}
                            </div>
                          )
                        ) : null}
                        {authReady && legacySharedPalletPaymentAllowed ? (
                          <StripePaymentSection
                            key={`stripe-${fulfillmentChannel}-${selectedPallet?.id ?? "direct"}`}
                            palletId={selectedPallet?.id ?? ""}
                            pactPointsRedeem={redeemPoints}
                            promoDiscountSek={
                              appliedDiscount?.discount_amount_sek ?? 0
                            }
                            userId={profile?.id}
                            onIntentCreated={handleStripeIntentCreated}
                            onConfirmReady={handleStripeConfirmReady}
                            onQuote={(q) => {
                              setServerQuote({
                                subtotal_sek: q.subtotal_sek,
                                shipping_sek: q.shipping_sek,
                                shipping_pending: q.shipping_pending === true,
                                promo_discount_sek: q.promo_discount_sek,
                                voucher_discount_sek: 0,
                                pact_points_sek: q.pact_points_sek,
                                pact_points_redeem: redeemPoints,
                                total_sek: q.total_sek,
                                total_ore: q.total_ore,
                                fulfillment_channel: fulfillmentChannel,
                                rate_channel:
                                  fulfillmentChannel === "direct_box"
                                    ? "direct_box"
                                    : "pact",
                              });
                              setQuoteStatus("ready");
                            }}
                            usConditionalPayment={isUsConditional}
                            usConditionalAck={usConditionalAck}
                            legalGate={legalGatePayload}
                            onLegalGateError={handleLegalGateError}
                            prefetchedIntent={prefetchedStripeIntent}
                            fulfillmentChannel={fulfillmentChannel}
                            cardOnly
                            billingCountryCode={ageCountryCode}
                            onPaymentElementComplete={setPaymentElementComplete}
                          />
                        ) : null}

                        {dualOfferCardStepUnlocked &&
                        dualOfferSelectedQuote &&
                        mayStartSharedPalletCardSave(dualOfferSelectedQuote) ? (
                          <div className="mt-3 space-y-3 border-t border-border pt-3">
                            <p className="text-xs text-muted-foreground">
                              {t("checkout.sellingEntity")}
                            </p>
                            {(() => {
                              const bind = buildSharedPalletBindCopy({
                                locale:
                                  shopping.locale === "en" ? "en" : "sv",
                                totalSek: dualOfferSelectedQuote.total_sek,
                                chargeDeadlineAt:
                                  dualOfferSelectedQuote.charge_deadline_at,
                                showDirectOffer: directBoxCheckoutEnabled,
                              });
                              const cartBlockedHelper = !isValidCart
                                ? `${t("checkout.orderBlocked")} – ${t("checkout.addBottlesRequirement")}`
                                : null;
                              const bindDisabled =
                                !isValidCart ||
                                !legacySharedPalletPaymentAllowed ||
                                !paymentUiReady ||
                                !paymentElementComplete ||
                                isSubmitting ||
                                zoneLoading ||
                                isStripeConfirming ||
                                isFinalizingReservation ||
                                !ageConfirmed ||
                                !termsAccepted ||
                                !authReady ||
                                displayTotal == null ||
                                (isUsConditional && !usConditionalAck);
                              const bindLoading =
                                isSubmitting ||
                                isStripeConfirming ||
                                isFinalizingReservation;
                              return (
                                <DualOfferPurchaseActions
                                  model={{
                                    locale:
                                      shopping.locale === "en" ? "en" : "sv",
                                    variant: "bind",
                                    finalCtaLabel: bind.finalCtaLabel,
                                    totalInclLine: bind.totalInclLine,
                                    legalLine: bind.legalLine,
                                    disabled: bindDisabled,
                                    loading: bindLoading,
                                    confirmNote: cartBlockedHelper
                                      ? cartBlockedHelper
                                      : !paymentElementComplete
                                        ? dualOfferMsg(
                                            shopping.locale === "en"
                                              ? "en"
                                              : "sv",
                                            "dualOfferCardIncomplete",
                                          )
                                        : null,
                                    errorNote: stripeError,
                                    onConfirm: () => {
                                      void handlePlaceReservation();
                                    },
                                  }}
                                />
                              );
                            })()}
                          </div>
                        ) : (
                          <>
                            {stripeError ? (
                              <p className="mt-3 text-sm text-destructive">
                                {stripeError}
                              </p>
                            ) : null}

                            <div className="mt-6 space-y-4 border-t border-border pt-4">
                              <p className="text-xs text-muted-foreground">
                                {t("checkout.sellingEntity")}
                              </p>
                              <div className="flex items-center justify-between py-4">
                                <span className="text-base font-semibold text-foreground">
                                  {t("checkout.total")}{" "}
                                  <span className="text-sm font-normal text-muted-foreground">
                                    {totalExclShipping
                                      ? t("checkout.totalExclShipping")
                                      : t("checkout.dualOfferInclVat")}
                                  </span>
                                </span>
                                <span className="text-2xl font-bold tabular-nums text-foreground">
                                  {displayTotal != null ? (
                                    formatChargedAmount(displayTotal)
                                  ) : (
                                    <span
                                      className="inline-block h-7 w-20 animate-pulse rounded bg-muted"
                                      aria-hidden
                                    />
                                  )}
                                </span>
                              </div>

                              {chargeTimingCopyKey ? (
                                <p
                                  className="text-sm text-stone-600"
                                  data-checkout-charge-timing={
                                    chargeTimingCopyKey
                                  }
                                >
                                  {t(`checkout.${chargeTimingCopyKey}`)}
                                </p>
                              ) : null}

                              {/* Laddar betalning… lives only in the Stripe card
                                  box (stripe-payment-section) — not above CTA. */}

                              <Button
                                type="button"
                                data-testid="checkout-place-reservation"
                                data-checkout-place-cta={placeOrderCta.key}
                                data-checkout-payment-ready={
                                  paymentUiReady ? "true" : "false"
                                }
                                className="!h-auto min-h-10 w-full !whitespace-normal break-words !rounded-xl border-transparent bg-black !px-5 py-3 text-center text-sm leading-snug text-white shadow-none ring-0 hover:border-transparent hover:bg-black/90 hover:shadow-none focus-visible:border-transparent focus-visible:bg-black/90 focus-visible:ring-white/40 sm:text-base"
                                disabled={
                                  !legacySharedPalletPaymentAllowed ||
                                  !paymentUiReady ||
                                  isSubmitting ||
                                  zoneLoading ||
                                  isStripeConfirming ||
                                  isFinalizingReservation ||
                                  !ageConfirmed ||
                                  !termsAccepted ||
                                  !authReady ||
                                  displayTotal == null ||
                                  (isUsConditional && !usConditionalAck)
                                }
                                onClick={handlePlaceReservation}
                              >
                                {placeOrderCta.key === "processing"
                                  ? t("checkout.processing")
                                  : placeOrderCta.key === "payNow"
                                    ? t("checkout.payNow")
                                    : placeOrderCta.key ===
                                        "usConditionalButton"
                                      ? t("checkout.usConditionalButton")
                                      : placeOrderCta.needsAmount
                                        ? t(
                                            "checkout.placeReservationWithPayment",
                                            {
                                              amount: formatChargedAmount(
                                                displayTotal ?? 0,
                                              ),
                                            },
                                          )
                                        : t("checkout.placeReservation")}
                              </Button>
                              {fillPostalCtaHint ? (
                                <p
                                  className="text-sm text-muted-foreground"
                                  data-testid="checkout-fill-postal-hint"
                                >
                                  {fillPostalCtaHint}
                                </p>
                              ) : null}
                            </div>
                          </>
                        )}
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
    </>
  );
}

export function CheckoutClient({
  platformOpen = false,
  directBoxCheckoutEnabled = false,
  directBoxAvailability,
  dualOfferCompareSurfaceAllowed = false,
}: {
  platformOpen?: boolean;
  directBoxCheckoutEnabled?: boolean;
  directBoxAvailability?: DirectBoxUiAvailability;
  dualOfferCompareSurfaceAllowed?: boolean;
}) {
  return (
    <Suspense
      fallback={
      <div className="max-w-4xl mx-auto p-6 pt-top-spacing">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded mb-4"></div>
          <div className="h-4 bg-gray-200 rounded mb-2"></div>
          <div className="h-4 bg-gray-200 rounded"></div>
        </div>
      </div>
      }
    >
      <CheckoutContent
        platformOpen={platformOpen}
        directBoxCheckoutEnabled={directBoxCheckoutEnabled}
        directBoxAvailability={directBoxAvailability}
        dualOfferCompareSurfaceAllowed={dualOfferCompareSurfaceAllowed}
      />
      {/* merge modal portal host is inside CheckoutContent */}
    </Suspense>
  );
}
