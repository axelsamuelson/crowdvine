/**
 * shipping_quote_failed helpers for Instabee/Budbee outbound quotes in checkout.
 *
 * When the carrier quote is INCOMPLETE / empty / errors, checkout may still
 * charge customer shipping from configured rates (fallback_used reflects that).
 * Emit this event so analytics sees the failure even when fallback is used.
 *
 * No PII: postal_prefix is digits-only first 3; never full address.
 *
 * Dedup: prefer quote_id when present (one logical quote, including reused rows
 * from mapExistingQuote). With no quote_id, counts as one event per confirm
 * attempt. No in-memory Set — it does not survive across Vercel instances.
 */
import { postalPrefixFromRaw } from "@/lib/analytics/checkout-errors";
import { logUserEventServer } from "@/lib/analytics/log-user-event-server";

/** Default Instabee provider code (matches lib/outbound-freight-quotes). */
export const SHIPPING_QUOTE_PROVIDER_INSTABEE = "instabee";

/**
 * Confirm-path reasons for non-usable Instabee/Budbee outbound quotes.
 * (`timeout` is not used — confirm does not distinguish timed-out throws.)
 */
export type ShippingQuoteFailReasonCode = "incomplete" | "error" | "empty";

export type ShippingQuoteFailedProvider = "instabee" | "budbee" | "unknown";

/** Minimal outbound quote shape — avoids importing the freight module into analytics. */
export type OutboundQuoteFailureInput = {
  economicallyUsable: boolean;
  effectiveTotalCents: number | null;
  quoteId: string | null;
  catalogue: { providerCode?: string | null } | null;
  breakdown?: {
    incompleteReasonCodes?: string[] | null;
    incompleteReasons?: string[] | null;
  } | null;
  /** Persisted quote status when known (e.g. INCOMPLETE). */
  status?: string | null;
};

export type ShippingQuoteFailedMetadata = {
  reason: ShippingQuoteFailReasonCode;
  provider: ShippingQuoteFailedProvider;
  fallback_used: boolean;
  /** First 3 digits of postcode only — never full postal / address. */
  postal_prefix: string | null;
  /**
   * Same as reservation_completed.cart_value: expectedFinalSek
   * (final major SEK after shipping/voucher/points/promo, incl. direct_box markup).
   */
  cart_value: number;
  stage: "confirm";
  checkout_group_id?: string;
  quote_id?: string;
  /** e.g. INCOMPLETE */
  quote_status?: string;
  /** e.g. RATE_EXPIRED from incompleteReasonCodes */
  error_code?: string;
  delivery_type?: "shared_pallet" | "direct_box";
};

export function buildShippingQuoteFailedMetadata(input: {
  reason: ShippingQuoteFailReasonCode;
  provider?: ShippingQuoteFailedProvider | string | null;
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  checkoutGroupId?: string | null;
  quoteId?: string | null;
  quoteStatus?: string | null;
  errorCode?: string | null;
}): ShippingQuoteFailedMetadata {
  const providerRaw = String(input.provider ?? "instabee")
    .trim()
    .toLowerCase();
  const provider: ShippingQuoteFailedProvider =
    providerRaw === "budbee" || providerRaw === "instabee"
      ? providerRaw
      : "unknown";

  const cart_value = Number.isFinite(input.cartValue)
    ? Math.max(0, Math.round(input.cartValue * 100) / 100)
    : 0;

  const quoteStatus = input.quoteStatus?.trim() || undefined;
  const errorCode = input.errorCode?.trim() || undefined;
  const quoteId = input.quoteId?.trim() || undefined;
  const checkoutGroupId = input.checkoutGroupId?.trim() || undefined;

  return {
    reason: input.reason,
    provider,
    fallback_used: input.fallbackUsed === true,
    postal_prefix: postalPrefixFromRaw(input.postalRaw),
    cart_value,
    stage: "confirm",
    ...(checkoutGroupId ? { checkout_group_id: checkoutGroupId } : {}),
    ...(quoteId ? { quote_id: quoteId } : {}),
    ...(quoteStatus ? { quote_status: quoteStatus } : {}),
    ...(errorCode ? { error_code: errorCode } : {}),
    ...(input.deliveryType ? { delivery_type: input.deliveryType } : {}),
  };
}

function firstIncompleteErrorCode(
  result?: OutboundQuoteFailureInput | null,
): string | null {
  const codes = result?.breakdown?.incompleteReasonCodes;
  if (!Array.isArray(codes)) return null;
  for (const code of codes) {
    const c = String(code ?? "").trim();
    if (c) return c;
  }
  return null;
}

/**
 * Map an outbound Instabee quote attempt to a fail reason, or null when usable.
 *
 * - incomplete: a quote row exists but is unusable (INCOMPLETE, RATE_EXPIRED,
 *   catalogue null — including reused quotes from mapExistingQuote).
 * - empty: no quote at all comes back (null result or quoteId missing).
 * - error: createOrGetOutboundFreightQuote threw.
 */
export function classifyOutboundShippingQuoteFailure(input: {
  result?: OutboundQuoteFailureInput | null;
  threw?: boolean;
  emptyResponse?: boolean;
}): ShippingQuoteFailReasonCode | null {
  if (input.threw) return "error";
  if (input.emptyResponse) return "empty";
  const result = input.result;
  if (!result) return "empty";
  if (result.economicallyUsable && result.effectiveTotalCents != null) {
    return null;
  }
  const quoteId = result.quoteId?.trim() || null;
  if (quoteId) return "incomplete";
  return "empty";
}

/**
 * Server emit after Instabee outbound quote in checkout confirm.
 * No cross-instance dedupe Set — use quote_id in metadata when present.
 */
export async function logShippingQuoteFailedServer(input: {
  reason: ShippingQuoteFailReasonCode;
  provider?: ShippingQuoteFailedProvider | string | null;
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  checkoutGroupId?: string | null;
  quoteId?: string | null;
  quoteStatus?: string | null;
  errorCode?: string | null;
  userId?: string | null;
  visitorId?: string | null;
  sessionId?: string | null;
  pageUrl?: string | null;
}): Promise<boolean> {
  const metadata = buildShippingQuoteFailedMetadata(input);

  await logUserEventServer({
    userId: input.userId ?? null,
    visitorId: input.visitorId ?? null,
    sessionId: input.sessionId ?? null,
    eventType: "shipping_quote_failed",
    eventCategory: "checkout",
    metadata,
    pageUrl: input.pageUrl ?? null,
  });
  return true;
}

/**
 * Confirm-path helper: emit when outbound quote is not usable.
 * Returns whether an event was logged.
 */
export async function maybeLogOutboundShippingQuoteFailed(input: {
  result?: OutboundQuoteFailureInput | null;
  threw?: boolean;
  emptyResponse?: boolean;
  /** True when checkout continues with configured/fallback customer shipping. */
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  checkoutGroupId?: string | null;
  userId?: string | null;
  visitorId?: string | null;
  sessionId?: string | null;
}): Promise<boolean> {
  const reason = classifyOutboundShippingQuoteFailure(input);
  if (!reason) return false;
  const provider =
    input.result?.catalogue?.providerCode ?? SHIPPING_QUOTE_PROVIDER_INSTABEE;
  const quoteId = input.result?.quoteId?.trim() || null;
  const errorCode = firstIncompleteErrorCode(input.result);
  const explicitStatus = input.result?.status?.trim() || null;
  const quoteStatus =
    explicitStatus ||
    (reason === "incomplete" ? "INCOMPLETE" : null);

  return logShippingQuoteFailedServer({
    reason,
    provider,
    fallbackUsed: input.fallbackUsed,
    postalRaw: input.postalRaw,
    cartValue: input.cartValue,
    deliveryType: input.deliveryType,
    checkoutGroupId: input.checkoutGroupId,
    quoteId,
    quoteStatus,
    errorCode,
    userId: input.userId,
    visitorId: input.visitorId,
    sessionId: input.sessionId,
  });
}
