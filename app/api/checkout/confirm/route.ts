import { NextResponse } from "next/server";
import { shipToCheckoutResponse } from "@/lib/checkout/ship-to-gate";
import { CartService } from "@/src/lib/cart-service";
import { supabaseServer, getCurrentUser } from "@/lib/supabase-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { determineZones } from "@/lib/zone-matching";
import {
  findOrCreatePalletForRegion,
  resolveShippingRegionForCart,
  updatePickupProducerForPallet,
  type CartLine,
} from "@/lib/pallet-auto-management";
import { isB2BHost } from "@/lib/b2b-site";
import {
  checkDirtyWineCartLines,
  dirtyWineAvailabilityErrorMessage,
  normalizeCartWineId,
} from "@/lib/b2b/dirtywine-cart-availability";
import { B2B_PRODUCER_ORDERS_ENABLED } from "@/lib/b2b/flags";
import { headers } from "next/headers";
import {
  awardPointsForOwnOrder,
  awardPointsForInviteSecondOrder,
  checkPalletMilestone,
  awardPointsForPalletMilestone,
  getBaseIPForBottles,
  normalizeMembershipLevel,
} from "@/lib/membership/points-engine";
import {
  awardPactPointsForInviteFirstOrder,
  awardPactPointsForOwnOrder,
  getRedeemableBalance,
  redeemPactPoints,
} from "@/lib/membership/pact-points-engine";
import {
  allocatePactRedemptionPoints,
  calculateBoostAwareMaxRedemption,
} from "@/lib/membership/pact-points-redemption-math";
import type { CartItem } from "@/lib/shopify/types";
import type { CartItem as SixBottleCartItem } from "@/lib/checkout-validation";
import {
  applyFoundingMemberDoubleIP,
  checkAndGrantFoundingMember,
} from "@/lib/membership/founding-member";
import {
  applyProgressionBuffs,
  checkAndAwardProgressionRewards,
} from "@/lib/membership/progression-rewards";
import { checkAndMintMilestoneVouchers } from "@/lib/membership/milestone-vouchers";
import { tryActivateReferralOnFirstOrder } from "@/lib/referral/activate-referral-on-first-order";
import { stripe } from "@/lib/stripe";
import { legalSnapshotFromStripeMetadata } from "@/lib/legal/age-check";
import {
  meetsAgeRequirement,
  resolveMarketAgeMinimum,
} from "@/lib/age-limits";
import { resolvePaymentMethodDetailsFromId } from "@/lib/stripe/resolve-payment-method-details";
import { resolveAndChargeCheckoutShipping } from "@/lib/checkout/resolve-checkout-shipping";
import {
  computeReservationChargeDeadlineIso,
  formatSharedPalletChargeDeadline,
} from "@/lib/checkout/shared-pallet-deadline";
import { isPalletBasedReservation } from "@/lib/commerce/is-pallet-based-reservation";
import { getContributionAssumptions } from "@/lib/contribution-assumptions";
import { fetchExchangeRateToSekStrict } from "@/lib/exchange-rate-strict";
import {
  allocatePoolByWeights,
  buildReservationItemEconomicsRows,
  type OutboundEconomicsInput,
  type WineEconomicsFields,
} from "@/lib/reservation-economics-snapshot";
import {
  createOrGetOutboundFreightQuote,
  PACT_OUTBOUND_SELECTED_SURCHARGE_CODES,
} from "@/lib/outbound-freight-quotes";
import { maybeLogOutboundShippingQuoteFailed } from "@/lib/analytics/shipping-quote-failed";
import {
  CHECKOUT_UNSUPPORTED_COUNTRY_USER_MESSAGE,
  US_CHARGE_BLOCKED_REASON,
  US_CONDITIONAL_TERMS_VERSION,
  getCountryMarketMode,
  isSupportedCheckoutCountry,
  isValidUsStateCode,
  normalizeProfileCountry,
} from "@/lib/countries";
import {
  legacyMarketModeFromResolved,
  resolveMarketForCountry,
} from "@/lib/market/resolve-market";
import { assertClientMarketDropIdAllowed } from "@/lib/market/resolve-market-drop";
import { resolveOrCreateMarketDropIdForCheckout } from "@/lib/market/get-or-create-market-drop";
import { resolveActiveGeoZoneForUser } from "@/lib/market/resolve-active-geo-zone";
import { logUserEventServer } from "@/lib/analytics/log-user-event-server";
import { emitCheckoutCompletedOnce } from "@/lib/analytics/emit-checkout-completed";
import { normalizeClientAnalyticsSessionId } from "@/lib/auth/auth-flow-cookies";
import { readVisitorIdentityFromCookies } from "@/lib/analytics/visitor-identity-server";
import {
  buildReservationSuccessResponse,
  findRecentDuplicateReservation,
  findReservationByIdempotencyKey,
  findReservationByPaymentIntentId,
  findReservationBySetupIntentId,
  isUniqueViolation,
  parseIdempotencyKey,
} from "@/lib/checkout/reservation-idempotency";
import {
  parseFirstTouchPayload,
  type FirstTouch,
} from "@/lib/analytics/visitor-identity";
import { type AuthorizedFulfillmentPlan } from "@/lib/commerce/fulfillment-channel-pipeline";
import { parseFulfillmentChannel } from "@/lib/commerce/fulfillment-channel";
import { gateDirectBoxCheckoutRequest } from "@/lib/commerce/fulfillment-channel-server-gates";
import { assertDirectBoxConfirmIntentBinding } from "@/lib/commerce/direct-box-payment-contract";
import {
  buildDirectBoxReservationInsertPatch,
  isDirectBoxSchemaUnreadyError,
  isMissingSchemaColumnError,
  resolveCheckoutGroupPalletAssignment,
} from "@/lib/commerce/direct-box-reservation-persistence";
import { getOrCreateStripeCustomer } from "@/lib/stripe/customer";
import { validatePromoDiscountCode } from "@/lib/promo-discount-validate";
import { markExitDiscountRedeemed } from "@/lib/exit-discount/validate";
import type { PromoDiscountCartItem } from "@/lib/discount-codes";
import {
  amountsWithinTolerance,
  computeExpectedAmountOre,
} from "@/lib/checkout/expected-amount";
import {
  directBoxEconomicsSourcesFromCart,
  sumDirectBoxCartMoney,
} from "@/lib/commerce/direct-box-cart-subtotal";

type ProducerGroup = {
  producerId: string;
  lines: CartItem[];
  subtotalSek: number;
};

function sumLineAmountsSek(lines: readonly CartItem[]): number {
  return lines.reduce((sum, line) => {
    const v = parseFloat(String(line.cost.totalAmount.amount));
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);
}

function cartLinesToEconomicsSources(lines: readonly CartItem[]) {
  return lines.map((line) => ({
    merchandiseId: String(line.merchandise.id),
    quantity: Number(line.quantity) || 0,
    lineTotalSek: parseFloat(String(line.cost.totalAmount.amount)) || 0,
  }));
}

/** Catalog lines for shared_pallet; marked-up lines for direct_box. */
function economicsSourcesForChannel(
  lines: readonly CartItem[],
  channel: string | null | undefined,
) {
  if (channel === "direct_box") {
    return directBoxEconomicsSourcesFromCart(lines);
  }
  return cartLinesToEconomicsSources(lines);
}

/** Merchandise subtotal for a producer group (catalog or direct markup). */
function groupMerchandiseSubtotalSek(
  lines: readonly CartItem[],
  channel: string | null | undefined,
): number {
  if (channel === "direct_box") {
    return sumDirectBoxCartMoney(lines).subtotalSek;
  }
  return sumLineAmountsSek(lines);
}

async function loadWineEconomicsByIds(
  wineIds: string[],
): Promise<Map<string, WineEconomicsFields>> {
  const map = new Map<string, WineEconomicsFields>();
  const ids = [...new Set(wineIds.filter(Boolean))];
  if (ids.length === 0) return map;
  const { data, error } = await getSupabaseAdmin()
    .from("wines")
    .select(
      "id, cost_amount, cost_currency, exchange_rate, alcohol_tax_cents, price_includes_vat",
    )
    .in("id", ids);
  if (error) {
    console.error("[CHECKOUT] Failed to load wine economics for snapshot:", error);
    return map;
  }
  for (const row of data ?? []) {
    const id = String((row as { id: string }).id);
    map.set(id, row as WineEconomicsFields);
  }
  return map;
}

/**
 * Allocate a discount pool in öre across producer groups.
 * Weight = each group's merchandise subtotal; denominator = sum(subtotals) + shipping (SEK → öre).
 * Each share is floored; remainder öre goes to the group with the largest subtotal (ties → lowest index).
 */
function splitDiscountPoolOreByCheckoutWeights(
  subtotalsSek: readonly number[],
  shippingSek: number,
  poolOre: number,
): number[] {
  const n = subtotalsSek.length;
  if (n === 0) return [];
  const grossOre = subtotalsSek.map((s) =>
    Math.max(0, Math.round((Number.isFinite(s) ? s : 0) * 100)),
  );
  const sumSub = subtotalsSek.reduce(
    (a, b) => a + (Number.isFinite(b) ? b : 0),
    0,
  );
  const ship = Number.isFinite(shippingSek) ? shippingSek : 0;
  const checkoutOre = Math.round((sumSub + ship) * 100);
  if (poolOre <= 0 || checkoutOre <= 0) return grossOre.map(() => 0);

  const floors = grossOre.map((g) => Math.floor((poolOre * g) / checkoutOre));
  const remainder = poolOre - floors.reduce((a, b) => a + b, 0);
  let idxMax = 0;
  for (let i = 1; i < n; i++) {
    if (grossOre[i] > grossOre[idxMax]) idxMax = i;
  }
  const out = [...floors];
  out[idxMax] += remainder;
  return out;
}

export async function POST(request: Request) {
  const shipBlock = shipToCheckoutResponse(request);
  if (shipBlock) return shipBlock;

  let voucherApplied = false;
  let voucherDiscountCents = 0;
  let pactPointsRedeemed = 0;
  let pactPointsRedeemedCents = 0;
  let promoDiscountCodeId: string | null = null;
  let promoDiscountAmountSek = 0;
  let promoCodeApplied: string | null = null;
  let promoIsTestkop = false;
  let exitDiscountId: string | null = null;

  try {
    console.log("=== CHECKOUT CONFIRM START ===");

    // Handle both JSON and form data
    let body;
    const contentType = request.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      body = await request.json();
    } else {
      // Handle form data
      const formData = await request.formData();
      const voucherCodeField = formData.get("voucher_code");
      const promoCodeField = formData.get("promo_code");
      const promoDiscountCodeIdField = formData.get("discount_code_id");
      const pactPointsRedeemField = formData.get("pact_points_redeem");
      const stripeIntentIdField = formData.get("stripe_intent_id");
      const stripeIntentTypeField = formData.get("stripe_intent_type");
      const marketDropIdField = formData.get("market_drop_id");
      const visitorIdField = formData.get("visitor_id");
      const sessionIdField = formData.get("session_id");
      const firstTouchField = formData.get("first_touch");
      const internalField = formData.get("internal");
      body = {
        address: {
          fullName: formData.get("fullName"),
          email: formData.get("email"),
          phone: formData.get("phone"),
          street: formData.get("street"),
          postcode: formData.get("postcode"),
          city: formData.get("city"),
          countryCode: formData.get("countryCode"),
          regionCode: formData.get("regionCode"),
        },
        selectedDeliveryZoneId: formData.get("selectedDeliveryZoneId"),
        selectedPalletId: formData.get("selectedPalletId"),
        fulfillment_channel: formData.get("fulfillment_channel"),
        shareBottles: formData.get("shareBottles"),
        voucher_code:
          typeof voucherCodeField === "string" ? voucherCodeField : undefined,
        promo_code:
          typeof promoCodeField === "string" ? promoCodeField : undefined,
        discount_code_id:
          typeof promoDiscountCodeIdField === "string"
            ? promoDiscountCodeIdField
            : undefined,
        pact_points_redeem:
          typeof pactPointsRedeemField === "string"
            ? Number(pactPointsRedeemField)
            : pactPointsRedeemField instanceof File
              ? undefined
              : pactPointsRedeemField != null
                ? Number(String(pactPointsRedeemField))
                : undefined,
        stripe_intent_id:
          typeof stripeIntentIdField === "string" ? stripeIntentIdField : undefined,
        stripe_intent_type:
          typeof stripeIntentTypeField === "string"
            ? stripeIntentTypeField
            : undefined,
        payment_method:
          typeof formData.get("payment_method") === "string"
            ? (formData.get("payment_method") as string)
            : undefined,
        market_drop_id:
          typeof marketDropIdField === "string" && marketDropIdField.trim()
            ? marketDropIdField.trim()
            : undefined,
        visitor_id:
          typeof visitorIdField === "string" ? visitorIdField : undefined,
        session_id:
          typeof sessionIdField === "string" ? sessionIdField : undefined,
        first_touch:
          typeof firstTouchField === "string" ? firstTouchField : undefined,
        internal:
          typeof internalField === "string"
            ? internalField === "true" || internalField === "1"
            : undefined,
        idempotency_key:
          typeof formData.get("idempotency_key") === "string"
            ? (formData.get("idempotency_key") as string)
            : undefined,
        // paymentMethodId removed - using new payment flow
      };
    }

    console.log("Checkout confirm body:", body);

    // M9 / H11: same visitor_id + session_id for reservation row and events.
    // Rule: body first, then cookie (never invent a new id here).
    const fromCookiesEarly = await readVisitorIdentityFromCookies();
    const visitorIdRawEarly =
      typeof body.visitor_id === "string" ? body.visitor_id.trim() : "";
    const resolvedVisitorId =
      (visitorIdRawEarly || fromCookiesEarly.visitorId || "").trim().slice(0, 128) ||
      null;
    const sessionIdRawEarly =
      typeof body.session_id === "string" ? body.session_id.trim() : "";
    // Strict client sid only (`session_<ms>_<alnum>`) — never server_* / junk.
    const resolvedAnalyticsSessionId =
      normalizeClientAnalyticsSessionId(sessionIdRawEarly);

    const requestHost =
      request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (isB2BHost(requestHost) && !B2B_PRODUCER_ORDERS_ENABLED) {
      const cartForProducerGate = await CartService.getCart();
      if (
        (cartForProducerGate?.lines ?? []).some(
          (line) => line.source === "producer",
        )
      ) {
        return NextResponse.json(
          { error: "producer_orders_paused" },
          { status: 403 },
        );
      }
    }

    const { address } = body;

    if (!address) {
      console.error("Missing address in request body");
      return NextResponse.json(
        { error: "Missing address information" },
        { status: 400 },
      );
    }

    type Addr = typeof address & { regionCode?: unknown; region?: unknown };
    const addr = address as Addr;
    const rcForm =
      typeof addr.regionCode === "string"
        ? addr.regionCode.trim().toUpperCase()
        : typeof addr.region === "string"
          ? addr.region.trim().toUpperCase()
          : "";
    if (rcForm.length === 2) {
      (address as { regionCode: string }).regionCode = rcForm;
    }

    const rawCountryCode =
      typeof address.countryCode === "string" ? address.countryCode.trim() : "";
    const normalizedCountry = normalizeProfileCountry(rawCountryCode);
    if (!normalizedCountry || getCountryMarketMode(normalizedCountry) === "unsupported") {
      return NextResponse.json(
        { error: CHECKOUT_UNSUPPORTED_COUNTRY_USER_MESSAGE },
        { status: 422 },
      );
    }
    if (
      getCountryMarketMode(normalizedCountry) === "normal_checkout" &&
      !isSupportedCheckoutCountry(normalizedCountry)
    ) {
      return NextResponse.json(
        { error: CHECKOUT_UNSUPPORTED_COUNTRY_USER_MESSAGE },
        { status: 422 },
      );
    }
    address.countryCode = normalizedCountry;

    // Get current user to ensure we have an email address
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const activeCheckout = await resolveActiveGeoZoneForUser(user.id);
    if (normalizedCountry !== activeCheckout.countryCode) {
      return NextResponse.json(
        {
          error:
            "Delivery country does not match your active shopping zone. Switch wine zone or update delivery details.",
        },
        { status: 400 },
      );
    }

    // Ensure we have an email address - use authenticated user's email as fallback
    if (!address.email || address.email.trim() === "") {
      address.email = user.email;
      console.log("📧 Using authenticated user email as fallback:", user.email);
    }

    // Get current cart
    const cart = await CartService.getCart();
    if (!cart || cart.totalQuantity === 0) {
      console.error("Cart is empty");
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    // Early direct_box gate (after cart+country) — fail closed before address/pallet work.
    // Enables wired POST confirm negatives; shared_pallet path unchanged.
    let authorizedFulfillment: AuthorizedFulfillmentPlan | null = null;
    const clientFulfillmentChannelRaw =
      typeof body.fulfillment_channel === "string"
        ? body.fulfillment_channel
        : typeof body.fulfillmentChannel === "string"
          ? body.fulfillmentChannel
          : null;
    const clientFulfillmentChannel = parseFulfillmentChannel(
      clientFulfillmentChannelRaw,
    );
    if (clientFulfillmentChannel === "direct_box") {
      const auth = await gateDirectBoxCheckoutRequest({
        clientChannelRaw: clientFulfillmentChannelRaw,
        selectedPalletId:
          typeof body.selectedPalletId === "string"
            ? body.selectedPalletId
            : null,
        countryCode:
          typeof address.countryCode === "string" ? address.countryCode : null,
        bottleCount: (cart.lines || []).reduce(
          (s: number, l: { quantity?: number }) => s + (Number(l.quantity) || 0),
          0,
        ),
        productSubtotalSek:
          parseFloat(String(cart.cost?.totalAmount?.amount ?? "0")) || 0,
      });
      if (!auth.ok) {
        return NextResponse.json(
          { error: auth.message, code: auth.errorCode },
          { status: auth.httpStatus },
        );
      }
      authorizedFulfillment = auth.plan;
      // Reject deferred SetupIntent early (before address/pallet work).
      if (body?.stripe_intent_type === "setup_intent") {
        return NextResponse.json(
          {
            error:
              "direct_box confirm rejects setup_intent (pallet deferred-charge pipeline)",
            code: "direct_box_rejects_deferred_setup",
          },
          { status: 400 },
        );
      }
    }

    const sbAdminEarly = getSupabaseAdmin();
    const idempotencyKey = parseIdempotencyKey(
      body && typeof body === "object" && "idempotency_key" in body
        ? (body as { idempotency_key?: unknown }).idempotency_key
        : undefined,
    );

    // Layer 2: same idempotency_key → return existing (no second insert / no second event).
    if (idempotencyKey) {
      const byKey = await findReservationByIdempotencyKey(
        sbAdminEarly,
        idempotencyKey,
      );
      if (byKey) {
        console.warn("[duplicate-reservation-blocked]", {
          reason: "idempotency_key",
          reservation_id: byKey.id,
          idempotency_key: idempotencyKey,
          user_id: user.id,
        });
        return NextResponse.json(buildReservationSuccessResponse(byKey));
      }
    }

    // Layer 3: same user + cart within 60s → return existing.
    const recentDup = await findRecentDuplicateReservation(sbAdminEarly, {
      userId: user.id,
      cartId: cart.id,
      windowSeconds: 60,
    });
    if (recentDup) {
      console.warn("[duplicate-reservation-blocked]", {
        reason: "recent_same_cart",
        reservation_id: recentDup.id,
        cart_id: cart.id,
        user_id: user.id,
        idempotency_key: idempotencyKey,
      });
      return NextResponse.json(buildReservationSuccessResponse(recentDup));
    }

    console.log("Processing cart:", cart);

    // Optional: share bottles payload (friends + allocations per cart line)
    let sharePayload: null | {
      friendIds: string[];
      allocations: Record<string, Record<string, number>>;
    } = null;

    if (body?.shareBottles) {
      try {
        const raw =
          typeof body.shareBottles === "string"
            ? body.shareBottles
            : String(body.shareBottles);
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.friendIds) && parsed.allocations) {
          sharePayload = {
            friendIds: parsed.friendIds,
            allocations: parsed.allocations,
          };
        }
      } catch (e) {
        console.warn("[Checkout API] Ignoring invalid shareBottles payload");
        sharePayload = null;
      }
    }

    // SERVER-SIDE VALIDATION: cart minimum (B2C ≥6 total; B2B qty ≥1 per line)
    const minimumChannel = isB2BHost(requestHost) ? "b2b" : "b2c";
    console.log(
      "🔍 [Checkout API] Validating cart minimum...",
      minimumChannel,
    );
    const { validateSixBottleRule } = await import("@/lib/checkout-validation");
    const validation = await validateSixBottleRule(
      cart.lines as unknown as SixBottleCartItem[],
      { channel: minimumChannel },
    );

    if (!validation.isValid) {
      console.error(
        "❌ [Checkout API] Cart minimum validation failed:",
        validation.errors,
      );
      return NextResponse.json(
        {
          error:
            minimumChannel === "b2b"
              ? "Each order line must have at least 1 bottle"
              : "Order must contain at least 6 bottles (any wines)",
          validationErrors: validation.errors,
          producerValidations: validation.producerValidations,
          requiredQuantity: validation.requiredQuantity,
          neededTotal: validation.neededTotal,
          channel: validation.channel,
        },
        { status: 400 },
      );
    }
    console.log("✅ [Checkout API] Cart minimum validation passed");

    const sb = await supabaseServer();
    const sbAdmin = getSupabaseAdmin();

    if (minimumChannel === "b2b") {
      const dirtyWineIssues = await checkDirtyWineCartLines(
        sbAdmin,
        (cart.lines || []).map((line) => ({
          wineId: normalizeCartWineId(String(line.merchandise?.id ?? "")),
          quantity: Number(line.quantity) || 0,
        })),
      );
      if (dirtyWineIssues.length > 0) {
        return NextResponse.json(
          {
            error: dirtyWineAvailabilityErrorMessage(dirtyWineIssues[0]!),
            code: "dirtywine_unavailable",
            dirtyWineIssues,
          },
          { status: 409 },
        );
      }
    }

    const resolvedMarketConfirm = await resolveMarketForCountry({
      countryCode: activeCheckout.countryCode,
      regionCode: activeCheckout.regionCode,
    });
    const profileCityForMarketDrop =
      (typeof activeCheckout.city === "string" && activeCheckout.city.trim()
        ? activeCheckout.city.trim()
        : null) ||
      (typeof address.city === "string" && address.city.trim()
        ? address.city.trim()
        : null);
    const legacyMarketCompare = getCountryMarketMode(address.countryCode);
    if (
      legacyMarketModeFromResolved(resolvedMarketConfirm) !== legacyMarketCompare
    ) {
      console.warn("[checkout/confirm] Market resolver vs legacy mismatch", {
        countryCode: address.countryCode,
        legacy: legacyMarketCompare,
        derived: legacyMarketModeFromResolved(resolvedMarketConfirm),
        resolvedMarket: resolvedMarketConfirm,
      });
    }

    // Check if we're on B2B site (dirtywine.se)
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const isB2BSite = isB2BHost(host);

    if (
      !isB2BSite &&
      !resolvedMarketConfirm.isCheckoutEligible &&
      !resolvedMarketConfirm.isConditionalReservationEligible
    ) {
      return NextResponse.json(
        {
          error:
            resolvedMarketConfirm.reason?.trim() ||
            CHECKOUT_UNSUPPORTED_COUNTRY_USER_MESSAGE,
        },
        { status: 422 },
      );
    }

    // Separate producer and warehouse items (only on B2B sites)
    // On B2C sites (pactwines.com), all items are treated as producer items
    const producerItems = isB2BSite ? (cart.lines || []).filter(
      (line: any) => line.source === "producer" || !line.source
    ) : (cart.lines || []);
    const warehouseItems = isB2BSite ? (cart.lines || []).filter(
      (line: any) => line.source === "warehouse"
    ) : [];
    const hasProducerItems = isB2BSite ? producerItems.length > 0 : cart.lines.length > 0;
    const hasWarehouseItems = isB2BSite && warehouseItems.length > 0;

    // Get payment method type (only for warehouse orders on B2B sites)
    const paymentMethodType = isB2BSite ? ((body.paymentMethodType as "card" | "invoice") || "card") : "card";

    // Producer grouping: B2B keeps single-producer validation; B2C can split checkout by producer.
    let producerIdForReservation: string | null = null;
    const producerGroupsForB2C: ProducerGroup[] = [];
    const wineProducerByWineId = new Map<string, string>();

    if (hasProducerItems) {
      const producerWineIds = Array.from(
        new Set(
          producerItems.map((l) => String(l?.merchandise?.id)).filter(Boolean),
        ),
      );

      const { data: cartWines, error: cartWinesError } = await sbAdmin
        .from("wines")
        .select("id, producer_id")
        .in("id", producerWineIds);

      if (cartWinesError) {
        console.error("[Checkout API] Failed to fetch wines for cart:", cartWinesError);
        return NextResponse.json(
          { error: "Failed to validate cart items" },
          { status: 500 },
        );
      }

      for (const w of cartWines || []) {
        const wid = w?.id != null ? String(w.id) : "";
        const pid = w?.producer_id != null ? String(w.producer_id) : "";
        if (wid && pid) wineProducerByWineId.set(wid, pid);
      }

      const uniqueProducerIds = Array.from(new Set(wineProducerByWineId.values()));

      if (isB2BSite) {
        if (uniqueProducerIds.length !== 1) {
          return NextResponse.json(
            {
              error:
                "Producer orders must contain wines from a single producer (producer approval required).",
            },
            { status: 400 },
          );
        }
        producerIdForReservation = uniqueProducerIds[0] ?? null;
      } else {
        if (uniqueProducerIds.length === 0) {
          return NextResponse.json(
            { error: "Cart wines must be linked to a producer" },
            { status: 400 },
          );
        }
        const sortedProducerIds = [...uniqueProducerIds].sort((a, b) =>
          a.localeCompare(b),
        );
        for (const producerId of sortedProducerIds) {
          const lines = producerItems.filter(
            (line) => wineProducerByWineId.get(String(line.merchandise.id)) === producerId,
          );
          if (lines.length === 0) continue;
          producerGroupsForB2C.push({
            producerId,
            lines,
            subtotalSek: sumLineAmountsSek(lines),
          });
        }
        if (producerGroupsForB2C.length === 0) {
          return NextResponse.json(
            { error: "Failed to group cart by producer" },
            { status: 400 },
          );
        }
        producerIdForReservation = producerGroupsForB2C[0]?.producerId ?? null;
      }
    }

    const b2cProducerCheckout =
      !isB2BSite && hasProducerItems && producerGroupsForB2C.length > 0;

    const usConditionalCheckout =
      !isB2BSite &&
      resolvedMarketConfirm.checkoutMode === "conditional_reservation" &&
      resolvedMarketConfirm.isConditionalReservationEligible;

    // Get current user if authenticated
    const currentUser = await getCurrentUser();
    console.log("Current user:", currentUser?.id || "Anonymous");

    // Determine pickup and delivery zones before persisting address / reservation
    console.log("Determining zones based on cart items and delivery address");
    let preferredDeliveryZoneId: string | null = null;
    if (currentUser?.id) {
      const activeGeo = await resolveActiveGeoZoneForUser(currentUser.id);
      preferredDeliveryZoneId = activeGeo.defaultDeliveryZoneId;
    }
    const zones = await determineZones(
      cart.lines,
      {
        postcode: address.postcode,
        city: address.city,
        countryCode: address.countryCode,
      },
      { preferredDeliveryZoneId },
    );

    console.log("Zones determined:", zones);

    if (zones.noDeliveryZone?.error === "UNSUPPORTED_COUNTRY") {
      return NextResponse.json(
        { error: CHECKOUT_UNSUPPORTED_COUNTRY_USER_MESSAGE },
        { status: 422 },
      );
    }

    if (usConditionalCheckout) {
      if (zones.noDeliveryZone?.error === "NO_DELIVERY_ZONE") {
        return NextResponse.json(
          {
            error:
              zones.noDeliveryZone.message?.trim() ||
              "No pallet is available for this conditional reservation.",
          },
          { status: 400 },
        );
      }
    } else if (!zones.deliveryZoneId) {
      // direct_box ships Sweden-wide (UPS) — no pallet delivery-zone match required.
      // shared_pallet still hard-requires a matched zone (Budbee/Instabee last-mile).
      if (authorizedFulfillment?.channel !== "direct_box") {
        return NextResponse.json(
          {
            error:
              zones.noDeliveryZone?.message?.trim() ||
              "No delivery zone matches your address.",
          },
          { status: 400 },
        );
      }
    }

    // Save customer address
    console.log("Saving customer address:", address);
    const { data: savedAddress, error: addressError } = await sb
      .from("user_addresses")
      .insert({
        user_id: currentUser?.id || null,
        full_name: address.fullName,
        email: address.email,
        phone: address.phone,
        address_street: address.street,
        address_postcode: address.postcode,
        address_city: address.city,
        country_code: address.countryCode,
      })
      .select()
      .single();

    if (addressError) {
      console.error("Failed to save address:", addressError);
      return NextResponse.json(
        { error: "Failed to save address" },
        { status: 500 },
      );
    }

    console.log("Address saved:", savedAddress);

    // Use selected delivery zone if provided
    let finalDeliveryZoneId = zones.deliveryZoneId;
    if (body.selectedDeliveryZoneId) {
      finalDeliveryZoneId = body.selectedDeliveryZoneId;
      console.log("Using selected delivery zone:", finalDeliveryZoneId);
    }

    // Pallet: shipping-region automation first, then legacy zone-pair match.
    // direct_box already authorized above — never auto-assign a pallet.
    let palletId: string | null = null;
    let reservationShippingRegionId: string | null = null;

    if (authorizedFulfillment?.channel === "direct_box") {
      palletId = null;
      console.log(
        "[Checkout API] direct_box authorized — skipping pallet assignment",
      );
    } else if (body.selectedPalletId) {
      palletId = body.selectedPalletId;
      console.log("Using selected pallet:", palletId);
    } else {
      const regionResult = await resolveShippingRegionForCart(
        cart.lines as CartLine[],
      );
      if (
        regionResult.shippingRegionId &&
        finalDeliveryZoneId &&
        !regionResult.hasMultipleRegions
      ) {
        const { palletId: regionPalletId, created } =
          await findOrCreatePalletForRegion(
            regionResult.shippingRegionId,
            finalDeliveryZoneId,
          );
        palletId = regionPalletId;
        reservationShippingRegionId = regionResult.shippingRegionId;
        console.log(
          "Using shipping-region pallet:",
          palletId,
          created ? "(created)" : "(existing)",
        );
      } else if (zones.pickupZoneId && finalDeliveryZoneId) {
        const { data: matchingPallets, error: palletsError } = await sbAdmin
          .from("pallets")
          .select("id")
          .eq("pickup_zone_id", zones.pickupZoneId)
          .eq("delivery_zone_id", finalDeliveryZoneId)
          .limit(1);

        if (!palletsError && matchingPallets && matchingPallets.length > 0) {
          palletId = matchingPallets[0].id as string;
          console.log("Found matching zone-pair pallet:", palletId);
        }
      }
    }

    if (usConditionalCheckout && palletId) {
      const { data: palletGeo, error: palletGeoErr } = await sbAdmin
        .from("pallets")
        .select("delivery_zone_id, pickup_zone_id")
        .eq("id", palletId)
        .maybeSingle();
      if (palletGeoErr) {
        console.error("[CHECKOUT] US conditional pallet load:", palletGeoErr);
      }
      const dzRaw = (palletGeo as { delivery_zone_id?: unknown } | null)
        ?.delivery_zone_id;
      const pzRaw = (palletGeo as { pickup_zone_id?: unknown } | null)
        ?.pickup_zone_id;
      const dzId =
        typeof dzRaw === "string" && dzRaw.trim() !== "" ? dzRaw.trim() : null;
      const pzId =
        typeof pzRaw === "string" && pzRaw.trim() !== "" ? pzRaw.trim() : null;
      if (dzId) finalDeliveryZoneId = dzId;
      if (pzId && !zones.pickupZoneId) zones.pickupZoneId = pzId;
      if (!finalDeliveryZoneId?.trim()) {
        return NextResponse.json(
          {
            error:
              "Selected pallet is missing a delivery zone; cannot place reservation.",
          },
          { status: 400 },
        );
      }
    }

    const clientMarketDropIdRaw =
      body && typeof body === "object" && "market_drop_id" in body
        ? (body as { market_drop_id?: unknown }).market_drop_id
        : undefined;
    const clientMarketDropId =
      typeof clientMarketDropIdRaw === "string" && clientMarketDropIdRaw.trim()
        ? clientMarketDropIdRaw.trim()
        : null;

    let serverMarketDropIdSingle: string | null = null;
    if (!isB2BSite && palletId) {
      serverMarketDropIdSingle = await resolveOrCreateMarketDropIdForCheckout({
        sourcePalletId: palletId,
        resolvedMarket: resolvedMarketConfirm,
        usConditionalCheckout,
        profileCity: profileCityForMarketDrop,
      });
      if (usConditionalCheckout && !serverMarketDropIdSingle) {
        return NextResponse.json(
          {
            error:
              "No market drop is available for this US location. Check your state or try again later.",
          },
          { status: 400 },
        );
      }
      const mdAssert = assertClientMarketDropIdAllowed({
        clientMarketDropId,
        serverMarketDropId: serverMarketDropIdSingle,
      });
      if (!mdAssert.ok) {
        return NextResponse.json({ error: mdAssert.message }, { status: 400 });
      }
    }

    // Extract discount inputs early so we can validate Stripe intent amounts server-side.
    const voucherCodeRaw =
      body && typeof body === "object" && "voucher_code" in body
        ? (body as { voucher_code?: unknown }).voucher_code
        : undefined;
    const voucher_code =
      typeof voucherCodeRaw === "string" && voucherCodeRaw.trim() !== ""
        ? voucherCodeRaw.trim()
        : undefined;

    const promoCodeRaw =
      body && typeof body === "object" && "promo_code" in body
        ? (body as { promo_code?: unknown }).promo_code
        : undefined;
    const promo_code =
      typeof promoCodeRaw === "string" && promoCodeRaw.trim() !== ""
        ? promoCodeRaw.trim()
        : undefined;

    const pactPointsRedeemRaw =
      body && typeof body === "object" && "pact_points_redeem" in body
        ? (body as { pact_points_redeem?: unknown }).pact_points_redeem
        : undefined;
    const pact_points_redeem =
      typeof pactPointsRedeemRaw === "number"
        ? pactPointsRedeemRaw
        : typeof pactPointsRedeemRaw === "string"
          ? Number(pactPointsRedeemRaw)
          : 0;

    // If voucher_code is present, validate/apply it before amount validation.
    // TODO: extend voucher ledger / use_discount_code to attribute redemption across all
    // order_reservations in checkout_group_id (today RPC is cart-total only; no reservation id).
    // Skip legacy voucher when a checkout promo code is applied (mutually exclusive).
    if (voucher_code && user?.id && !promo_code) {
      try {
        // List-price subtotal (pre member / early-bird) for voucher eligibility — matches milestone mint comment.
        const { data: listPriceRows, error: listPriceError } = await sbAdmin
          .from("cart_items")
          .select("quantity, wines ( base_price_cents )")
          .eq("cart_id", cart.id);

        let listPriceTotalCents = 0;
        if (!listPriceError && listPriceRows?.length) {
          for (const row of listPriceRows) {
            const winesUnknown = row.wines as unknown;
            const wine = Array.isArray(winesUnknown)
              ? (winesUnknown[0] as { base_price_cents: number | null } | undefined)
              : (winesUnknown as { base_price_cents: number | null } | null);
            const unit = wine?.base_price_cents;
            if (typeof unit === "number" && unit > 0) {
              listPriceTotalCents += unit * row.quantity;
            }
          }
        }
        if (listPriceTotalCents <= 0) {
          listPriceTotalCents = Math.round(
            parseFloat(String(cart.cost.totalAmount.amount)) * 100,
          );
        }

        const { data: rpcData, error: rpcError } = await sbAdmin.rpc(
          "use_discount_code",
          {
            p_code: voucher_code,
            p_user_id: user.id,
            p_order_amount_cents: listPriceTotalCents,
          },
        );

        if (rpcError) {
          console.error("[Checkout API] use_discount_code RPC error:", rpcError);
        } else {
          const rows = Array.isArray(rpcData)
            ? rpcData
            : rpcData != null
              ? [rpcData]
              : [];
          const row = rows[0] as
            | {
                success?: boolean;
                discount_amount_cents?: number;
                error_message?: string | null;
              }
            | undefined;

          if (row?.success === true) {
            voucherApplied = true;
            voucherDiscountCents = Number(row.discount_amount_cents) || 0;
            console.log(
              "[Checkout API] Voucher applied, discount cents:",
              voucherDiscountCents,
            );
          } else if (row && row.success === false && row.error_message) {
            console.log("[Checkout API] Voucher not applied:", row.error_message);
          }
        }
      } catch (voucherErr) {
        console.error("[Checkout API] use_discount_code failed:", voucherErr);
      }
    }

    // Phase 2.2.A: Attach Stripe intent to reservation (or deferred payment link)
    const stripe_intent_id =
      body && typeof body === "object" && "stripe_intent_id" in body
        ? (body as { stripe_intent_id?: unknown }).stripe_intent_id
        : undefined;
    const stripe_intent_type =
      body && typeof body === "object" && "stripe_intent_type" in body
        ? (body as { stripe_intent_type?: unknown }).stripe_intent_type
        : undefined;
    const paymentMethodHint =
      body && typeof body === "object" && "payment_method" in body
        ? (body as { payment_method?: unknown }).payment_method
        : undefined;

    // Deferred payment-link checkout is retired; open platform still uses Stripe
    // (SetupIntent / PaymentIntent) after mid-checkout OTP.
    if (paymentMethodHint === "deferred_link") {
      return NextResponse.json(
        {
          error:
            "Card payment is required. Deferred payment links are no longer available.",
        },
        { status: 400 },
      );
    }

    const deferredLinkCheckout = false;

    const intentId =
      typeof stripe_intent_id === "string" && stripe_intent_id.trim() !== ""
        ? stripe_intent_id.trim()
        : null;
    const intentType =
      stripe_intent_type === "setup_intent" || stripe_intent_type === "payment_intent"
        ? stripe_intent_type
        : null;

    // direct_box must never enter pallet deferred SetupIntent pipeline.
    if (
      authorizedFulfillment?.channel === "direct_box" &&
      intentType === "setup_intent"
    ) {
      return NextResponse.json(
        {
          error:
            "direct_box confirm rejects setup_intent (pallet deferred-charge pipeline)",
          code: "direct_box_rejects_deferred_setup",
        },
        { status: 400 },
      );
    }

    if (!deferredLinkCheckout && (!intentId || !intentType)) {
      return NextResponse.json(
        { error: "Missing stripe_intent_id or stripe_intent_type" },
        { status: 400 },
      );
    }

    if (!deferredLinkCheckout && !stripe) {
      console.error("[Checkout API] Stripe not configured");
      return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
    }

    // Ensure profiles row exists (required for order_reservations FK)
    if (user?.id) {
      const { error: profileUpsertErr } = await sbAdmin.from("profiles").upsert(
        {
          id: user.id,
          email: user.email ?? address.email ?? null,
        },
        { onConflict: "id" },
      );
      if (profileUpsertErr) {
        console.error("[Checkout API] profiles upsert failed:", profileUpsertErr);
        return NextResponse.json(
          { error: "Failed to prepare user profile" },
          { status: 500 },
        );
      }
    }

    let profileRegionUpper: string | null = null;
    if (usConditionalCheckout) {
      if (deferredLinkCheckout) {
        return NextResponse.json(
          {
            error:
              "US conditional reservations require card verification.",
          },
          { status: 400 },
        );
      }
      if (intentType !== "setup_intent") {
        return NextResponse.json(
          {
            error:
              "US conditional reservations require card verification only (SetupIntent).",
          },
          { status: 400 },
        );
      }
      if (!user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const ru =
        typeof (address as { regionCode?: string }).regionCode === "string"
          ? (address as { regionCode: string }).regionCode.trim().toUpperCase()
          : "";
      if (!isValidUsStateCode(ru)) {
        return NextResponse.json(
          {
            error:
              "Add a valid US state to your delivery details before completing checkout.",
          },
          { status: 400 },
        );
      }
      if (
        activeCheckout.regionCode &&
        activeCheckout.regionCode.trim().toUpperCase() !== ru
      ) {
        return NextResponse.json(
          {
            error:
              "US state on your delivery address must match your active wine zone.",
          },
          { status: 400 },
        );
      }
      profileRegionUpper = ru;
    }

    // ------------------------------------------------------------
    // Server-side amount validation (never trust client totals)
    // ------------------------------------------------------------
    // Shared with /api/checkout/payment-intent via computeExpectedAmountOre.
    // direct_box uses the already mode-scoped authorize plan fee — never
    // re-resolve via shared-pallet/`pact` (legacy 99 SEK) rates.
    let shippingSek = 0;
    try {
      if (authorizedFulfillment?.channel === "direct_box") {
        shippingSek = authorizedFulfillment.shippingSek;
      } else if (palletId) {
        const { data: palletRow, error: palletErr } = await sbAdmin
          .from("pallets")
          .select("id, name, cost_cents, bottle_capacity, last_mile_cost_cents_per_bottle")
          .eq("id", palletId)
          .maybeSingle();
        if (palletErr) throw palletErr;
        if (palletRow) {
          const bottleCount = (cart.lines || []).reduce(
            (sum, l) => sum + (Number(l.quantity) || 0),
            0,
          );
          const subtotalSek =
            parseFloat(String(cart.cost.totalAmount.amount)) || 0;
          const charge = await resolveAndChargeCheckoutShipping({
            bottleCount,
            productSubtotalSek: subtotalSek,
            deliveryCountry: address.countryCode,
            activeZoneCountry: activeCheckout.countryCode,
            fulfillmentMode: "shared_pallet",
            pallet: palletRow,
          });
          shippingSek = charge.shippingSek;
        }
      }
    } catch (shipErr) {
      console.error("[Checkout API] Failed to compute shipping for amount validation:", shipErr);
      return NextResponse.json(
        { error: "Failed to compute shipping" },
        { status: 500 },
      );
    }

    // Compute boost-aware PACT points discount (SEK) using current cart lines.
    let pactPointsSekOff = 0;
    try {
      if (currentUser?.id && Number.isFinite(pact_points_redeem) && pact_points_redeem > 0) {
        const lineAmount = (line: CartItem) =>
          parseFloat(String(line.cost.totalAmount.amount)) || 0;
        const isBoosted = (line: CartItem) =>
          line.merchandise.product.producerBoostActive === true;

        const boostedLineTotal = cart.lines
          .filter(isBoosted)
          .reduce((sum, line) => sum + lineAmount(line), 0);
        const nonBoostedLineTotal = cart.lines
          .filter((line) => !isBoosted(line))
          .reduce((sum, line) => sum + lineAmount(line), 0);

        const availablePoints = await getRedeemableBalance(currentUser.id);
        const { maxPoints: maxRedeemable } = calculateBoostAwareMaxRedemption(
          boostedLineTotal,
          nonBoostedLineTotal,
          availablePoints,
        );
        const requested = Math.floor(pact_points_redeem);
        const toRedeem = Math.min(requested, maxRedeemable);
        if (toRedeem > 0) {
          const alloc = allocatePactRedemptionPoints(
            toRedeem,
            boostedLineTotal,
            nonBoostedLineTotal,
          );
          pactPointsSekOff = alloc.sekDiscount;
        }
      }
    } catch (pactCalcErr) {
      console.error("[Checkout API] Failed to compute PACT points discount:", pactCalcErr);
      return NextResponse.json(
        { error: "Failed to compute PACT Points discount" },
        { status: 500 },
      );
    }

    const voucherSekOff = (Number(voucherDiscountCents) || 0) / 100;
    const subtotalSek = parseFloat(String(cart.cost.totalAmount.amount)) || 0;

    // Admin promo codes (promo_discount_codes) — validate after shipping is known.
    // Exit codes: wine-only base (no shipping), stacking/email/first-order via exitContext.
    if (promo_code && user?.id) {
      const promoItems: PromoDiscountCartItem[] = (cart.lines || []).map(
        (line) => {
          const qty = Number(line.quantity) || 0;
          const lineTotal =
            parseFloat(String(line.cost.totalAmount.amount)) || 0;
          const unit_price = qty > 0 ? lineTotal / qty : 0;
          return {
            wine_id: String(line.merchandise.id),
            quantity: qty,
            unit_price,
          };
        },
      );
      // Promo % / fixed SEK base is wine (subtotal) only — never include shipping.
      // Exit path still recomputes eligible wine lines inside validate.
      const promoCartValue = Math.max(0, subtotalSek);
      // Buyer email: prefer address (what was typed in checkout) so email-locked
      // guest codes match the delivery field; fall back to session email.
      const promoBuyerEmail =
        (typeof address.email === "string" && address.email.trim()) ||
        user.email ||
        null;
      let promoLocale: "sv" | "en" = "sv";
      try {
        const h = await headers();
        const cookieHeader = h.get("cookie") ?? "";
        const m = cookieHeader.match(/(?:^|;\s*)pact_locale=(en|sv)(?:;|$)/);
        if (m?.[1] === "en" || m?.[1] === "sv") promoLocale = m[1];
      } catch {
        /* keep sv */
      }
      const promoResult = await validatePromoDiscountCode({
        sb: sbAdmin,
        userId: user.id,
        userEmail: promoBuyerEmail,
        locale: promoLocale,
        code: promo_code,
        cart_value_sek: promoCartValue,
        items: promoItems,
        exitContext: {
          cart,
          voucherSek: voucherSekOff,
          pactPointsRedeem: pact_points_redeem,
          palletId,
          fulfillmentChannel: authorizedFulfillment?.channel ?? null,
        },
      });
      if (!promoResult.ok) {
        return NextResponse.json({ error: promoResult.error }, { status: 400 });
      }
      promoDiscountCodeId = promoResult.discount_code_id;
      promoDiscountAmountSek = promoResult.discount_amount_sek;
      promoCodeApplied = promoResult.code;
      promoIsTestkop = promoResult.purpose === "testkop";
      exitDiscountId = promoResult.exit_discount_id ?? null;
      console.log("[Checkout API] Promo applied:", {
        code: promoCodeApplied,
        purpose: promoResult.purpose,
        is_exit_discount: promoResult.is_exit_discount === true,
        discount_amount_sek: promoDiscountAmountSek,
      });
    }

    let expectedAmountOre: number;
    let amountComponents: Awaited<
      ReturnType<typeof computeExpectedAmountOre>
    >["components"];
    try {
      let directSubtotalOverride: number | null = null;
      if (authorizedFulfillment?.channel === "direct_box") {
        directSubtotalOverride = sumDirectBoxCartMoney(
          cart.lines || [],
        ).subtotalSek;
      }
      const computed = await computeExpectedAmountOre({
        userId: currentUser?.id ?? user?.id ?? "",
        cartId: cart.id,
        shippingSek,
        voucherSek: voucherSekOff,
        pactPointsSek: pactPointsSekOff,
        promoSek: promoDiscountAmountSek,
        displayMultiplier: 1,
        cart,
        subtotalOverrideSek: directSubtotalOverride,
      });
      expectedAmountOre = computed.amountOre;
      amountComponents = computed.components;
    } catch (amtErr) {
      console.error("[Checkout API] Failed to compute expected amount:", amtErr);
      return NextResponse.json(
        { error: "Failed to compute order total" },
        { status: 500 },
      );
    }

    const expectedFinalSek = amountComponents.finalMajor;

    if (expectedAmountOre <= 0) {
      return NextResponse.json(
        { error: "Order total cannot be zero" },
        { status: 400 },
      );
    }

    let stripePaymentMethodId: string | null = null;

    // Phase 2 shadow economics: freeze contribution inputs at reservation create
    // (same lifecycle moment bottles enter PALLET_FILL_STATUSES).
    const contributionAssumptions = getContributionAssumptions();
    const wineEconomicsById = await loadWineEconomicsByIds(
      (cart.lines || []).map((l) => String(l.merchandise.id)),
    );
    const contributionRateMap: Record<string, number> = {};
    for (const wine of wineEconomicsById.values()) {
      const cur = String(wine.cost_currency || "SEK").toUpperCase();
      if (cur === "SEK" || contributionRateMap[cur] != null) continue;
      if (
        wine.exchange_rate != null &&
        Number.isFinite(Number(wine.exchange_rate)) &&
        Number(wine.exchange_rate) > 0
      ) {
        contributionRateMap[cur] = Number(wine.exchange_rate);
        continue;
      }
      const live = await fetchExchangeRateToSekStrict(cur);
      if (live?.rate) contributionRateMap[cur] = live.rate;
    }
    const checkoutBottleCount = (cart.lines || []).reduce(
      (sum, l) => sum + (Number(l.quantity) || 0),
      0,
    );
    const shippingGrossCentsTotal = Math.max(0, Math.round(shippingSek * 100));
    const paymentFeeFixedTotal = contributionAssumptions.stripeFeeFixedCents;

    let reservationLegalExtra: {
      age_verified_at: string;
      age_verified_dob: string;
      age_verification_method: string;
      terms_version: string;
      terms_accepted_at: string;
    } | null = null;

    if (!deferredLinkCheckout) {
    let stripeIntentMetadata: Record<string, string | undefined> | null = null;

    if (intentType === "setup_intent") {
      const setupIntent = await stripe!.setupIntents.retrieve(intentId!);
      stripeIntentMetadata = setupIntent.metadata ?? {};
      console.log("[Checkout API] Retrieved SetupIntent:", {
        id: setupIntent.id,
        status: setupIntent.status,
        payment_method: setupIntent.payment_method,
      });

      if (setupIntent.status !== "succeeded") {
        return NextResponse.json(
          { error: "SetupIntent not succeeded" },
          { status: 400 },
        );
      }

      const expectedFromStripeRaw =
        setupIntent.metadata && typeof setupIntent.metadata.expected_amount_ore === "string"
          ? Number(setupIntent.metadata.expected_amount_ore)
          : NaN;
      if (!Number.isFinite(expectedFromStripeRaw)) {
        return NextResponse.json(
          { error: "SetupIntent missing expected_amount_ore metadata" },
          { status: 400 },
        );
      }
      if (!amountsWithinTolerance(expectedAmountOre, expectedFromStripeRaw)) {
        console.error("[amount-mismatch]", {
          expected: expectedAmountOre,
          fromMetadata: expectedFromStripeRaw,
          components: amountComponents,
        });
        return NextResponse.json(
          { error: "Amount mismatch" },
          { status: 400 },
        );
      }

      const paymentMethodId =
        typeof setupIntent.payment_method === "string"
          ? setupIntent.payment_method
          : null;
      if (!paymentMethodId) {
        return NextResponse.json(
          { error: "SetupIntent missing payment_method" },
          { status: 400 },
        );
      }

      if (usConditionalCheckout) {
        const m = setupIntent.metadata ?? {};
        if (
          m.reservation_mode !== "conditional" ||
          m.market_code !== "US" ||
          m.country_code !== "US" ||
          m.conditional_ack_confirmed !== "true" ||
          m.terms_version !== US_CONDITIONAL_TERMS_VERSION
        ) {
          return NextResponse.json(
            { error: "Invalid or incomplete US conditional payment setup." },
            { status: 400 },
          );
        }
        const metaRegion =
          typeof m.region === "string" ? m.region.trim().toUpperCase() : "";
        if (
          !profileRegionUpper ||
          metaRegion !== profileRegionUpper
        ) {
          return NextResponse.json(
            {
              error:
                "US state on your delivery details does not match card verification. Update delivery details and try again.",
            },
            { status: 400 },
          );
        }
      }

      stripePaymentMethodId = paymentMethodId;
    } else {
      if (usConditionalCheckout) {
        return NextResponse.json(
          {
            error:
              "US conditional reservations cannot use immediate card charges.",
          },
          { status: 400 },
        );
      }
      const paymentIntent = await stripe!.paymentIntents.retrieve(intentId!);
      stripeIntentMetadata = paymentIntent.metadata ?? {};
      console.log("[Checkout API] Retrieved PaymentIntent:", {
        id: paymentIntent.id,
        status: paymentIntent.status,
        payment_method: paymentIntent.payment_method,
      });

      if (paymentIntent.status !== "succeeded") {
        return NextResponse.json(
          { error: "PaymentIntent not succeeded" },
          { status: 400 },
        );
      }

      const stripeAmountOre = Number(paymentIntent.amount) || 0;

      // direct_box: bind server quote + owner/cart/customer; reject tampering.
      if (authorizedFulfillment?.channel === "direct_box") {
        const clientClaimedAmountOre =
          body &&
          typeof body === "object" &&
          "expected_amount_ore" in body &&
          typeof (body as { expected_amount_ore?: unknown }).expected_amount_ore ===
            "number"
            ? (body as { expected_amount_ore: number }).expected_amount_ore
            : body &&
                typeof body === "object" &&
                "total_sek" in body &&
                typeof (body as { total_sek?: unknown }).total_sek === "number"
              ? Math.round(
                  Number((body as { total_sek: number }).total_sek) * 100,
                )
              : null;
        const sessionUserId = String(currentUser?.id ?? user?.id ?? "");
        const expectedCustomerId = await getOrCreateStripeCustomer(sessionUserId);
        const piCustomerRaw = paymentIntent.customer;
        const piCustomerId =
          typeof piCustomerRaw === "string"
            ? piCustomerRaw
            : piCustomerRaw &&
                typeof piCustomerRaw === "object" &&
                "id" in piCustomerRaw
              ? String((piCustomerRaw as { id: string }).id)
              : null;
        const bind = assertDirectBoxConfirmIntentBinding({
          intentType,
          paymentIntentAmountOre: stripeAmountOre,
          serverExpectedAmountOre: expectedAmountOre,
          paymentIntentMetadata: stripeIntentMetadata,
          paymentIntentCustomerId: piCustomerId,
          sessionUserId,
          serverCartId: cart.id,
          expectedStripeCustomerId: expectedCustomerId,
          clientChannelRaw: clientFulfillmentChannelRaw,
          clientClaimedAmountOre,
        });
        if (!bind.ok) {
          console.error("[direct_box confirm binding rejected]", bind);
          return NextResponse.json(
            { error: bind.message, code: bind.code },
            { status: 400 },
          );
        }
      } else if (!amountsWithinTolerance(expectedAmountOre, stripeAmountOre)) {
        console.error("[amount-mismatch]", {
          expected: expectedAmountOre,
          fromMetadata: stripeAmountOre,
          components: amountComponents,
        });
        return NextResponse.json(
          { error: "Amount mismatch" },
          { status: 400 },
        );
      }

      const paymentMethodId =
        typeof paymentIntent.payment_method === "string"
          ? paymentIntent.payment_method
          : null;
      if (!paymentMethodId) {
        return NextResponse.json(
          { error: "PaymentIntent missing payment_method" },
          { status: 400 },
        );
      }
      stripePaymentMethodId = paymentMethodId;
    }

    if (!usConditionalCheckout) {
      const reservationLegalSnapshot = legalSnapshotFromStripeMetadata(
        stripeIntentMetadata,
      );
      if (!reservationLegalSnapshot) {
        return NextResponse.json(
          {
            error:
              "Missing age or terms verification on payment setup. Refresh checkout and try again.",
          },
          { status: 400 },
        );
      }
      reservationLegalExtra = reservationLegalSnapshot;
    }

    const requiredAge = resolveMarketAgeMinimum({
      countryCode: resolvedMarketConfirm.countryCode || address.countryCode,
      ageMinimum: resolvedMarketConfirm.ageMinimum,
    });
    const verifiedDob = stripeIntentMetadata?.age_verified_dob;
    if (
      typeof verifiedDob !== "string" ||
      !meetsAgeRequirement(verifiedDob, requiredAge)
    ) {
      return NextResponse.json(
        { error: "age_requirement_not_met" },
        { status: 403 },
      );
    }
    } // end !deferredLinkCheckout

    // Same Stripe intent already attached → idempotent replay.
    // Runs AFTER retrieve + binding/amount/legal checks so retries cannot skip them.
    if (!deferredLinkCheckout && intentId && intentType) {
      const byIntent =
        intentType === "payment_intent"
          ? await findReservationByPaymentIntentId(sbAdmin, intentId)
          : await findReservationBySetupIntentId(sbAdmin, intentId);
      if (byIntent) {
        console.warn("[duplicate-reservation-blocked]", {
          reason:
            intentType === "payment_intent"
              ? "payment_intent_id"
              : "setup_intent_id",
          reservation_id: byIntent.id,
          intent_id: intentId,
          user_id: user.id,
        });
        return NextResponse.json(buildReservationSuccessResponse(byIntent));
      }
    }

    // Resolve PM details early for direct_box so payment_intent_id can bind at INSERT
    // for early find-by-PI replay (migration 323 allows siblings to share the same PI).
    let directInsertPaymentDetails: {
      payment_method_type: string | null;
      payment_method_brand: string | null;
      payment_method_last4: string | null;
    } | null = null;
    if (
      authorizedFulfillment?.channel === "direct_box" &&
      intentType === "payment_intent" &&
      intentId &&
      stripePaymentMethodId
    ) {
      directInsertPaymentDetails = await resolvePaymentMethodDetailsFromId(
        stripePaymentMethodId,
      );
    }

    const checkoutGroupId = b2cProducerCheckout ? crypto.randomUUID() : null;
    const outboundCheckoutGroupId = checkoutGroupId ?? crypto.randomUUID();

    // Phase 2C: freeze outbound carrier estimate once per checkout (idempotent).
    // Customer shipping revenue remains separate (linehaul + legacy last-mile charge).
    let outboundQuoteResult: Awaited<
      ReturnType<typeof createOrGetOutboundFreightQuote>
    >;
    let outboundQuoteThrew = false;
    const outboundPostalRaw =
      typeof address.postcode === "string" && address.postcode.trim()
        ? address.postcode
        : typeof (address as { postalCode?: string }).postalCode === "string"
          ? (address as { postalCode: string }).postalCode
          : typeof (address as { zip?: string }).zip === "string"
            ? (address as { zip: string }).zip
            : null;
    const outboundAttemptId = idempotencyKey
      ? `outbound:${idempotencyKey}`
      : `outbound-group:${outboundCheckoutGroupId}`;
    try {
      outboundQuoteResult = await createOrGetOutboundFreightQuote({
        checkoutGroupId: outboundCheckoutGroupId,
        idempotencyKey: outboundAttemptId,
        destinationCountry: String(address.countryCode || "SE"),
        destinationPostalCode: outboundPostalRaw,
        bottleCount: checkoutBottleCount,
        // Internal Instabee age-check cost (DIGITAL_ID, 5 SEK/parcel). Does not
        // change customer-facing shipping revenue or checkout UI.
        selectedSurchargeCodes: [...PACT_OUTBOUND_SELECTED_SURCHARGE_CODES],
      });
    } catch (outboundErr) {
      outboundQuoteThrew = true;
      console.error("[CHECKOUT] Outbound freight quote failed:", outboundErr);
      outboundQuoteResult = {
        quoteId: null,
        breakdown: {
          currency: "SEK",
          parcelCount: 0,
          actualWeightKg: null,
          volumetricWeightKg: null,
          roundedVolumetricWeightKg: null,
          chargeableWeightKg: null,
          baseAmountCents: null,
          weightIncrementAmountCents: null,
          components: [],
          totalAmountCents: null,
          canCalculate: false,
          incompleteReasons: ["Outbound quote creation failed"],
        },
        catalogue: null,
        packaging: null,
        economicallyUsable: false,
        effectiveTotalCents: null,
      };
    }

    // Analytics: Instabee/Budbee outbound not usable — emit even when checkout
    // continues with configured customer shipping (no UI/price change).
    // cart_value = expectedFinalSek (same as reservation_completed).
    const outboundFallbackUsed =
      outboundQuoteThrew || !outboundQuoteResult.economicallyUsable;
    void maybeLogOutboundShippingQuoteFailed({
      result: outboundQuoteResult,
      threw: outboundQuoteThrew,
      fallbackUsed: outboundFallbackUsed,
      postalRaw: outboundPostalRaw,
      cartValue: expectedFinalSek,
      deliveryType:
        authorizedFulfillment?.channel === "direct_box"
          ? "direct_box"
          : "shared_pallet",
      checkoutGroupId: outboundCheckoutGroupId,
      userId: user.id,
      visitorId: resolvedVisitorId,
      sessionId: resolvedAnalyticsSessionId,
    }).catch((analyticsErr) => {
      console.error(
        "[CHECKOUT] shipping_quote_failed analytics:",
        analyticsErr,
      );
    });

    const outboundGroupShares = (() => {
      if (!outboundQuoteResult.economicallyUsable) return null;
      if (b2cProducerCheckout) {
        const weights = producerGroupsForB2C.map((g) =>
          g.lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0),
        );
        return allocatePoolByWeights(
          outboundQuoteResult.effectiveTotalCents ?? 0,
          weights,
        );
      }
      return [outboundQuoteResult.effectiveTotalCents ?? 0];
    })();

    const buildOutboundEconomics = (
      groupIndex: number,
    ): OutboundEconomicsInput => {
      if (
        outboundQuoteResult.economicallyUsable &&
        outboundQuoteResult.quoteId &&
        outboundGroupShares
      ) {
        return {
          mode: "quote",
          allocatedOutboundCostCents: outboundGroupShares[groupIndex] ?? 0,
          quoteId: outboundQuoteResult.quoteId,
          providerCode: outboundQuoteResult.catalogue?.providerCode ?? "INSTABEE",
          serviceName:
            outboundQuoteResult.catalogue?.serviceName ??
            "Budbee Light Home Delivery – Sweden",
        };
      }
      return {
        mode: "incomplete",
        reason:
          outboundQuoteResult.breakdown.incompleteReasons.join("; ") ||
          "Outbound freight incomplete",
        quoteId: outboundQuoteResult.quoteId,
      };
    };

    const rollbackCheckoutGroup = async () => {
      if (!checkoutGroupId) return;
      const { error: delErr } = await sbAdmin
        .from("order_reservations")
        .delete()
        .eq("checkout_group_id", checkoutGroupId);
      if (delErr) {
        console.error("[CHECKOUT] Failed to roll back checkout group:", delErr);
      }
    };

    type CreatedReservationRow = {
      id: string;
      producerId: string;
      palletId: string | null;
      amountSek: number;
      bottleCount: number;
    };

    let reservation: { id: string };
    let createdReservations: CreatedReservationRow[] = [];
    let reservationIdsForPayment: string[] = [];

    // TODO(before first US charge): legal/logistics must confirm allowed state, license, carrier,
    // adult signature, tax/duties, and terms — not implemented here.
    const usReservationExtra = usConditionalCheckout
      ? {
          status: "conditional_pending" as const,
          market_code: "US",
          country_code: "US",
          region: profileRegionUpper ?? undefined,
          is_conditional: true,
          charge_blocked_reason: US_CHARGE_BLOCKED_REASON,
          payment_method_type: "card" as const,
        }
      : { status: "pending_producer_approval" as const };

    // Per purchase, not per pallet. Same ISO is stored on the row and emailed.
    const reservationChargeDeadlineAt =
      intentType === "setup_intent"
        ? computeReservationChargeDeadlineIso(new Date())
        : null;

    if (b2cProducerCheckout) {
      const voucherPoolOre = Math.round(Number(voucherDiscountCents) || 0);
      const pactPoolOre = Math.round(pactPointsSekOff * 100);
      const promoPoolOre = Math.round(promoDiscountAmountSek * 100);
      // direct_box: weight discounts by marked-up merchandise (same as charged).
      const channelForMoney = authorizedFulfillment?.channel ?? null;
      const groupMerchandiseSubtotals = producerGroupsForB2C.map((g) =>
        groupMerchandiseSubtotalSek(g.lines, channelForMoney),
      );
      const subtotals = groupMerchandiseSubtotals;
      const voucherOrePerGroup = splitDiscountPoolOreByCheckoutWeights(
        subtotals,
        shippingSek,
        voucherPoolOre,
      );
      const pactOrePerGroup = splitDiscountPoolOreByCheckoutWeights(
        subtotals,
        shippingSek,
        pactPoolOre,
      );
      const promoOrePerGroup = splitDiscountPoolOreByCheckoutWeights(
        subtotals,
        shippingSek,
        promoPoolOre,
      );

      for (let gi = 0; gi < producerGroupsForB2C.length; gi++) {
        const group = producerGroupsForB2C[gi]!;
        let sharedGroupPalletId: string | null = null;
        let sharedGroupShippingRegionId: string | null = null;

        // Shared-pallet path only — direct_box must never re-bind via selectedPalletId
        // or findOrCreatePalletForRegion (HIGH1).
        if (authorizedFulfillment?.channel !== "direct_box") {
          if (body.selectedPalletId && typeof body.selectedPalletId === "string") {
            sharedGroupPalletId = body.selectedPalletId;
          } else {
            const regionResult = await resolveShippingRegionForCart(
              group.lines as CartLine[],
            );
            if (
              regionResult.shippingRegionId &&
              finalDeliveryZoneId &&
              !regionResult.hasMultipleRegions
            ) {
              const { palletId: regionPalletId } =
                await findOrCreatePalletForRegion(
                  regionResult.shippingRegionId,
                  finalDeliveryZoneId,
                );
              sharedGroupPalletId = regionPalletId;
              sharedGroupShippingRegionId = regionResult.shippingRegionId;
            } else {
              sharedGroupPalletId = palletId;
              sharedGroupShippingRegionId = reservationShippingRegionId;
            }
          }
        }

        const groupAssign = resolveCheckoutGroupPalletAssignment({
          channel: authorizedFulfillment?.channel ?? "shared_pallet",
          bodySelectedPalletId:
            typeof body.selectedPalletId === "string"
              ? body.selectedPalletId
              : null,
          topLevelPalletId: palletId,
          sharedGroupPalletId,
          sharedGroupShippingRegionId,
        });
        const groupPalletId = groupAssign.pallet_id;
        const groupShippingRegionId = groupAssign.shipping_region_id;

        const groupVoucherSek = (voucherOrePerGroup[gi] ?? 0) / 100;
        const groupPactSek = (pactOrePerGroup[gi] ?? 0) / 100;
        const groupPromoSek = (promoOrePerGroup[gi] ?? 0) / 100;
        const groupMerchSek = groupMerchandiseSubtotals[gi] ?? 0;
        const amountSek = Math.max(
          0,
          groupMerchSek - groupVoucherSek - groupPactSek - groupPromoSek,
        );

        const groupMarketDropId =
          !isB2BSite && groupPalletId
            ? await resolveOrCreateMarketDropIdForCheckout({
                sourcePalletId: groupPalletId,
                resolvedMarket: resolvedMarketConfirm,
                usConditionalCheckout,
                profileCity: profileCityForMarketDrop,
              })
            : null;
        if (usConditionalCheckout && !groupMarketDropId) {
          await rollbackCheckoutGroup();
          return NextResponse.json(
            {
              error:
                "No market drop is available for this US location. Check your state or try again later.",
            },
            { status: 400 },
          );
        }

        const groupBottleCountForShip = group.lines.reduce(
          (sum, line) => sum + (Number(line.quantity) || 0),
          0,
        );
        const groupShippingShareForPersist =
          checkoutBottleCount > 0
            ? Math.round(
                (shippingGrossCentsTotal * groupBottleCountForShip) /
                  checkoutBottleCount,
              )
            : 0;

        const groupBaseInsert: Record<string, unknown> = {
          user_id: currentUser?.id || null,
          cart_id: cart.id,
          address_id: savedAddress.id,
          pickup_zone_id: zones.pickupZoneId,
          delivery_zone_id: finalDeliveryZoneId,
          pallet_id: groupPalletId,
          ...(reservationChargeDeadlineAt && groupPalletId
            ? { charge_deadline_at: reservationChargeDeadlineAt }
            : {}),
          shipping_region_id: groupShippingRegionId,
          producer_id: group.producerId,
          checkout_group_id: checkoutGroupId,
          market_drop_id: groupMarketDropId,
          discount_code_id: promoDiscountCodeId,
          discount_amount_sek: groupPromoSek,
          total_sek: amountSek,
          /** Persist charged shipping for Finance audit (öre). Does not rewrite snapshots. */
          shipping_revenue_gross_cents: groupShippingShareForPersist,
          is_test_purchase: promoIsTestkop,
          // M9: analytics session linkage (nullable; ignored if columns not migrated yet).
          ...(resolvedAnalyticsSessionId
            ? { session_id: resolvedAnalyticsSessionId }
            : {}),
          ...(resolvedVisitorId ? { visitor_id: resolvedVisitorId } : {}),
          // Only primary row carries the client idempotency key (UNIQUE).
          ...(idempotencyKey && createdReservations.length === 0
            ? { idempotency_key: idempotencyKey }
            : {}),
          ...(reservationLegalExtra ?? {}),
          ...usReservationExtra,
          ...(authorizedFulfillment?.channel === "direct_box"
            ? buildDirectBoxReservationInsertPatch({
                includeChannelColumn: true,
                // Primary binds PI at INSERT for early find-by-PI replay; siblings
                // get the same PI on attach (migration 323).
                ...(createdReservations.length === 0 &&
                intentType === "payment_intent" &&
                intentId
                  ? {
                      paymentIntentId: intentId,
                      paymentMethodId: stripePaymentMethodId,
                      paymentMethodType:
                        directInsertPaymentDetails?.payment_method_type ??
                        "card",
                      paymentMethodBrand:
                        directInsertPaymentDetails?.payment_method_brand ??
                        null,
                      paymentMethodLast4:
                        directInsertPaymentDetails?.payment_method_last4 ??
                        null,
                    }
                  : {}),
              })
            : {}),
        };

        let { data: row, error: insErr } = await sbAdmin
          .from("order_reservations")
          .insert(groupBaseInsert)
          .select("id")
          .single();

        // M9 columns may lag behind code on some envs — retry without them.
        if (
          insErr &&
          (isMissingSchemaColumnError(insErr, "session_id") ||
            isMissingSchemaColumnError(insErr, "visitor_id"))
        ) {
          const {
            session_id: _s,
            visitor_id: _v,
            ...withoutAnalyticsSession
          } = groupBaseInsert;
          ({ data: row, error: insErr } = await sbAdmin
            .from("order_reservations")
            .insert(withoutAnalyticsSession)
            .select("id")
            .single());
        }

        // Migration 277 required for direct_box — fail closed (no charge_blocked_reason fallback).
        if (
          insErr &&
          authorizedFulfillment?.channel === "direct_box" &&
          isDirectBoxSchemaUnreadyError(insErr)
        ) {
          await rollbackCheckoutGroup();
          return NextResponse.json(
            {
              error:
                "direct_box requires migration 277 (fulfillment_channel + fulfillment_dispatch_status). Schema not ready.",
              code: "direct_box_schema_unready",
            },
            { status: 503 },
          );
        }

        if (insErr || !row?.id) {
          if (
            isUniqueViolation(insErr) &&
            authorizedFulfillment?.channel === "direct_box" &&
            intentType === "payment_intent" &&
            intentId
          ) {
            await rollbackCheckoutGroup();
            const existing = await findReservationByPaymentIntentId(
              sbAdmin,
              intentId,
            );
            if (existing) {
              console.warn("[duplicate-reservation-blocked]", {
                reason: "payment_intent_id_unique_at_insert",
                reservation_id: existing.id,
                intent_id: intentId,
              });
              return NextResponse.json(
                buildReservationSuccessResponse(existing),
              );
            }
          }
          if (
            isUniqueViolation(insErr) &&
            idempotencyKey &&
            createdReservations.length === 0
          ) {
            const existing = await findReservationByIdempotencyKey(
              sbAdmin,
              idempotencyKey,
            );
            if (existing) {
              console.warn("[duplicate-reservation-blocked]", {
                reason: "idempotency_key_unique_violation",
                reservation_id: existing.id,
                idempotency_key: idempotencyKey,
              });
              await rollbackCheckoutGroup();
              return NextResponse.json(
                buildReservationSuccessResponse(existing),
              );
            }
          }
          console.error("[CHECKOUT] Reservation insert failed:", insErr);
          await rollbackCheckoutGroup();
          return NextResponse.json(
            { error: "Failed to create reservation" },
            { status: 500 },
          );
        }

        const rid = String(row.id);
        console.log(
          `[CHECKOUT] Created reservation ${rid} for producer ${group.producerId} on pallet ${groupPalletId}`,
        );

        const groupBottleCount = group.lines.reduce(
          (sum, line) => sum + (Number(line.quantity) || 0),
          0,
        );
        const groupShippingShare =
          checkoutBottleCount > 0
            ? Math.round(
                (shippingGrossCentsTotal * groupBottleCount) /
                  checkoutBottleCount,
              )
            : 0;
        const groupFixedFeeShare =
          checkoutBottleCount > 0
            ? Math.round(
                (paymentFeeFixedTotal * groupBottleCount) / checkoutBottleCount,
              )
            : 0;
        const itemRows = buildReservationItemEconomicsRows({
          reservationId: rid,
          lines: economicsSourcesForChannel(
            group.lines,
            authorizedFulfillment?.channel,
          ),
          wineById: wineEconomicsById,
          orderLevelDiscountCents: Math.round(
            (groupVoucherSek + groupPactSek + groupPromoSek) * 100,
          ),
          shippingRevenueGrossCents: groupShippingShare,
          outbound: buildOutboundEconomics(gi),
          paymentFeeFixedCents: groupFixedFeeShare,
          rateMap: contributionRateMap,
          assumptions: contributionAssumptions,
        });
        const { error: itemsInsErr } = await sb
          .from("order_reservation_items")
          .insert(itemRows);
        if (itemsInsErr) {
          console.error("[CHECKOUT] Reservation items failed:", itemsInsErr);
          await rollbackCheckoutGroup();
          return NextResponse.json(
            { error: "Failed to create reservation items" },
            { status: 500 },
          );
        }

        if (groupPalletId) {
          await updatePickupProducerForPallet(groupPalletId);
        }

        createdReservations.push({
          id: rid,
          producerId: group.producerId,
          palletId: groupPalletId,
          amountSek,
          bottleCount: group.lines.reduce(
            (sum, line) => sum + (Number(line.quantity) || 0),
            0,
          ),
        });
        reservationIdsForPayment.push(rid);
      }

      // Invariant (direct_box): sum(total_sek) + shipping == charged PI amount.
      // Log only — money is already captured; do not fail the order.
      if (authorizedFulfillment?.channel === "direct_box") {
        const wineOre = Math.round(
          createdReservations.reduce((s, r) => s + (Number(r.amountSek) || 0), 0) *
            100,
        );
        const persistedOre = wineOre + Math.round(shippingGrossCentsTotal || 0);
        if (!amountsWithinTolerance(persistedOre, expectedAmountOre)) {
          console.error(
            "[CHECKOUT] direct_box persist/charge mismatch after insert",
            {
              persistedOre,
              expectedAmountOre,
              wineOre,
              shippingGrossCentsTotal,
              reservationIds: createdReservations.map((r) => r.id),
            },
          );
        }
      }

      reservation = { id: createdReservations[0]!.id };
    } else {
      console.log("Creating order reservation");
      const singleBaseInsert: Record<string, unknown> = {
        user_id: currentUser?.id || null,
        cart_id: cart.id,
        address_id: savedAddress.id,
        pickup_zone_id: zones.pickupZoneId,
        delivery_zone_id: finalDeliveryZoneId,
        pallet_id: palletId,
        ...(reservationChargeDeadlineAt && palletId
          ? { charge_deadline_at: reservationChargeDeadlineAt }
          : {}),
        shipping_region_id: reservationShippingRegionId,
        producer_id: producerIdForReservation,
        market_drop_id: serverMarketDropIdSingle,
        discount_code_id: promoDiscountCodeId,
        discount_amount_sek: promoDiscountAmountSek,
        total_sek: expectedFinalSek,
        /** Persist charged shipping for Finance audit (öre). Does not rewrite snapshots. */
        shipping_revenue_gross_cents: shippingGrossCentsTotal,
        is_test_purchase: promoIsTestkop,
        ...(resolvedAnalyticsSessionId
          ? { session_id: resolvedAnalyticsSessionId }
          : {}),
        ...(resolvedVisitorId ? { visitor_id: resolvedVisitorId } : {}),
        ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
        ...(reservationLegalExtra ?? {}),
        ...usReservationExtra,
        ...(authorizedFulfillment?.channel === "direct_box"
          ? buildDirectBoxReservationInsertPatch({
              includeChannelColumn: true,
              ...(intentType === "payment_intent" && intentId
                ? {
                    paymentIntentId: intentId,
                    paymentMethodId: stripePaymentMethodId,
                    paymentMethodType:
                      directInsertPaymentDetails?.payment_method_type ?? "card",
                    paymentMethodBrand:
                      directInsertPaymentDetails?.payment_method_brand ?? null,
                    paymentMethodLast4:
                      directInsertPaymentDetails?.payment_method_last4 ?? null,
                  }
                : {}),
            })
          : {}),
      };

      let { data: resRow, error: reservationError } = await sbAdmin
        .from("order_reservations")
        .insert(singleBaseInsert)
        .select("id")
        .single();

      if (
        reservationError &&
        (isMissingSchemaColumnError(reservationError, "session_id") ||
          isMissingSchemaColumnError(reservationError, "visitor_id"))
      ) {
        const {
          session_id: _s,
          visitor_id: _v,
          ...withoutAnalyticsSession
        } = singleBaseInsert;
        ({ data: resRow, error: reservationError } = await sbAdmin
          .from("order_reservations")
          .insert(withoutAnalyticsSession)
          .select("id")
          .single());
      }

      if (
        reservationError &&
        authorizedFulfillment?.channel === "direct_box" &&
        isDirectBoxSchemaUnreadyError(reservationError)
      ) {
        return NextResponse.json(
          {
            error:
              "direct_box requires migration 277 (fulfillment_channel + fulfillment_dispatch_status). Schema not ready.",
            code: "direct_box_schema_unready",
          },
          { status: 503 },
        );
      }

      if (reservationError || !resRow?.id) {
        if (
          isUniqueViolation(reservationError) &&
          authorizedFulfillment?.channel === "direct_box" &&
          intentType === "payment_intent" &&
          intentId
        ) {
          const existing = await findReservationByPaymentIntentId(
            sbAdmin,
            intentId,
          );
          if (existing) {
            console.warn("[duplicate-reservation-blocked]", {
              reason: "payment_intent_id_unique_at_insert",
              reservation_id: existing.id,
              intent_id: intentId,
            });
            return NextResponse.json(buildReservationSuccessResponse(existing));
          }
        }
        if (isUniqueViolation(reservationError) && idempotencyKey) {
          const existing = await findReservationByIdempotencyKey(
            sbAdmin,
            idempotencyKey,
          );
          if (existing) {
            console.warn("[duplicate-reservation-blocked]", {
              reason: "idempotency_key_unique_violation",
              reservation_id: existing.id,
              idempotency_key: idempotencyKey,
            });
            return NextResponse.json(buildReservationSuccessResponse(existing));
          }
        }
        console.error("Failed to create reservation:", reservationError);
        return NextResponse.json(
          { error: "Failed to create reservation" },
          { status: 500 },
        );
      }

      reservation = { id: String(resRow.id) };
      reservationIdsForPayment = [reservation.id];
      console.log("Reservation created:", reservation);
    }

    // Record promo code use (must succeed with reservation or roll back).
    if (promoDiscountCodeId && currentUser?.id && reservation?.id) {
      const { error: useInsErr } = await sbAdmin
        .from("promo_discount_code_uses")
        .insert({
          discount_code_id: promoDiscountCodeId,
          user_id: currentUser.id,
          reservation_id: reservation.id,
          discount_amount_sek: promoDiscountAmountSek,
        });
      if (useInsErr) {
        console.error("[Checkout API] promo use insert failed:", useInsErr);
        if (b2cProducerCheckout) {
          await rollbackCheckoutGroup();
        } else {
          await sbAdmin
            .from("order_reservations")
            .delete()
            .eq("id", reservation.id);
        }
        return NextResponse.json(
          { error: "Kunde inte registrera rabattkoden" },
          { status: 500 },
        );
      }

      if (exitDiscountId) {
        const redeemed = await markExitDiscountRedeemed({
          sb: sbAdmin,
          exitDiscountId,
        });
        if (!redeemed.ok) {
          console.error(
            "[Checkout API] exit discount redeemed_at failed:",
            redeemed.error,
          );
          if (b2cProducerCheckout) {
            await rollbackCheckoutGroup();
          } else {
            await sbAdmin
              .from("order_reservations")
              .delete()
              .eq("id", reservation.id);
          }
          return NextResponse.json(
            { error: "Kunde inte registrera rabattkoden" },
            { status: 500 },
          );
        }
      }

      // Testköp: exclude user from "clean" metrics + tag future/past user-bound events.
      if (promoIsTestkop) {
        const note = `Automatiskt via testköp-kod ${promoCodeApplied ?? ""}`.trim();
        const { error: exclErr } = await sbAdmin
          .from("admin_metrics_excluded_profiles")
          .upsert(
            {
              profile_id: currentUser.id,
              note,
              reason: "testkop",
              source_discount_code_id: promoDiscountCodeId,
            },
            { onConflict: "profile_id" },
          );
        if (exclErr) {
          console.warn(
            "[Checkout API] Failed to exclude testkop profile from metrics:",
            exclErr,
          );
        }
      }
    }

    if (checkoutGroupId && stripe && intentId && intentType) {
      try {
        const primaryMetaReservationId =
          typeof reservation?.id === "string" && reservation.id.trim()
            ? reservation.id.trim()
            : "";
        const analyticsSessionMeta = resolvedAnalyticsSessionId
          ? { analytics_session_id: resolvedAnalyticsSessionId }
          : {};
        if (intentType === "setup_intent") {
          const si = await stripe.setupIntents.retrieve(intentId);
          await stripe.setupIntents.update(intentId, {
            metadata: {
              ...(si.metadata ?? {}),
              checkout_group_id: checkoutGroupId,
              ...(primaryMetaReservationId
                ? { reservation_id: primaryMetaReservationId }
                : {}),
              ...analyticsSessionMeta,
            },
          });
        } else {
          const pi = await stripe.paymentIntents.retrieve(intentId);
          await stripe.paymentIntents.update(intentId, {
            metadata: {
              ...(pi.metadata ?? {}),
              checkout_group_id: checkoutGroupId,
              ...(primaryMetaReservationId
                ? { reservation_id: primaryMetaReservationId }
                : {}),
              ...analyticsSessionMeta,
            },
          });
        }
      } catch (metaErr) {
        console.warn("[CHECKOUT] Stripe metadata update (checkout_group_id):", metaErr);
      }
    }

    // Multi-producer B2C checkout: one reservation per producer, one Stripe intent for
    // the cart. setup_intent_id stays unique (migration 138) — attach SI only on primary.
    // payment_intent_id may be shared across the group (migration 323) so every producer
    // order reconciles to the same PI; siblings still get payment_method_id + mode + status.
    const payIds = reservationIdsForPayment.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );
    if (payIds.length === 0) {
      console.error("[Checkout API] reservationIdsForPayment empty before payment attach");
      if (b2cProducerCheckout) await rollbackCheckoutGroup();
      else if (reservation?.id) {
        await sbAdmin.from("order_reservations").delete().eq("id", reservation.id);
      }
      return NextResponse.json(
        { error: "Failed to attach payment fields" },
        { status: 500 },
      );
    }
    const [primaryReservationId, ...siblingPayIds] = payIds;

    const paymentMethodDetails = stripePaymentMethodId
      ? await resolvePaymentMethodDetailsFromId(stripePaymentMethodId)
      : {
          payment_method_type: null,
          payment_method_brand: null,
          payment_method_last4: null,
        };

    const siblingPayUpdate = deferredLinkCheckout
      ? {
          payment_method_id: null as string | null,
          payment_mode: null as string | null,
          payment_status: "pending" as const,
          status: "pending_payment" as const,
        }
      : intentType === "setup_intent"
        ? {
            payment_method_id: stripePaymentMethodId,
            payment_mode: "setup_intent" as const,
            payment_status: "pending" as const,
            ...(paymentMethodDetails.payment_method_type
              ? { payment_method_type: paymentMethodDetails.payment_method_type }
              : {}),
            ...(paymentMethodDetails.payment_method_brand
              ? { payment_method_brand: paymentMethodDetails.payment_method_brand }
              : {}),
            ...(paymentMethodDetails.payment_method_last4
              ? { payment_method_last4: paymentMethodDetails.payment_method_last4 }
              : {}),
          }
        : {
            payment_method_id: stripePaymentMethodId,
            payment_mode: "payment_intent" as const,
            payment_status: "paid" as const,
            payment_intent_id: intentId,
            payment_method_type: paymentMethodDetails.payment_method_type ?? ("card" as const),
            ...(paymentMethodDetails.payment_method_brand
              ? { payment_method_brand: paymentMethodDetails.payment_method_brand }
              : {}),
            ...(paymentMethodDetails.payment_method_last4
              ? { payment_method_last4: paymentMethodDetails.payment_method_last4 }
              : {}),
          };

    const primaryPayUpdate = deferredLinkCheckout
      ? siblingPayUpdate
      : intentType === "setup_intent"
        ? { ...siblingPayUpdate, setup_intent_id: intentId }
        : { ...siblingPayUpdate, payment_intent_id: intentId };

    if (siblingPayIds.length > 0) {
      const { error: siblingPayErr } = await sbAdmin
        .from("order_reservations")
        .update(siblingPayUpdate)
        .in("id", siblingPayIds);
      if (siblingPayErr) {
        console.error(
          "[Checkout API] Failed to update sibling reservation payment fields:",
          siblingPayErr,
        );
        if (b2cProducerCheckout) {
          await rollbackCheckoutGroup();
        } else {
          await sbAdmin.from("order_reservations").delete().eq("id", reservation.id);
        }
        return NextResponse.json(
          { error: "Failed to attach Stripe intent" },
          { status: 500 },
        );
      }
    }

    const { error: payAttachErr } = await sbAdmin
      .from("order_reservations")
      .update(primaryPayUpdate)
      .eq("id", primaryReservationId);

    if (payAttachErr) {
      console.error("[Checkout API] Failed to update reservation payment fields:", payAttachErr);
      if (b2cProducerCheckout) {
        await rollbackCheckoutGroup();
      } else {
        await sbAdmin.from("order_reservations").delete().eq("id", reservation.id);
      }
      // Race: another request attached this intent first — replay existing after rollback.
      if (isUniqueViolation(payAttachErr) && intentId && intentType) {
        const existing =
          intentType === "payment_intent"
            ? await findReservationByPaymentIntentId(sbAdmin, intentId)
            : await findReservationBySetupIntentId(sbAdmin, intentId);
        if (existing) {
          console.warn("[duplicate-reservation-blocked]", {
            reason: "stripe_intent_unique_violation",
            reservation_id: existing.id,
            intent_id: intentId,
          });
          return NextResponse.json(buildReservationSuccessResponse(existing));
        }
      }
      return NextResponse.json(
        { error: "Failed to attach Stripe intent" },
        { status: 500 },
      );
    }

    if (usConditionalCheckout && user?.id && profileRegionUpper) {
      const hdrs = await headers();
      const fwd = hdrs.get("x-forwarded-for");
      const ip =
        (typeof fwd === "string" ? fwd.split(",")[0]?.trim() : null) ||
        hdrs.get("x-real-ip") ||
        null;
      const ua = hdrs.get("user-agent") || null;
      for (const rid of reservationIdsForPayment) {
        const { error: termsErr } = await sbAdmin
          .from("market_terms_acceptances")
          .insert({
            user_id: user.id,
            market_code: "US",
            country_code: "US",
            region: profileRegionUpper,
            terms_version: US_CONDITIONAL_TERMS_VERSION,
            ip_address: ip,
            user_agent: ua,
            metadata: {
              order_reservation_id: rid,
              conditional_reservation_ack: true,
              ...(intentId ? { setup_intent_id: intentId } : {}),
            },
          });
        if (termsErr) {
          console.error("[Checkout API] market_terms_acceptances insert:", termsErr);
        }
      }
    }

    const reservationIdForWineId = (wineId: string): string => {
      if (!b2cProducerCheckout) return reservation.id;
      const pid = wineProducerByWineId.get(wineId);
      if (!pid) return reservation.id;
      return (
        createdReservations.find((c) => c.producerId === pid)?.id ?? reservation.id
      );
    };

    // Create reservation items (use all items, or filter by source if needed)
    if (!b2cProducerCheckout) {
      console.log("Creating reservation items");
      const itemsToAdd =
        hasWarehouseItems && !hasProducerItems
          ? warehouseItems
          : hasProducerItems && !hasWarehouseItems
            ? producerItems
            : cart.lines;

      const reservationItems = buildReservationItemEconomicsRows({
        reservationId: reservation.id,
        lines: economicsSourcesForChannel(
          itemsToAdd,
          authorizedFulfillment?.channel,
        ),
        wineById: wineEconomicsById,
        orderLevelDiscountCents: Math.round(
          (voucherSekOff + pactPointsSekOff + promoDiscountAmountSek) * 100,
        ),
        shippingRevenueGrossCents: shippingGrossCentsTotal,
        outbound: buildOutboundEconomics(0),
        paymentFeeFixedCents: paymentFeeFixedTotal,
        rateMap: contributionRateMap,
        assumptions: contributionAssumptions,
      });

      const { error: itemsError } = await sb
        .from("order_reservation_items")
        .insert(reservationItems);

      if (itemsError) {
        console.error("Failed to create reservation items:", itemsError);
        return NextResponse.json(
          { error: "Failed to create reservation items" },
          { status: 500 },
        );
      }

      console.log("Reservation items created");

      if (palletId) {
        await updatePickupProducerForPallet(palletId);
      }
    }

    // Optional: persist share allocations (assign bottles to friends you follow)
    if (sharePayload && currentUser?.id) {
      const uuidRe =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      const friendIds = (sharePayload.friendIds || [])
        .map((id) => String(id))
        .filter((id) => uuidRe.test(id) && id !== currentUser.id);

      if (friendIds.length > 0) {
        // Verify these are actually people the user follows
        const { data: followingRows, error: followingError } = await sbAdmin
          .from("followers")
          .select("following_id")
          .eq("follower_id", currentUser.id)
          .in("following_id", friendIds);

        if (followingError) {
          console.error("[Checkout API] Failed to verify following list:", followingError);
          return NextResponse.json(
            { error: "Failed to validate share recipients" },
            { status: 500 },
          );
        }

        const allowedFriendIds = new Set(
          (followingRows || []).map((r: any) => r.following_id),
        );
        const finalFriendIds = friendIds.filter((id) => allowedFriendIds.has(id));

        if (finalFriendIds.length > 0) {
          // Map cartLineId -> { wineId, quantity }
          const cartLineById = new Map<
            string,
            { wineId: string; quantity: number }
          >();
          for (const line of cart.lines || []) {
            cartLineById.set(String(line.id), {
              wineId: String(line.merchandise.id),
              quantity: Number(line.quantity) || 0,
            });
          }

          // Validate totals per cart line
          const totalsPerLine: Record<string, number> = {};
          for (const friendId of finalFriendIds) {
            const perLine = sharePayload.allocations?.[friendId] || {};
            for (const [lineIdRaw, qtyRaw] of Object.entries(perLine)) {
              const lineId = String(lineIdRaw);
              const qty = Math.floor(Number(qtyRaw) || 0);
              if (qty <= 0) continue;
              if (!cartLineById.has(lineId)) {
                return NextResponse.json(
                  { error: "Invalid share allocation" },
                  { status: 400 },
                );
              }
              totalsPerLine[lineId] = (totalsPerLine[lineId] || 0) + qty;
            }
          }

          for (const [lineId, totalQty] of Object.entries(totalsPerLine)) {
            const line = cartLineById.get(lineId);
            if (!line || totalQty > line.quantity) {
              return NextResponse.json(
                { error: "Share allocation exceeds reserved quantity" },
                { status: 400 },
              );
            }
          }

          // Build rows
          const shareRows: Array<{
            reservation_id: string;
            from_user_id: string;
            to_user_id: string;
            wine_id: string;
            quantity: number;
          }> = [];

          for (const friendId of finalFriendIds) {
            const perLine = sharePayload.allocations?.[friendId] || {};
            for (const [lineIdRaw, qtyRaw] of Object.entries(perLine)) {
              const lineId = String(lineIdRaw);
              const qty = Math.floor(Number(qtyRaw) || 0);
              if (qty <= 0) continue;
              const line = cartLineById.get(lineId);
              if (!line) continue;
              shareRows.push({
                reservation_id: reservationIdForWineId(line.wineId),
                from_user_id: currentUser.id,
                to_user_id: friendId,
                wine_id: line.wineId,
                quantity: qty,
              });
            }
          }

          if (shareRows.length > 0) {
            const { error: shareError } = await sbAdmin
              .from("reservation_shared_items")
              .insert(shareRows);
            if (shareError) {
              console.error("[Checkout API] Failed to save share allocations:", shareError);
              return NextResponse.json(
                {
                  error: "Failed to save share allocations",
                  ...(process.env.NODE_ENV !== "production"
                    ? {
                        debug: {
                          message: shareError.message,
                          code: (shareError as any).code,
                          details: (shareError as any).details,
                          hint: (shareError as any).hint,
                        },
                      }
                    : {}),
                },
                { status: 500 },
              );
            }
          }
        }
      }
    }

    // DEPRECATED: bookings table is being phased out in favor of
    // order_reservation_items which is the single source of truth
    // for pallet fill counts. The bookings insert is disabled to
    // prevent data divergence. The admin bookings page will be
    // migrated separately. See lib/pallet-fill-count.ts for the
    // canonical fill counting logic.
    //
    // // Convert cart items to bookings (per-line pallet when B2C split by producer)
    // console.log("Converting cart items to bookings with pallet:", palletId);
    //
    // const bookings = cart.lines.map((line) => {
    //   const wid = String(line.merchandise.id);
    //   let assignPallet = palletId;
    //   if (b2cProducerCheckout) {
    //     const pid = wineProducerByWineId.get(wid);
    //     const cr = pid
    //       ? createdReservations.find((c) => c.producerId === pid)
    //       : undefined;
    //     if (cr?.palletId) assignPallet = cr.palletId;
    //   }
    //   return {
    //     user_id: currentUser?.id || null,
    //     item_id: line.merchandise.id,
    //     quantity: line.quantity,
    //     band: "market",
    //     status: "reserved",
    //     pallet_id: assignPallet,
    //   };
    // });
    //
    // const { error: bookingsError } = await sb.from("bookings").insert(bookings);
    //
    // if (bookingsError) {
    //   console.error("Failed to create bookings:", bookingsError);
    //   return NextResponse.json(
    //     { error: "Failed to create bookings" },
    //     { status: 500 },
    //   );
    // }
    //
    // console.log("Bookings created");

    // Optional: redeem PACT Points (new system). Never block checkout on failure.
    if (currentUser?.id && Number.isFinite(pact_points_redeem) && pact_points_redeem > 0) {
      try {
        const lineAmount = (line: CartItem) =>
          parseFloat(String(line.cost.totalAmount.amount)) || 0;
        const isBoosted = (line: CartItem) =>
          line.merchandise.product.producerBoostActive === true;

        const boostedLineTotal = cart.lines
          .filter(isBoosted)
          .reduce((sum, line) => sum + lineAmount(line), 0);
        const nonBoostedLineTotal = cart.lines
          .filter((line) => !isBoosted(line))
          .reduce((sum, line) => sum + lineAmount(line), 0);

        const availablePoints = await getRedeemableBalance(currentUser.id);
        const { maxPoints: maxRedeemable } = calculateBoostAwareMaxRedemption(
          boostedLineTotal,
          nonBoostedLineTotal,
          availablePoints,
        );
        const requested = Math.floor(pact_points_redeem);
        const toRedeem = Math.min(requested, maxRedeemable);

        if (toRedeem > 0) {
          const alloc = allocatePactRedemptionPoints(
            toRedeem,
            boostedLineTotal,
            nonBoostedLineTotal,
          );
          const totalPointsUsed = alloc.pointsBoosted + alloc.pointsNonBoosted;
          const totalSekDiscount = alloc.sekDiscount;

          // related_order_id uses first reservation in checkout group; TODO: persist checkout_group_id on ledger rows.
          const redeemResult = await redeemPactPoints(
            currentUser.id,
            totalPointsUsed,
            reservation.id,
            intentType === "setup_intent",
          );

          if (redeemResult.success) {
            pactPointsRedeemed = totalPointsUsed;
            pactPointsRedeemedCents = Math.round(totalSekDiscount * 100);
            voucherApplied = true;
            voucherDiscountCents += pactPointsRedeemedCents;
            console.log(
              `✅ [PACT] Redeemed ${totalPointsUsed} PACT Points (${totalSekDiscount} SEK off). New balance: ${redeemResult.newBalance}`,
            );
          } else {
            console.error("[PACT] redeemPactPoints failed", {
              user_id: currentUser.id,
              event_type: "redemption",
              order_id: reservation.id,
              error: redeemResult.error,
            });
          }
        }
      } catch (pactRedeemErr) {
        console.error("[PACT] redeem flow error:", pactRedeemErr);
      }
    }

    // Update reservation(s) with zone information
    if (zones.pickupZoneId || finalDeliveryZoneId) {
      const { error: updateError } = await sb
        .from("order_reservations")
        .update({
          pickup_zone_id: zones.pickupZoneId,
          delivery_zone_id: finalDeliveryZoneId,
        })
        .in("id", reservationIdsForPayment);

      if (updateError) {
        console.error("Failed to update reservation with zones:", updateError);
      } else {
        console.log("Reservation updated with zone information");
      }
    }

    // Create reservation tracking record(s) — unique tracking_code per reservation
    console.log("Creating reservation tracking record(s)");

    for (const rid of reservationIdsForPayment) {
      const { data: trackingCodeResult, error: trackingCodeError } = await sb.rpc(
        "generate_tracking_code",
      );
      if (trackingCodeError) {
        console.error("Failed to generate tracking code:", trackingCodeError);
      }

      const trackingCode =
        trackingCodeResult?.data || Math.random().toString().slice(2, 10);

      const { data: trackingRecord, error: trackingError } = await sb
        .from("reservation_tracking")
        .insert({
          reservation_id: rid,
          customer_email: address.email,
          customer_name: address.fullName,
          tracking_code: trackingCode,
        })
        .select()
        .single();

      if (trackingError) {
        console.error("Failed to create tracking record:", trackingError);
      } else {
        console.log("Tracking record created:", trackingRecord);
      }
    }

    // ============================================================
    // v2: PROGRESSION BUFFS & IP AWARDS
    // ============================================================

    if (currentUser) {
      try {
        console.log(
          "💎 [PROGRESSION] Processing progression buffs and IP awards for user:",
          currentUser.id,
        );

        try {
          const foundingMemberResult = await checkAndGrantFoundingMember(
            currentUser.id,
            reservation.id,
          );
          if (foundingMemberResult.granted) {
            console.log(
              `🏆 [FOUNDING] Granted Founding Member to ${currentUser.id}. Spots remaining: ${foundingMemberResult.spotsRemaining}`,
            );
          }
        } catch (fmErr) {
          console.error("[FOUNDING] checkAndGrantFoundingMember:", fmErr);
        }

        let currentLevel = "basic";
        try {
          const { data: levelRow } = await sbAdmin
            .from("user_memberships")
            .select("level")
            .eq("user_id", currentUser.id)
            .maybeSingle();
          if (levelRow?.level) {
            currentLevel = levelRow.level;
          }
        } catch (lvlErr) {
          console.error("[FOUNDING] reload membership level:", lvlErr);
        }

        // 1. Apply and mark progression buffs as used (before clearing cart)
        const buffResult = await applyProgressionBuffs(
          currentUser.id,
          reservation.id,
        );
        if (buffResult.success && buffResult.buffCount > 0) {
          console.log(
            `✅ [PROGRESSION] Applied ${buffResult.buffCount} buff(s) (${buffResult.appliedPercentage}%) to order`,
          );
        }

        // 2. Calculate total bottle count from cart
        const totalBottles = cart.lines.reduce(
          (sum, line) => sum + line.quantity,
          0,
        );
        console.log(`🍾 [PROGRESSION] Total bottles in order: ${totalBottles}`);

        const referralActivation = await tryActivateReferralOnFirstOrder({
          sb: sbAdmin,
          userId: currentUser.id,
          reservationId: reservation.id,
          totalBottles,
        });
        if (referralActivation.activated) {
          console.log(
            "✅ [REFERRAL] Activated personal-link referral (first qualifying order in window)",
          );
        }

        // 3. Award PACT Points for own order (tier multiplier handled in pact-points-engine)
        const ownOrderResult = await awardPactPointsForOwnOrder(
          currentUser.id,
          totalBottles,
          reservation.id,
          normalizeMembershipLevel(currentLevel),
        );
        if (ownOrderResult.success && ownOrderResult.pointsAwarded > 0) {
          console.log(
            `✅ [PACT] Awarded ${ownOrderResult.pointsAwarded} PACT Points. New balance: ${ownOrderResult.newBalance}`,
          );
        } else if (!ownOrderResult.success) {
          console.error("[PACT] awardPactPointsForOwnOrder failed", {
            user_id: currentUser.id,
            event_type: "own_order",
            order_id: reservation.id,
            error: ownOrderResult.error,
          });
        }

        try {
          if (normalizeMembershipLevel(currentLevel) === "founding_member") {
            const { data: fmRow, error: fmReadErr } = await sbAdmin
              .from("user_memberships")
              .select("founding_member_bottles_h1, founding_member_bottles_h2")
              .eq("user_id", currentUser.id)
              .single();
            if (fmReadErr) throw fmReadErr;
            const now = new Date();
            const isH1 = now.getMonth() < 6;
            const h1 = Number(fmRow?.founding_member_bottles_h1 ?? 0);
            const h2 = Number(fmRow?.founding_member_bottles_h2 ?? 0);
            if (isH1) {
              const { error: upErr } = await sbAdmin
                .from("user_memberships")
                .update({ founding_member_bottles_h1: h1 + totalBottles })
                .eq("user_id", currentUser.id);
              if (upErr) throw upErr;
            } else {
              const { error: upErr } = await sbAdmin
                .from("user_memberships")
                .update({ founding_member_bottles_h2: h2 + totalBottles })
                .eq("user_id", currentUser.id);
              if (upErr) throw upErr;
            }
          }
        } catch (bottleTrackErr) {
          console.error("[FOUNDING] bottle half-year counter:", bottleTrackErr);
        }

        // 5. Check if user was invited and this is their first qualifying order
        const { data: inviterInfo } = await sbAdmin
          .from("user_memberships")
          .select("invited_by")
          .eq("user_id", currentUser.id)
          .single();

        if (inviterInfo?.invited_by) {
          try {
            const qualifyingStatuses = [
              "pending_producer_approval",
              "approved",
              "partly_approved",
              "confirmed",
            ] as const;

            // Soft-archived prior orders still count (via status_before_archive).
            let priorOrdersQuery = sbAdmin
              .from("order_reservations")
              .select("id", { count: "exact", head: true })
              .eq("user_id", currentUser.id)
              .or(
                `status.in.(${qualifyingStatuses.join(",")}),and(status.eq.archived,status_before_archive.in.(${qualifyingStatuses.join(",")}))`,
              );
            for (const rid of reservationIdsForPayment) {
              priorOrdersQuery = priorOrdersQuery.neq("id", rid);
            }
            const { count: priorOrdersRaw, error: priorOrdersError } =
              await priorOrdersQuery;

            if (priorOrdersError) {
              console.error("[PACT] inviter first-order check:", priorOrdersError);
            } else {
              const priorOrders = priorOrdersRaw ?? 0;
              if (priorOrders === 0) {
                const inviterReward = await awardPactPointsForInviteFirstOrder(
                  inviterInfo.invited_by,
                  currentUser.id,
                  reservation.id,
                );
                if (inviterReward.success) {
                  console.log(
                    `✅ [PACT] Awarded inviter PACT Points for invitee's first order. New balance: ${inviterReward.newBalance}`,
                  );
                } else {
                  console.error("[PACT] awardPactPointsForInviteFirstOrder failed", {
                    user_id: inviterInfo.invited_by,
                    event_type: "invite_friend_first_order",
                    order_id: reservation.id,
                    error: inviterReward.error,
                  });
                }
              }
            }
          } catch (inviterPactErr) {
            console.error("[PACT] inviter reward flow:", inviterPactErr);
          }
        }
      } catch (progressionError) {
        console.error(
          "❌ [PROGRESSION] Error processing progression rewards:",
          progressionError,
        );
        // Don't fail the order if progression logic fails
      }
    }

    // Freeze Skatteverket alcohol-tax lines when charged at confirm
    // (direct_box / PaymentIntent). Shared-pallet SetupIntent is deferred —
    // those snapshots are written at pallet close / legacy auto-charge.
    if (
      !deferredLinkCheckout &&
      intentType === "payment_intent" &&
      siblingPayUpdate.payment_status === "paid"
    ) {
      try {
        const { tryPersistAlcoholTaxReportingSnapshot } = await import(
          "@/lib/skatteverket/alcohol-tax-reporting-snapshot"
        );
        for (const rid of reservationIdsForPayment) {
          if (!rid) continue;
          await tryPersistAlcoholTaxReportingSnapshot({
            reservationId: rid,
            triggerSource: "direct_box_confirm",
          });
        }
      } catch (taxSnapErr) {
        console.warn("[Checkout API] alcohol tax snapshot", taxSnapErr);
      }
    }

    // Clear cart
    console.log("Clearing cart");
    await CartService.clearCart();

    // Check if pallet(s) are now complete
    console.log("Checking if pallet completion after new reservation");
    const palletIdsToFinalize = new Set<string>();
    if (b2cProducerCheckout) {
      for (const c of createdReservations) {
        if (c.palletId) palletIdsToFinalize.add(c.palletId);
      }
    } else if (palletId) {
      palletIdsToFinalize.add(palletId);
    }

    try {
      const { checkPalletCompletion } = await import("@/lib/pallet-completion");
      for (const pid of palletIdsToFinalize) {
        const isComplete = await checkPalletCompletion(pid);
        if (isComplete) {
          console.log(
            `🎉 Pallet ${pid} is now complete! Payment notifications triggered.`,
          );
        }
      }
    } catch (error) {
      console.error("Error checking pallet completion:", error);
    }

    // Auto status: once a pallet has at least one reservation, mark it as consolidating (unless already beyond).
    try {
      for (const pid of palletIdsToFinalize) {
        const { data: palletRow } = await sbAdmin
          .from("pallets")
          .select("id, status, status_mode")
          .eq("id", pid)
          .maybeSingle();
        const mode = (palletRow as { status_mode?: string } | null)?.status_mode || "auto";
        const status = String(
          (palletRow as { status?: string } | null)?.status || "open",
        ).toLowerCase();
        if (mode === "auto" && (status === "open" || status === "")) {
          await sbAdmin
            .from("pallets")
            .update({ status: "consolidating", updated_at: new Date().toISOString() })
            .eq("id", pid);
        }
      }
    } catch (e) {
      console.warn("[Checkout API] Failed to auto-set pallet status to consolidating");
    }

    console.log("=== CHECKOUT CONFIRM END ===");

    // IMPORTANT:
    // Do NOT redirect from an API route. `fetch()` will follow a 307 as a POST to the new URL,
    // which can break (and in dev may surface as HTML error pages). Return JSON and let the client navigate.
    const reservationsForResponse =
      b2cProducerCheckout && createdReservations.length > 0
        ? createdReservations
        : [
            {
              id: reservation.id,
              producerId: String(producerIdForReservation ?? ""),
              palletId,
              amountSek: Math.max(
                0,
                subtotalSek - voucherSekOff - pactPointsSekOff,
              ),
            },
          ];

    const checkoutGroupQuery = checkoutGroupId
      ? `&checkoutGroupId=${encodeURIComponent(checkoutGroupId)}`
      : "";
    const successMessage = usConditionalCheckout
      ? "Conditional reservation placed — your card was verified. You will not be charged until the drop is approved for your state."
      : "Reservation placed successfully";

    const reservationEvents =
      b2cProducerCheckout && createdReservations.length > 0
        ? createdReservations.map((r) => ({
            reservation_id: r.id,
            bottle_count: r.bottleCount,
          }))
        : [
            {
              reservation_id: reservation.id,
              bottle_count: (cart.lines || []).reduce(
                (sum, line) => sum + (Number(line.quantity) || 0),
                0,
              ),
            },
          ];

    // Reuse the same resolved ids as the reservation insert (body → cookie).
    const visitorId = resolvedVisitorId;
    const analyticsSessionId = resolvedAnalyticsSessionId;
    const firstTouch: FirstTouch | null =
      parseFirstTouchPayload(body.first_touch) || fromCookiesEarly.firstTouch;
    const countryCode = fromCookiesEarly.countryCode;

    const clientInternal =
      body.internal === true ||
      body.internal === "true" ||
      body.internal === 1 ||
      body.internal === "1";

    // Server-side internal resolution — do not trust client alone.
    let reservationIsTestPurchase = promoIsTestkop === true;
    if (!reservationIsTestPurchase) {
      const ids = reservationEvents
        .map((e) => e.reservation_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      if (ids.length > 0) {
        const { data: testRows } = await sbAdmin
          .from("order_reservations")
          .select("id, is_test_purchase")
          .in("id", ids);
        reservationIsTestPurchase = (testRows ?? []).some(
          (r) => r.is_test_purchase === true,
        );
      }
    }

    const markInternal = clientInternal || reservationIsTestPurchase;

    /** True when at least one order confirmation was sent or already claimed. */
    let confirmationEmailSent = false;

    // Order confirmation: once per producer reservation (email_sends claim).
    // Multi-producer carts send one confirmation per order_reservations row.
    // Provider: Resend via sendGridService (legacy name). Gated by RESEND_API_KEY.
    try {
      if (!process.env.RESEND_API_KEY?.trim()) {
        console.info(
          "📧 Order confirmation skipped (RESEND_API_KEY not set). Reservation is still saved.",
        );
      } else {
        const { sendGridService } = await import("@/lib/sendgrid-service");
        const { sendTransactionalEmailOnce } = await import(
          "@/lib/email/claim-email-send"
        );

        // Same purchase deadline written on the reservation (now + 28 days).
        let chargeDeadlineAt: string | null = null;
        let chargeDeadlineLabel: string | null = null;
        const emailPalletId =
          typeof palletId === "string" && palletId.trim()
            ? palletId.trim()
            : "";
        if (
          reservationChargeDeadlineAt &&
          emailPalletId &&
          isPalletBasedReservation({ pallet_id: emailPalletId })
        ) {
          chargeDeadlineAt = reservationChargeDeadlineAt;
          chargeDeadlineLabel = formatSharedPalletChargeDeadline(
            chargeDeadlineAt,
            "sv",
          );
        }

        const confirmationTargets =
          b2cProducerCheckout && createdReservations.length > 0
            ? createdReservations
            : [
                {
                  id: reservation.id,
                  producerId: String(producerIdForReservation ?? ""),
                  palletId,
                  amountSek: expectedFinalSek,
                  bottleCount: (cart.lines || []).reduce(
                    (sum, line) => sum + (Number(line.quantity) || 0),
                    0,
                  ),
                },
              ];

        for (const target of confirmationTargets) {
          const linesForOrder =
            b2cProducerCheckout && target.producerId
              ? (cart.lines || []).filter(
                  (line) =>
                    wineProducerByWineId.get(String(line.merchandise?.id)) ===
                    target.producerId,
                )
              : cart.lines || [];
          const orderLines =
            linesForOrder.length > 0 ? linesForOrder : cart.lines || [];
          const orderSubtotal = orderLines.reduce((sum, line) => {
            const unit = parseFloat(
              line.merchandise.product.priceRange.minVariantPrice.amount,
            );
            return sum + (Number.isFinite(unit) ? unit : 0) * (Number(line.quantity) || 0);
          }, 0);
          const orderTotal =
            typeof target.amountSek === "number" && Number.isFinite(target.amountSek)
              ? Math.max(0, target.amountSek)
              : Math.max(0, orderSubtotal);

          const emailData = {
            customerEmail: address.email,
            customerName: address.fullName,
            orderId: target.id,
            orderDate: new Date().toLocaleDateString(),
            items: orderLines.map((line) => ({
              name: `${line.merchandise.product.title}`,
              quantity: line.quantity,
              price: parseFloat(
                line.merchandise.product.priceRange.minVariantPrice.amount,
              ),
              image: undefined,
            })),
            subtotal: Math.max(0, orderSubtotal),
            tax: 0,
            shipping: 0,
            discount: undefined as number | undefined,
            total: orderTotal,
            shippingAddress: {
              name: address.fullName,
              street: address.street,
              city: address.city,
              postalCode: address.postcode,
              country: address.countryCode,
            },
            chargeDeadlineAt,
            chargeDeadlineLabel,
          };

          const sendResult = await sendTransactionalEmailOnce({
            emailType: "order_confirmation",
            recipient: address.email,
            reservationId: String(target.id),
            send: () => sendGridService.sendOrderConfirmation(emailData),
          });

          if (sendResult === "sent") {
            confirmationEmailSent = true;
            console.log(
              "📧 Order confirmation email sent to:",
              address.email,
              "reservation:",
              target.id,
            );
          } else if (sendResult === "skipped") {
            // Prior claim means the confirmation was already queued/sent for this reservation.
            confirmationEmailSent = true;
            console.warn(
              "[email_sends] skip order_confirmation — already claimed for",
              target.id,
            );
          } else {
            console.error(
              "📧 Order confirmation send failed for:",
              address.email,
              "reservation:",
              target.id,
            );
          }
        }
      }
    } catch (emailError) {
      console.error("📧 Error sending order confirmation email:", emailError);
    }

    const successUrl = `/checkout/success?success=true&reservationId=${reservation.id}${checkoutGroupQuery}&message=${encodeURIComponent(
      successMessage,
    )}${confirmationEmailSent ? "&confirmationEmailSent=1" : ""}`;

    for (const ev of reservationEvents) {
      if (process.env.NODE_ENV === "development") {
        console.log("[dev] reservation_completed", ev);
      }
      const paymentMode =
        intentType === "setup_intent" ? "setup_intent" : "payment_intent";
      const paymentStatus =
        intentType === "payment_intent" && !deferredLinkCheckout
          ? "paid"
          : "pending";

      void logUserEventServer({
        userId: currentUser?.id ?? null,
        visitorId,
        countryCode,
        sessionId: analyticsSessionId,
        eventType: "reservation_completed",
        eventCategory: "checkout",
        firstTouch,
        internal: markInternal,
        metadata: {
          reservation_id: ev.reservation_id,
          session_id: analyticsSessionId,
          visitor_id: visitorId || null,
          step: "payment",
          market: address.countryCode || countryCode || null,
          currency: "SEK",
          cart_value: expectedFinalSek,
          bottle_count: ev.bottle_count,
          payment_mode: paymentMode,
          payment_status: paymentStatus,
          is_b2b: isB2BSite,
          fulfillment_channel:
            typeof body.fulfillment_channel === "string"
              ? body.fulfillment_channel
              : null,
          ...(checkoutGroupId ? { checkout_group_id: checkoutGroupId } : {}),
          ...(intentId ? { intent_id: intentId } : {}),
          ...(reservationIsTestPurchase
            ? { testkop: true, promo_code: promoCodeApplied }
            : {}),
        },
      });

      if (paymentStatus === "paid") {
        void emitCheckoutCompletedOnce({
          reservationId: ev.reservation_id,
          bottleCount: ev.bottle_count,
          amountSek: expectedFinalSek,
          paymentIntentId: intentId,
          source: "checkout_confirm",
          userId: currentUser?.id ?? null,
          visitorId,
          sessionId: analyticsSessionId,
          countryCode,
          firstTouch,
          internal: markInternal,
          isB2b: isB2BSite,
        });
      }
    }

    return NextResponse.json({
      success: true,
      reservationId: reservation.id,
      checkoutGroupId: checkoutGroupId ?? undefined,
      reservations: reservationsForResponse,
      reservation: reservationsForResponse[0],
      redirectUrl: successUrl,
      confirmationEmailSent,
      voucherApplied,
      ...(voucherApplied ? { voucherDiscountCents } : {}),
      ...(pactPointsRedeemed > 0
        ? { pactPointsRedeemed, pactPointsRedeemedCents }
        : {}),
      ...(promoIsTestkop ? { testkop: true } : {}),
    });
  } catch (error) {
    console.error("=== CHECKOUT CONFIRM ERROR ===");
    console.error("Checkout confirm error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
