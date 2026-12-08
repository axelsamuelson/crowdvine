# `shipping_quote_failed` (checkout / Instabee)

Analytics event when a shipping / carrier quote is **not usable**, including when checkout still charges the customer via a configured or fallback fee (`fallback_used: true`).

## Where it fires

1. **Client** (`app/checkout/checkout-client.tsx` via `trackShippingQuoteFailed` in `lib/analytics/checkout-block-events.ts`): `/api/checkout/quote` HTTP/auth/timeout failures that set `quoteStatus` to error (or `auth_required` on 401). Legacy reasons: `quote_error`, `quote_timeout`, `auth_required`, …
2. **Server confirm** (`app/api/checkout/confirm/route.ts` after `createOrGetOutboundFreightQuote`): Instabee/Budbee Light **outbound** carrier quote returns `INCOMPLETE`, throws, or is empty — even though customer shipping revenue still uses configured rates. Helpers: `lib/analytics/shipping-quote-failed.ts`.

No change to customer-visible prices or fallback selection.

## Payload (Instabee confirm path)

| Field | Notes |
| --- | --- |
| `reason` | `incomplete` \| `error` \| `timeout` \| `empty` |
| `provider` | `instabee` \| `budbee` \| `unknown` |
| `fallback_used` | `true` when checkout continues with customer shipping fee |
| `postal_prefix` | First **3** postcode digits only (never full address) |
| `cart_value` | Product subtotal + customer shipping SEK |
| `delivery_type` | `shared_pallet` \| `direct_box` (optional) |

Deduped once per quote attempt (`attemptId` = outbound idempotency key / checkout group).

## Related

- Outbound quote engine: `lib/outbound-freight-quotes.ts` (`createOrGetOutboundFreightQuote`, status `INCOMPLETE` / `ESTIMATED`).
- Customer shipping revenue (separate): `lib/customer-shipping-pricing.ts` / `resolveAndChargeCheckoutShipping`.
- Catalog entry: `lib/analytics/tracked-events-catalog.ts` → `shipping_quote_failed`.
