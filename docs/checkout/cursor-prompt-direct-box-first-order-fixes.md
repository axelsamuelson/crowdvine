# Cursor prompt: direct-box fixes after first live order (2026-12-05)

Context: the first real B2C order (`order_reservations.id = 01b97973-9bc4-44c7-8e30-7f4c82c38f43`, Château del Ranq producer box, 6 bottles, `fulfillment_channel = direct_box`, Stripe `pi_3UjQPP0j6FMATknl1kp5sKeE`) exposed five gaps. The Stripe charge itself is correct: 1 551 SEK = direct subtotal 1 402 (catalog 1 337 × 1.05, whole kronor per bottle) + shipping 149. Everything we *persist* about the order uses the catalog price instead. Fix each item as its own small commit. Do not change what the customer is charged.

Recon first: read `lib/commerce/direct-box-pricing.ts`, `lib/checkout/expected-amount.ts`, `app/api/checkout/confirm/route.ts` (producer-group insert around `groupBaseInsert`, `total_sek: amountSek`), `lib/reservation-economics-snapshot.ts`, `lib/outbound-freight-quotes.ts`, `components/producer-boxes/*`.

## 1. Persist the direct-box subtotal (bug)

`confirm/route.ts` builds `producerGroupsForB2C[].subtotalSek` from `sumLineAmountsSek(lines)` (catalog prices) and writes `total_sek = subtotal − discounts`. For `direct_box` this drops the 5% markup (order stored 1 337 instead of 1 402).

- When the authorized channel is `direct_box`, compute each group subtotal with `directBoxLineTotalSek(catalogUnit, qty, getDirectBoxPriceMarkupPercent())`, the same helper the PaymentIntent and quote routes use. One shared helper, no inline `1.05`.
- Pass the same direct per-line gross into `buildReservationItemEconomicsRows` so `unit_gross_revenue_cents` / `unit_net_revenue_cents` / payment fee reflect the direct price (today 18 900 instead of 19 800 for Poucèt).
- Add an invariant check after insert: sum of group `total_sek` + persisted shipping must equal the PaymentIntent amount within `amountsWithinTolerance`. On mismatch, log loudly (do not fail the order; money is already captured).
- Unit test: direct_box producer group of the del Ranq box → `total_sek` 1 402, shipping 14 900 öre, sum 1 551.

## 2. Direct-box outbound cost in economics (bug)

Direct boxes ship UPS from the producer (Stripe metadata `carrier_id: ups`), but the snapshot runs the Instabee/Budbee Light engine, which is Stockholm last-mile for pallets. Result: `incomplete_reason: "No active Instabee Budbee Light Sweden rate"` and last-mile 0.

- For `direct_box`, skip the Budbee engine. Use a new outbound source `direct_box_carrier` with cost per box from env `DIRECT_BOX_CARRIER_COST_PER_BOX_ORE` (incl. or excl. VAT: excl., document it in `direct-box-pricing.ts`).
- If the env is unset, mark the snapshot `incomplete` with reason `Direct-box carrier cost not configured` (never silently 0).
- Allocate per bottle (cost per box / 6).

## 3. Track add-to-cart for producer boxes (analytics gap)

`components/producer-boxes/add-producer-box-button.tsx` calls `/api/cart/batch-add` without any analytics, so the first order's funnel shows `added_to_cart = false`.

- On success, emit `AnalyticsTracker.trackAddToCart` once per line (or one event with all lines, whichever matches existing funnel queries for `added_to_cart`) with `source: "producer_box"`, `box_id`, `quantity`, `list_price`, `unit_price`, `price_version: "v1"`. Use `emitOnce` to avoid duplicates.
- On failure, `trackAddToCartFailed` with `source: "producer_box"`.
- No PII in metadata.

## 4. Checkout analytics value per channel

`checkout_step_viewed` / `checkout_step_completed` sent `cart_value: 1337` all the way to payment while the charged amount was 1 551. After postal is known and `direct_box` is selected, `cart_value` must use the channel-bound subtotal (`resolveChannelDisplaySubtotalSek`), and add `fulfillment_channel` to those events.

## 5. Box page price matches what is charged

`/vin/naturvin-lada` shows the box total at catalog price (1 337 kr). Boxes are 6 bottles from one producer, so they go `direct_box` and cost 1 402 kr + 149 kr shipping. Under prisinformationslagen, the shown price must be the price paid.

- Show the direct-box total and the shipping per box next to the existing total, using the direct-box helpers (`formatSek`). Copy in Swedish and English via `messages/*.json`, e.g. sv "Direktleverans: 1 402 kr + 149 kr frakt".
- Remove the stale `draft` copy if the page is published (`PRODUCER_BOXES_PUBLISHED = true`), and keep the GC sign-off note in the code comment only.

## 6. Data correction for the first order (run once, after 1 and 2 ship)

```sql
update order_reservations
set total_sek = 1402
where id = '01b97973-9bc4-44c7-8e30-7f4c82c38f43' and total_sek = 1337;
```

Then re-run the economics snapshot for that reservation's items with the fixed builder (add a one-off script under `scripts/` rather than editing JSON by hand). Do not touch other reservations.

## Out of scope (operational, not code)

- Instabee Budbee Light rate in `freight_rates` expired 2026-08-18. It needs a new rate card from Instabee before pallet orders can have complete economics.
- The UPS cost per box for item 2.

## Done when

`pnpm test` and `pnpm run build` pass, and a fresh test with a direct box persists `total_sek` + shipping equal to the Stripe amount, has a complete or explicitly incomplete snapshot with the right reason, and shows `add_to_cart` with `source: producer_box` in `user_events`.
