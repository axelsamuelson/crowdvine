# `shipping_quote_failed` (checkout / Instabee)

Analytics event when a shipping / carrier quote is **not usable**, including when checkout still charges the customer via a configured or fallback fee (`fallback_used` reflects that).

## Where it fires

1. **Client** (`app/checkout/checkout-client.tsx` via `trackShippingQuoteFailed` in `lib/analytics/checkout-block-events.ts`): `/api/checkout/quote` HTTP/auth/timeout failures that set `quoteStatus` to error (or `auth_required` on 401). Legacy reasons: `quote_error`, `quote_timeout`, `auth_required`, …
2. **Server confirm** (`app/api/checkout/confirm/route.ts` after `createOrGetOutboundFreightQuote`): Instabee/Budbee Light **outbound** carrier quote returns `INCOMPLETE`, throws, or is empty — even though customer shipping revenue still uses configured rates. Helpers: `lib/analytics/shipping-quote-failed.ts`.

No change to customer-visible prices or fallback selection.

## Payload (Instabee confirm path)

| Field | Notes |
| --- | --- |
| `stage` | Always `confirm` on this path |
| `reason` | `incomplete` \| `error` \| `empty` (`incomplete` = quote row exists but unusable, incl. reused `mapExistingQuote` with `catalogue: null` / `RATE_EXPIRED`; `empty` = no quote at all; `error` = throw). Confirm does **not** emit `timeout` (throws are not classified by wall-clock). |
| `provider` | `instabee` \| `budbee` \| `unknown` |
| `fallback_used` | Derived: `true` when checkout continues without a usable outbound quote (configured customer shipping still charged) |
| `postal_prefix` | First **3** postcode digits only (from `address.postcode` / postalCode / zip — never full address) |
| `cart_value` | Same as `reservation_completed`: `expectedFinalSek` (final order major SEK after shipping, voucher, points, promo; includes direct_box markup) |
| `checkout_group_id` | Outbound checkout group id (session_id on the event row is `resolvedAnalyticsSessionId`, same as reservation_completed) |
| `quote_id` | Present when a quote row exists (use for dedupe / aggregation) |
| `quote_status` | e.g. `INCOMPLETE` when reason is incomplete |
| `error_code` | First structured incomplete code when present (e.g. `RATE_EXPIRED`) |
| `delivery_type` | `shared_pallet` \| `direct_box` (optional) |

### Dedup

- Prefer aggregating by **`quote_id`** when present (idempotent reuse of the same outbound row shares one id).
- When there is no `quote_id`, count **one event per confirm attempt**.
- No in-memory process Set (does not hold across Vercel instances).

## Related

- Outbound quote engine: `lib/outbound-freight-quotes.ts` (`createOrGetOutboundFreightQuote`, `mapExistingQuote`, status `INCOMPLETE` / `ESTIMATED`).
- Customer shipping revenue (separate): `lib/customer-shipping-pricing.ts` / `resolveAndChargeCheckoutShipping`.
- Catalog entry: `lib/analytics/tracked-events-catalog.ts` → `shipping_quote_failed`.
