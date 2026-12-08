/**
 * shipping_quote_failed helpers for Instabee/Budbee outbound quotes in checkout.
 *
 * When the carrier quote is INCOMPLETE / empty / errors / times out, checkout may
 * still charge customer shipping from configured rates (fallback). Emit this
 * event so analytics sees the failure even when fallback_used=true.
 *
 * No PII: postal_prefix is digits-only first 3; never full address.
 */
import { AnalyticsTracker } from "@/lib/analytics/event-tracker";
import {
  emitOnce,
  getCheckoutSessionId,
} from "@/lib/analytics/emit-once";
import { postalPrefixFromRaw } from "@/lib/analytics/checkout-errors";
import { logUserEventServer } from "@/lib/analytics/log-user-event-server";

/** Default Instabee provider code (matches lib/outbound-freight-quotes). */
export const SHIPPING_QUOTE_PROVIDER_INSTABEE = "instabee";

/** Saga AC reasons for non-usable Instabee/Budbee quotes. */
export type ShippingQuoteFailReasonCode =
  | "incomplete"
  | "error"
  | "timeout"
  | "empty";

export type ShippingQuoteFailedProvider = "instabee" | "budbee" | "unknown";

/** Minimal outbound quote shape — avoids importing the freight module into analytics. */
export type OutboundQuoteFailureInput = {
  economicallyUsable: boolean;
  effectiveTotalCents: number | null;
  quoteId: string | null;
  catalogue: { providerCode?: string | null } | null;
};

export type ShippingQuoteFailedMetadata = {
  reason: ShippingQuoteFailReasonCode;
  provider: ShippingQuoteFailedProvider;
  fallback_used: boolean;
  /** First 3 digits of postcode only — never full postal / address. */
  postal_prefix: string | null;
  cart_value: number;
  delivery_type?: "shared_pallet" | "direct_box";
};

export function shippingQuoteFailedAttemptKey(input: {
  attemptId: string;
  reason: ShippingQuoteFailReasonCode;
}): string {
  const attempt = input.attemptId.trim() || "unknown";
  return `shipping_quote_failed:${getCheckoutSessionId()}:${attempt}:${input.reason}`;
}

export function buildShippingQuoteFailedMetadata(input: {
  reason: ShippingQuoteFailReasonCode;
  provider?: ShippingQuoteFailedProvider | string | null;
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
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

  return {
    reason: input.reason,
    provider,
    fallback_used: input.fallbackUsed === true,
    postal_prefix: postalPrefixFromRaw(input.postalRaw),
    cart_value,
    ...(input.deliveryType ? { delivery_type: input.deliveryType } : {}),
  };
}

/**
 * Map an outbound Instabee quote attempt to a fail reason, or null when usable.
 */
export function classifyOutboundShippingQuoteFailure(input: {
  result?: OutboundQuoteFailureInput | null;
  threw?: boolean;
  timedOut?: boolean;
  emptyResponse?: boolean;
}): ShippingQuoteFailReasonCode | null {
  if (input.timedOut) return "timeout";
  if (input.threw) return "error";
  if (input.emptyResponse) return "empty";
  const result = input.result;
  if (!result) return "empty";
  if (result.economicallyUsable && result.effectiveTotalCents != null) {
    return null;
  }
  if (!result.catalogue && result.quoteId == null) return "empty";
  if (!result.catalogue) return "empty";
  return "incomplete";
}

/**
 * Client emit (Strict Mode / re-render safe via emitOnce).
 * attemptId should identify the quote attempt (e.g. checkout session + postal prefix).
 */
export function trackShippingQuoteFailedAttempt(input: {
  reason: ShippingQuoteFailReasonCode;
  provider?: ShippingQuoteFailedProvider | string | null;
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  attemptId: string;
}): boolean {
  const metadata = buildShippingQuoteFailedMetadata(input);
  return emitOnce(
    shippingQuoteFailedAttemptKey({
      attemptId: input.attemptId,
      reason: metadata.reason,
    }),
    () => {
      void AnalyticsTracker.trackEvent({
        eventType: "shipping_quote_failed",
        eventCategory: "checkout",
        metadata,
      });
    },
  );
}

/**
 * Server emit after Instabee outbound quote in checkout confirm.
 * Once per attemptId+reason (in-process Set — confirm runs once per payment).
 */
const serverAttemptClaims = new Set<string>();

export function resetShippingQuoteFailedServerDedupeForTests(): void {
  serverAttemptClaims.clear();
}

export async function logShippingQuoteFailedServer(input: {
  reason: ShippingQuoteFailReasonCode;
  provider?: ShippingQuoteFailedProvider | string | null;
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  attemptId: string;
  userId?: string | null;
  sessionId?: string | null;
  pageUrl?: string | null;
}): Promise<boolean> {
  const metadata = buildShippingQuoteFailedMetadata(input);
  const key = `server:${input.attemptId.trim() || "unknown"}:${metadata.reason}`;
  if (serverAttemptClaims.has(key)) return false;
  serverAttemptClaims.add(key);

  await logUserEventServer({
    userId: input.userId ?? null,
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
  timedOut?: boolean;
  emptyResponse?: boolean;
  /** Customer still charged via configured/fallback shipping. */
  fallbackUsed: boolean;
  postalRaw?: string | null;
  cartValue: number;
  deliveryType?: "shared_pallet" | "direct_box";
  attemptId: string;
  userId?: string | null;
  sessionId?: string | null;
}): Promise<boolean> {
  const reason = classifyOutboundShippingQuoteFailure(input);
  if (!reason) return false;
  const provider =
    input.result?.catalogue?.providerCode ?? SHIPPING_QUOTE_PROVIDER_INSTABEE;
  return logShippingQuoteFailedServer({
    reason,
    provider,
    fallbackUsed: input.fallbackUsed,
    postalRaw: input.postalRaw,
    cartValue: input.cartValue,
    deliveryType: input.deliveryType,
    attemptId: input.attemptId,
    userId: input.userId,
    sessionId: input.sessionId,
  });
}
